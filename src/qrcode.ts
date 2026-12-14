/**
 * Gerador de QR Code (ISO/IEC 18004) escrito do zero, sem dependências.
 * Modo byte (UTF-8), versões 1 a 40, níveis de correção L/M/Q/H,
 * Reed-Solomon sobre GF(256) e escolha automática da melhor máscara.
 */

export type NivelCorrecao = 'L' | 'M' | 'Q' | 'H';

export interface QrCode {
  versao: number;
  tamanho: number;
  nivel: NivelCorrecao;
  mascara: number;
  /** `modulos[linha][coluna]`: `true` = módulo escuro. */
  modulos: boolean[][];
}

// Tabelas da norma, indexadas pela versão (posição 0 não é usada).
const ECC_POR_BLOCO: Record<NivelCorrecao, number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const NUM_BLOCOS: Record<NivelCorrecao, number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};
const BITS_NIVEL: Record<NivelCorrecao, number> = { L: 1, M: 0, Q: 3, H: 2 };

// Aritmética em GF(256) com o polinômio primitivo x^8 + x^4 + x^3 + x^2 + 1 (0x11D).
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!;
}

/** Polinômio gerador ∏(x − αⁱ), coeficientes do maior para o menor grau. */
function polinomioGerador(grau: number): number[] {
  let g = [1];
  for (let i = 0; i < grau; i++) {
    const prox = new Array<number>(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      prox[j]! ^= g[j]!;
      prox[j + 1]! ^= gfMul(g[j]!, EXP[i]!);
    }
    g = prox;
  }
  return g;
}

function restoReedSolomon(dados: number[], gerador: number[]): number[] {
  const grau = gerador.length - 1;
  const resto = new Array<number>(grau).fill(0);
  for (const byte of dados) {
    const fator = byte ^ resto.shift()!;
    resto.push(0);
    if (fator) for (let i = 0; i < grau; i++) resto[i]! ^= gfMul(gerador[i + 1]!, fator);
  }
  return resto;
}

function modulosDeDados(versao: number): number {
  let total = (16 * versao + 128) * versao + 64;
  if (versao >= 2) {
    const n = Math.floor(versao / 7) + 2;
    total -= (25 * n - 10) * n - 55;
    if (versao >= 7) total -= 36;
  }
  return total;
}

function capacidadeEmBytes(versao: number, nivel: NivelCorrecao): number {
  return Math.floor(modulosDeDados(versao) / 8) - ECC_POR_BLOCO[nivel][versao]! * NUM_BLOCOS[nivel][versao]!;
}

function posicoesAlinhamento(versao: number): number[] {
  if (versao === 1) return [];
  const n = Math.floor(versao / 7) + 2;
  const passo = Math.floor((versao * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
  const pos = [6];
  for (let p = versao * 4 + 10; pos.length < n; p -= passo) pos.splice(1, 0, p);
  return pos;
}

function intercalarComCorrecao(dados: number[], versao: number, nivel: NivelCorrecao): number[] {
  const nBlocos = NUM_BLOCOS[nivel][versao]!;
  const eccLen = ECC_POR_BLOCO[nivel][versao]!;
  const total = Math.floor(modulosDeDados(versao) / 8);
  const nCurtos = nBlocos - (total % nBlocos);
  const tamCurto = Math.floor(total / nBlocos);
  const gerador = polinomioGerador(eccLen);

  const blocos: number[][] = [];
  const correcoes: number[][] = [];
  for (let i = 0, k = 0; i < nBlocos; i++) {
    const len = tamCurto - eccLen + (i < nCurtos ? 0 : 1);
    const bloco = dados.slice(k, k + len);
    k += len;
    blocos.push(bloco);
    correcoes.push(restoReedSolomon(bloco, gerador));
  }

  const saida: number[] = [];
  for (let i = 0; i <= tamCurto - eccLen; i++) for (const b of blocos) if (i < b.length) saida.push(b[i]!);
  for (let i = 0; i < eccLen; i++) for (const c of correcoes) saida.push(c[i]!);
  return saida;
}

const MASCARAS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const PADRAO_FINDER_A = [true, false, true, true, true, false, true, false, false, false, false];
const PADRAO_FINDER_B = [...PADRAO_FINDER_A].reverse();

function penalidade(m: boolean[][]): number {
  const n = m.length;
  let p = 0;
  const linha = (y: number) => m[y]!;
  const coluna = (x: number) => m.map((l) => l[x]!);
  const linhas = [...Array.from({ length: n }, (_, i) => linha(i)), ...Array.from({ length: n }, (_, i) => coluna(i))];

  for (const l of linhas) {
    // Regra 1: sequências de 5+ módulos da mesma cor.
    let corrida = 1;
    for (let i = 1; i < n; i++) {
      if (l[i] === l[i - 1]) {
        corrida++;
        if (corrida === 5) p += 3;
        else if (corrida > 5) p++;
      } else corrida = 1;
    }
    // Regra 3: padrões parecidos com o localizador (1:1:3:1:1).
    for (let i = 0; i + 11 <= n; i++) {
      let a = true;
      let b = true;
      for (let j = 0; j < 11 && (a || b); j++) {
        if (l[i + j] !== PADRAO_FINDER_A[j]) a = false;
        if (l[i + j] !== PADRAO_FINDER_B[j]) b = false;
      }
      if (a) p += 40;
      if (b) p += 40;
    }
  }

  // Regra 2: blocos 2x2 da mesma cor.
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      const c = m[y]![x];
      if (c === m[y]![x + 1] && c === m[y + 1]![x] && c === m[y + 1]![x + 1]) p += 3;
    }
  }

  // Regra 4: proporção de módulos escuros longe de 50%.
  let escuros = 0;
  for (const l of m) for (const c of l) if (c) escuros++;
  const total = n * n;
  const k = Math.ceil(Math.abs(escuros * 20 - total * 10) / total) - 1;
  return p + Math.max(0, k) * 10;
}

