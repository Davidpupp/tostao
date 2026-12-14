/**
 * Boletos FEBRABAN: bancários (linha digitável de 47 dígitos) e de arrecadação/
 * convênio — contas de consumo, tributos, multas (48 dígitos, começam com 8).
 *
 * Detalhe que muita biblioteca ainda erra: o fator de vencimento chegou a 9999
 * em 21/02/2025 e voltou para 1000 em 22/02/2025. Aqui o fator é resolvido para
 * o ciclo mais próximo da data de referência, então boletos antigos e novos
 * mostram o vencimento certo.
 */
import { nomeDoBanco } from './bancos.ts';
import { DIA_MS, isoDeDiaUTC, paraDiaUTC, somenteDigitos } from './util.ts';

export type TipoBoleto = 'bancario' | 'arrecadacao';

export interface BoletoLido {
  valido: boolean;
  erros: string[];
  avisos: string[];
  tipo?: TipoBoleto;
  codigoBarras?: string;
  linhaDigitavel?: string;
  linhaDigitavelFormatada?: string;
  /** Valor em reais. Ausente quando o boleto não traz valor (valor em aberto ou referência). */
  valor?: number;
  /** Vencimento em AAAA-MM-DD (só boletos bancários com fator de vencimento). */
  vencimento?: string;
  banco?: { codigo: string; nome?: string };
  moeda?: string;
  fatorVencimento?: number;
  campoLivre?: string;
  segmento?: { codigo: string; descricao: string };
  /** Arrecadação: código do órgão/empresa (4 dígitos) ou raiz do CNPJ (segmento 6). */
  empresa?: string;
}

const BASE_FATOR = Date.UTC(1997, 9, 7);

const SEGMENTOS: Readonly<Record<string, string>> = {
  '1': 'Prefeituras',
  '2': 'Saneamento',
  '3': 'Energia elétrica e gás',
  '4': 'Telecomunicações',
  '5': 'Órgãos governamentais',
  '6': 'Carnês e empresas identificadas por CNPJ',
  '7': 'Multas de trânsito',
  '9': 'Uso exclusivo do banco',
};

/** Módulo 10 FEBRABAN (pesos 2 e 1 da direita para a esquerda, somando os algarismos). */
export function mod10(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    let produto = Number(numero[i]) * peso;
    if (produto > 9) produto = Math.floor(produto / 10) + (produto % 10);
    soma += produto;
    peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}

function somaMod11(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  return soma % 11;
}

/** Módulo 11 do DV geral de boletos bancários (resultado 0, 10 ou 11 vira 1). */
export function mod11Bancario(numero: string): number {
  const dv = 11 - somaMod11(numero);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}

/** Módulo 11 de boletos de arrecadação (resto 0 ou 1 vira 0; resto 10 vira 1). */
export function mod11Arrecadacao(numero: string): number {
  const resto = somaMod11(numero);
  if (resto === 0 || resto === 1) return 0;
  if (resto === 10) return 1;
  return 11 - resto;
}

/** Fator de vencimento (4 dígitos) de uma data, já considerando a virada de 2025. */
export function fatorDeVencimento(data: Date | string): number {
  const dias = Math.round((paraDiaUTC(data) - BASE_FATOR) / DIA_MS);
  if (dias < 1) throw new RangeError('Data anterior à base do fator de vencimento (07/10/1997).');
  return dias < 1000 ? dias : ((dias - 1000) % 9000) + 1000;
}

/** Converte um fator em data (AAAA-MM-DD), escolhendo o ciclo mais próximo da referência. */
export function dataDoFator(fator: number, referencia: Date | string = new Date()): string | undefined {
  if (!fator) return undefined;
  const ref = paraDiaUTC(referencia);
  let melhor = 0;
  let menorDistancia = Infinity;
  for (let ciclo = 0; ciclo < 5; ciclo++) {
    if (ciclo > 0 && fator < 1000) break;
    const t = BASE_FATOR + (fator + 9000 * ciclo) * DIA_MS;
    const distancia = Math.abs(t - ref);
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      melhor = t;
    }
  }
  return isoDeDiaUTC(melhor);
}

function linhaDeBarrasBancario(barras: string): string {
  const livre = barras.slice(19);
  const c1 = barras.slice(0, 4) + livre.slice(0, 5);
  const c2 = livre.slice(5, 15);
  const c3 = livre.slice(15, 25);
  return c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + barras[4] + barras.slice(5, 19);
}

function barrasDeLinhaBancario(linha: string): string {
  return linha.slice(0, 4) + linha[32] + linha.slice(33, 47) + linha.slice(4, 9) + linha.slice(10, 20) + linha.slice(21, 31);
}

function calculoArrecadacao(barras: string): ((n: string) => number) | undefined {
  const id = barras[2];
  if (id === '6' || id === '7') return mod10;
  if (id === '8' || id === '9') return mod11Arrecadacao;
  return undefined;
}