/** Gera a matriz de um QR Code para o texto (codificado em UTF-8). */
export function gerarQrCode(texto: string, nivel: NivelCorrecao = 'M'): QrCode {
  const bytes = new TextEncoder().encode(texto);
  // Fora do ASCII, declara UTF-8 com um segmento ECI (designador 26); sem ele, a
  // norma manda o leitor assumir ISO-8859-1 e acentos chegam corrompidos.
  const usaEci = bytes.some((b) => b > 0x7f);

  let versao = 0;
  for (let v = 1; v <= 40; v++) {
    const bitsNecessarios = (usaEci ? 12 : 0) + 4 + (v <= 9 ? 8 : 16) + bytes.length * 8;
    if (bitsNecessarios <= capacidadeEmBytes(v, nivel) * 8) {
      versao = v;
      break;
    }
  }
  if (!versao) throw new RangeError('Texto longo demais para caber em um QR Code.');

  // Fluxo de bits: modo byte, contador, dados, terminador e preenchimento.
  const bits: number[] = [];
  const empilhar = (valor: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1);
  };
  if (usaEci) {
    empilhar(0b0111, 4);
    empilhar(26, 8);
  }
  empilhar(0b0100, 4);
  empilhar(bytes.length, versao <= 9 ? 8 : 16);
  for (const b of bytes) empilhar(b, 8);
  const capacidadeBits = capacidadeEmBytes(versao, nivel) * 8;
  empilhar(0, Math.min(4, capacidadeBits - bits.length));
  empilhar(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacidadeBits; pad ^= 0xec ^ 0x11) empilhar(pad, 8);

  const palavras: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j]!;
    palavras.push(byte);
  }
  const codigo = intercalarComCorrecao(palavras, versao, nivel);

  const tamanho = versao * 4 + 17;
  const modulos = Array.from({ length: tamanho }, () => new Array<boolean>(tamanho).fill(false));
  const funcao = Array.from({ length: tamanho }, () => new Array<boolean>(tamanho).fill(false));
  const fixar = (x: number, y: number, escuro: boolean) => {
    modulos[y]![x] = escuro;
    funcao[y]![x] = true;
  };

  // Padrões de temporização.
  for (let i = 0; i < tamanho; i++) {
    fixar(6, i, i % 2 === 0);
    fixar(i, 6, i % 2 === 0);
  }
  // Localizadores com separadores.
  for (const [cx, cy] of [
    [3, 3],
    [tamanho - 4, 3],
    [3, tamanho - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= tamanho || y >= tamanho) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        fixar(x, y, dist !== 2 && dist !== 4);
      }
    }
  }
  // Padrões de alinhamento.
  const alin = posicoesAlinhamento(versao);
  for (let i = 0; i < alin.length; i++) {
    for (let j = 0; j < alin.length; j++) {
      const ultimo = alin.length - 1;
      if ((i === 0 && j === 0) || (i === 0 && j === ultimo) || (i === ultimo && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          fixar(alin[i]! + dx, alin[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  const desenharFormato = (mascara: number) => {
    const dados = (BITS_NIVEL[nivel] << 3) | mascara;
    let resto = dados;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const f = ((dados << 10) | resto) ^ 0x5412;
    const bit = (i: number) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) fixar(8, i, bit(i));
    fixar(8, 7, bit(6));
    fixar(8, 8, bit(7));
    fixar(7, 8, bit(8));
    for (let i = 9; i < 15; i++) fixar(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) fixar(tamanho - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) fixar(8, tamanho - 15 + i, bit(i));
    fixar(8, tamanho - 8, true);
  };
  desenharFormato(0); // reserva a área; redesenhado depois com a máscara escolhida

  if (versao >= 7) {
    let resto = versao;
    for (let i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1f25);
    const v = (versao << 12) | resto;
    for (let i = 0; i < 18; i++) {
      const escuro = ((v >>> i) & 1) === 1;
      const a = tamanho - 11 + (i % 3);
      const b = Math.floor(i / 3);
      fixar(a, b, escuro);
      fixar(b, a, escuro);
    }
  }

  // Posicionamento em zigue-zague, de baixo para cima, em pares de colunas.
  let i = 0;
  for (let direita = tamanho - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    const subindo = ((direita + 1) & 2) === 0;
    for (let k = 0; k < tamanho; k++) {
      const y = subindo ? tamanho - 1 - k : k;
      for (let j = 0; j < 2; j++) {
        const x = direita - j;
        if (funcao[y]![x] || i >= codigo.length * 8) continue;
        modulos[y]![x] = ((codigo[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }

  const aplicarMascara = (mascara: number) => {
    const f = MASCARAS[mascara]!;
    for (let y = 0; y < tamanho; y++) {
      for (let x = 0; x < tamanho; x++) if (!funcao[y]![x] && f(x, y)) modulos[y]![x] = !modulos[y]![x];
    }
  };

  let melhor = 0;
  let menorPenalidade = Infinity;
  for (let mascara = 0; mascara < 8; mascara++) {
    aplicarMascara(mascara);
    desenharFormato(mascara);
    const p = penalidade(modulos);
    if (p < menorPenalidade) {
      menorPenalidade = p;
      melhor = mascara;
    }
    aplicarMascara(mascara); // desfaz (XOR)
  }
  aplicarMascara(melhor);
  desenharFormato(melhor);

  return { versao, tamanho, nivel, mascara: melhor, modulos };
}

export interface OpcoesSvg {
  nivel?: NivelCorrecao;
  /** Zona de silêncio em módulos (padrão 4, o mínimo da norma). */
  margem?: number;
  corEscura?: string;
  corClara?: string;
  /** Largura/altura em pixels. Sem isso o SVG escala com o contêiner. */
  pixels?: number;
}

function corSegura(cor: string): string {
  if (!/^[#a-zA-Z0-9(),.%\s-]{1,40}$/.test(cor)) throw new TypeError(`Cor inválida: ${cor}`);
  return cor;
}

/** Renderiza o QR Code como SVG (um único `<path>`, nítido em qualquer escala). */
export function qrCodeSvg(texto: string, opcoes: OpcoesSvg = {}): string {
  const qr = gerarQrCode(texto, opcoes.nivel ?? 'M');
  const margem = opcoes.margem ?? 4;
  const lado = qr.tamanho + margem * 2;
  let d = '';
  qr.modulos.forEach((linha, y) => {
    for (let x = 0; x < qr.tamanho; ) {
      if (!linha[x]) {
        x++;
        continue;
      }
      let w = 1;
      while (linha[x + w]) w++;
      d += `M${x + margem} ${y + margem}h${w}v1h-${w}z`;
      x += w;
    }
  });
  const dim = opcoes.pixels ? ` width="${opcoes.pixels}" height="${opcoes.pixels}"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}"${dim} shape-rendering="crispEdges">` +
    `<rect width="${lado}" height="${lado}" fill="${corSegura(opcoes.corClara ?? '#fff')}"/>` +
    `<path d="${d}" fill="${corSegura(opcoes.corEscura ?? '#000')}"/></svg>`
  );
}

/**
 * Desenha o QR Code no terminal com meios-blocos Unicode (duas linhas por linha
 * de texto). Usa cores ANSI explícitas para continuar legível em temas escuros.
 */
export function qrCodeTerminal(texto: string, opcoes: { nivel?: NivelCorrecao; margem?: number } = {}): string {
  const qr = gerarQrCode(texto, opcoes.nivel ?? 'M');
  const margem = opcoes.margem ?? 2;
  const n = qr.tamanho + margem * 2;
  const escuro = (x: number, y: number) => {
    const xx = x - margem;
    const yy = y - margem;
    return xx >= 0 && yy >= 0 && xx < qr.tamanho && yy < qr.tamanho && qr.modulos[yy]![xx]!;
  };
  const linhas: string[] = [];
  for (let y = 0; y < n; y += 2) {
    let s = '\x1b[30;47m';
    for (let x = 0; x < n; x++) {
      const cima = escuro(x, y);
      const baixo = y + 1 < n && escuro(x, y + 1);
      s += cima && baixo ? '█' : cima ? '▀' : baixo ? '▄' : ' ';
    }
    linhas.push(`${s}\x1b[0m`);
  }
  return linhas.join('\n');
}