function linhaDeBarrasArrecadacao(barras: string, calc: (n: string) => number): string {
  let linha = '';
  for (let i = 0; i < 4; i++) {
    const bloco = barras.slice(i * 11, i * 11 + 11);
    linha += bloco + calc(bloco);
  }
  return linha;
}

function barrasDeLinhaArrecadacao(linha: string): string {
  return linha.slice(0, 11) + linha.slice(12, 23) + linha.slice(24, 35) + linha.slice(36, 47);
}

/** Formata a linha digitável com os espaços e pontos usuais. */
export function formatarLinhaDigitavel(linha: string): string {
  const l = somenteDigitos(linha);
  if (l.length === 47) {
    return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
  }
  if (l.length === 48) {
    return [0, 1, 2, 3].map((i) => `${l.slice(i * 12, i * 12 + 11)}-${l[i * 12 + 11]}`).join(' ');
  }
  throw new TypeError('A linha digitável deve ter 47 ou 48 dígitos.');
}

function lerBancario(barras: string, linhaInformada: string | undefined, referencia: Date | string): BoletoLido {
  const erros: string[] = [];
  const avisos: string[] = [];
  const banco = barras.slice(0, 3);
  const moeda = barras[3]!;
  const fator = Number(barras.slice(5, 9));
  const centavos = Number(barras.slice(9, 19));

  const dvGeral = mod11Bancario(barras.slice(0, 4) + barras.slice(5));
  if (Number(barras[4]) !== dvGeral) {
    erros.push(`Dígito verificador geral inválido: informado ${barras[4]}, esperado ${dvGeral}.`);
  }

  if (linhaInformada) {
    const campos: Array<[string, number, number]> = [
      ['1º campo', 0, 9],
      ['2º campo', 10, 20],
      ['3º campo', 21, 31],
    ];
    for (const [nome, inicio, posDv] of campos) {
      const esperado = mod10(linhaInformada.slice(inicio, posDv));
      if (Number(linhaInformada[posDv]) !== esperado) {
        erros.push(`Dígito do ${nome} inválido: informado ${linhaInformada[posDv]}, esperado ${esperado}.`);
      }
    }
  }

  if (moeda !== '9') avisos.push(`Código de moeda ${moeda}: o boleto não está em Reais.`);
  if (!nomeDoBanco(banco)) avisos.push(`Banco ${banco} não está na tabela interna (o boleto ainda pode ser válido).`);
  if (centavos === 0) avisos.push('Boleto sem valor definido: o valor é informado na hora do pagamento.');

  const linha = linhaDeBarrasBancario(barras);
  return {
    valido: erros.length === 0,
    erros,
    avisos,
    tipo: 'bancario',
    codigoBarras: barras,
    linhaDigitavel: linha,
    linhaDigitavelFormatada: formatarLinhaDigitavel(linha),
    valor: centavos ? centavos / 100 : undefined,
    vencimento: dataDoFator(fator, referencia),
    banco: { codigo: banco, nome: nomeDoBanco(banco) },
    moeda,
    fatorVencimento: fator,
    campoLivre: barras.slice(19),
  };
}

function lerArrecadacao(barras: string, linhaInformada: string | undefined): BoletoLido {
  const erros: string[] = [];
  const avisos: string[] = [];
  const calc = calculoArrecadacao(barras);
  const segmento = barras[1]!;
  const base: BoletoLido = {
    valido: false,
    erros,
    avisos,
    tipo: 'arrecadacao',
    codigoBarras: barras,
    segmento: { codigo: segmento, descricao: SEGMENTOS[segmento] ?? 'Segmento desconhecido' },
    empresa: segmento === '6' ? barras.slice(15, 23) : barras.slice(15, 19),
  };

  if (!calc) {
    erros.push(`Identificador de valor "${barras[2]}" inválido: o 3º dígito deve ser 6, 7, 8 ou 9.`);
    return base;
  }

  const dvGeral = calc(barras.slice(0, 3) + barras.slice(4));
  if (Number(barras[3]) !== dvGeral) {
    erros.push(`Dígito verificador geral inválido: informado ${barras[3]}, esperado ${dvGeral}.`);
  }

  if (linhaInformada) {
    for (let i = 0; i < 4; i++) {
      const bloco = linhaInformada.slice(i * 12, i * 12 + 11);
      const esperado = calc(bloco);
      if (Number(linhaInformada[i * 12 + 11]) !== esperado) {
        erros.push(`Dígito do ${i + 1}º bloco inválido: informado ${linhaInformada[i * 12 + 11]}, esperado ${esperado}.`);
      }
    }
  }

  if (!SEGMENTOS[segmento]) avisos.push(`Segmento ${segmento} não é definido pela FEBRABAN.`);
  const valorEfetivo = barras[2] === '6' || barras[2] === '8';
  if (!valorEfetivo) avisos.push('O campo de valor é uma referência (quantidade de moeda), não um valor em Reais.');

  const linha = linhaDeBarrasArrecadacao(barras, calc);
  const centavos = Number(barras.slice(4, 15));
  return {
    ...base,
    valido: erros.length === 0,
    linhaDigitavel: linha,
    linhaDigitavelFormatada: formatarLinhaDigitavel(linha),
    valor: valorEfetivo && centavos ? centavos / 100 : undefined,
  };
}

/**
 * Lê um boleto a partir da linha digitável (47 ou 48 dígitos) ou do código de
 * barras (44 dígitos). Aceita espaços, pontos e traços. Nunca lança erro.
 */
export function lerBoleto(entrada: string, opcoes: { referencia?: Date | string } = {}): BoletoLido {
  const d = somenteDigitos(entrada);
  const referencia = opcoes.referencia ?? new Date();
  if (d.length === 44) {
    return d[0] === '8' ? lerArrecadacao(d, undefined) : lerBancario(d, undefined, referencia);
  }
  if (d.length === 47) return lerBancario(barrasDeLinhaBancario(d), d, referencia);
  if (d.length === 48) {
    if (d[0] !== '8') {
      return { valido: false, erros: ['Linha de 48 dígitos deve começar com 8 (boleto de arrecadação).'], avisos: [] };
    }
    return lerArrecadacao(barrasDeLinhaArrecadacao(d), d);
  }
  return {
    valido: false,
    erros: [`Esperava 44 dígitos (código de barras) ou 47/48 (linha digitável); recebi ${d.length}.`],
    avisos: [],
  };
}

export interface DadosBoletoBancario {
  /** Código COMPE do banco (3 dígitos). */
  banco: string;
  /** Campo livre de 25 dígitos, definido pelo layout do seu banco (carteira, nosso número etc.). */
  campoLivre: string;
  valor?: number;
  vencimento?: Date | string;
  /** Código da moeda; 9 = Real. */
  moeda?: string;
}

// Intercalado 2 de 5 (ITF), o padrão gráfico das barras do boleto: cada dígito tem
// 5 elementos, 2 deles largos. Os pares de dígitos alternam barras e espaços.
const ITF = ['nnwwn', 'wnnnw', 'nwnnw', 'wwnnn', 'nnwnw', 'wnwnn', 'nwwnn', 'nnnww', 'wnnwn', 'nwnwn'];

/**
 * Desenha as barras (ITF, proporção 1:3) do código de barras de 44 dígitos em SVG,
 * pronto para impressão ou para ser lido por um leitor de boletos.
 */
export function codigoBarrasSvg(codigoBarras: string, opcoes: { altura?: number; modulo?: number } = {}): string {
  const d = somenteDigitos(codigoBarras);
  if (d.length !== 44) throw new TypeError('O código de barras deve ter 44 dígitos.');
  const estreita = opcoes.modulo ?? 1;
  const larga = estreita * 3;
  const altura = opcoes.altura ?? 50;
  const quietZone = estreita * 10;
  const elementos: Array<[boolean, number]> = [
    [true, estreita],
    [false, estreita],
    [true, estreita],
    [false, estreita],
  ];
  for (let i = 0; i < d.length; i += 2) {
    const barras = ITF[Number(d[i])]!;
    const espacos = ITF[Number(d[i + 1])]!;
    for (let k = 0; k < 5; k++) {
      elementos.push([true, barras[k] === 'w' ? larga : estreita]);
      elementos.push([false, espacos[k] === 'w' ? larga : estreita]);
    }
  }
  elementos.push([true, larga], [false, estreita], [true, estreita]);

  let x = quietZone;
  let rects = '';
  for (const [barra, largura] of elementos) {
    if (barra) rects += `<rect x="${x}" width="${largura}" height="${altura}"/>`;
    x += largura;
  }
  const total = x + quietZone;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${altura}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${altura}" fill="#fff"/><g fill="#000">${rects}</g></svg>`
  );
}

/** Monta código de barras e linha digitável de um boleto bancário. */
export function montarBoleto(dados: DadosBoletoBancario): { codigoBarras: string; linhaDigitavel: string } {
  const banco = somenteDigitos(dados.banco).padStart(3, '0');
  const livre = somenteDigitos(dados.campoLivre);
  if (banco.length !== 3) throw new TypeError('Código do banco deve ter 3 dígitos.');
  if (livre.length !== 25) throw new TypeError('O campo livre deve ter 25 dígitos.');
  const moeda = dados.moeda ?? '9';
  const fator = dados.vencimento ? fatorDeVencimento(dados.vencimento) : 0;
  const centavos = dados.valor ? Math.round(dados.valor * 100) : 0;
  if (centavos < 0 || centavos > 99_999_999_99) throw new RangeError('Valor fora do intervalo do boleto.');
  const semDv = banco + moeda + String(fator).padStart(4, '0') + String(centavos).padStart(10, '0') + livre;
  const codigoBarras = semDv.slice(0, 4) + mod11Bancario(semDv) + semDv.slice(4);
  return { codigoBarras, linhaDigitavel: linhaDeBarrasBancario(codigoBarras) };
}
