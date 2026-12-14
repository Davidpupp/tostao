import * as T from './lib/index.js';

// ---------- utilidades ----------
const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const moeda = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (iso) => iso.split('-').reverse().join('/');
const dois = (n) => String(n).padStart(2, '0');
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
};
const diaDaSemana = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' });
const diasAte = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hojeISO()}T00:00:00Z`)) / 86_400_000);
const aleatorio = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const digitos = (n) => Array.from({ length: n }, () => aleatorio(0, 9)).join('');

const item = (rotulo, valor) =>
  `<p class="item"><span>${esc(rotulo)}</span><i aria-hidden="true"></i><span>${esc(valor)}</span></p>`;
const carimbo = (ok, texto) => `<div class="carimbo ${ok ? 'ok' : 'erro'}">${esc(texto ?? (ok ? 'VÁLIDO' : 'INVÁLIDO'))}</div>`;
const erros = (lista) => lista.map((e) => `<p class="erro">*** ${esc(e)}</p>`).join('');
const avisos = (lista) => lista.map((a) => `<p class="aviso">· ${esc(a)}</p>`).join('');

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function imprimir(el, html, animar = true) {
  el.innerHTML = html;
  el.classList.remove('imprimindo');
  if (animar) {
    void el.offsetWidth;
    el.classList.add('imprimindo');
  }
}

async function copiar(texto, botao) {
  try {
    await navigator.clipboard.writeText(texto);
    const original = botao.dataset.rotulo ?? botao.innerHTML;
    botao.dataset.rotulo = original;
    botao.textContent = 'COPIADO ✓';
    setTimeout(() => (botao.innerHTML = original), 1400);
  } catch {
    window.prompt('Copie o texto:', texto);
  }
}

// ---------- cabeçalho do cupom ----------
{
  const d = new Date();
  $('#data-cupom').textContent = `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  $('#coo').textContent = `COO ${String(aleatorio(1, 999999)).padStart(6, '0')}`;
  const { codigoBarras } = T.montarBoleto({ banco: '000', campoLivre: digitos(25), valor: 0.1 });
  $('#barras-rodape').innerHTML = T.codigoBarrasSvg(codigoBarras, { altura: 40 });
}

document.addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-copiar]');
  if (alvo) copiar(alvo.dataset.copiar, alvo.querySelector('.dica') ?? alvo);
});

// ---------- abas ----------
const abas = [...document.querySelectorAll('[role="tab"]')];

function ativar(aba, { foco = false, animar = true } = {}) {
  for (const a of abas) {
    const selecionada = a === aba;
    a.setAttribute('aria-selected', String(selecionada));
    a.tabIndex = selecionada ? 0 : -1;
    document.getElementById(a.getAttribute('aria-controls')).hidden = !selecionada;
  }
  if (foco) aba.focus();
  history.replaceState(null, '', `#${aba.dataset.aba}`);
  RENDER[aba.dataset.aba]?.(animar);
}

abas.forEach((aba, i) => {
  aba.addEventListener('click', () => ativar(aba));
  aba.addEventListener('keydown', (e) => {
    const destino = {
      ArrowRight: abas[(i + 1) % abas.length],
      ArrowLeft: abas[(i - 1 + abas.length) % abas.length],
      Home: abas[0],
      End: abas[abas.length - 1],
    }[e.key];
    if (destino) {
      e.preventDefault();
      ativar(destino, { foco: true });
    }
  });
});

// ---------- PIX ----------
const ROTULO_CHAVE = { cpf: 'CPF', cnpj: 'CNPJ', email: 'E-MAIL', telefone: 'TELEFONE', aleatoria: 'ALEATÓRIA' };
const formPix = $('#form-pix');
const saidaPix = $('#saida-pix');
let pixAtual = '';

function lerValor(texto) {
  const t = texto.trim();
  if (!t) return undefined;
  const numero = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  if (!Number.isFinite(numero)) throw new Error('Valor inválido. Use, por exemplo, 12,50.');
  return numero;
}

function renderPix(animar = true) {
  const f = Object.fromEntries(new FormData(formPix));
  try {
    const codigo = T.gerarPix({
      chave: f.chave,
      nome: f.nome,
      cidade: f.cidade,
      valor: lerValor(f.valor),
      txid: f.txid,
      descricao: f.descricao,
    });
    const lido = T.lerPix(codigo);
    pixAtual = codigo;
    const qr = T.gerarQrCode(codigo);
    imprimir(
      saidaPix,
      `<div class="qr" role="img" aria-label="QR Code do PIX">${T.qrCodeSvg(codigo, { margem: 1, corClara: 'none' })}</div>
       ${item('TIPO DA CHAVE', ROTULO_CHAVE[lido.tipoChave] ?? '?')}
       ${item('CHAVE', lido.chave)}
       ${item('RECEBEDOR', lido.nome)}
       ${item('CIDADE', lido.cidade)}
       ${item('VALOR', lido.valor !== undefined ? moeda(lido.valor) : 'LIVRE')}
       ${lido.descricao ? item('MENSAGEM', lido.descricao) : ''}
       ${item('CRC16', lido.crc.calculado)}
       ${item('QR CODE', `versão ${qr.versao} · ${qr.tamanho}×${qr.tamanho}`)}
       <p class="rotulo">PIX COPIA E COLA</p>
       <p class="copia">${esc(codigo)}</p>
       <div class="acoes">
         <button type="button" data-acao="copiar">COPIAR CÓDIGO</button>
         <button type="button" data-acao="baixar">BAIXAR QR (SVG)</button>
       </div>`,
      animar,
    );
  } catch (e) {
    pixAtual = '';
    imprimir(saidaPix, erros([e.message]), false);
  }
}

formPix.addEventListener('input', debounce(() => renderPix(false), 180));
formPix.addEventListener('submit', (e) => {
  e.preventDefault();
  renderPix(true);
});
saidaPix.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-acao]');
  if (!botao || !pixAtual) return;
  if (botao.dataset.acao === 'copiar') copiar(pixAtual, botao);
  if (botao.dataset.acao === 'baixar') {
    const svg = T.qrCodeSvg(pixAtual, { pixels: 512 });
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'pix-qrcode.svg' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

// ---------- LER PIX ----------
const EXEMPLO_BCB =
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
const entradaLer = $('#entrada-ler');
const saidaLer = $('#saida-ler');

function renderLer(animar = true) {
  const texto = entradaLer.value.trim();
  if (!texto) {
    imprimir(saidaLer, '<p class="vazio">cole um código ou use um dos botões acima</p>', false);
    return;
  }
  const r = T.lerPix(texto);
  imprimir(
    saidaLer,
    `${carimbo(r.valido)}
     ${item('TIPO', r.dinamico ? 'DINÂMICO' : 'ESTÁTICO')}
     ${r.chave ? item('CHAVE', `${r.chave}`) : ''}
     ${r.tipoChave ? item('TIPO DA CHAVE', ROTULO_CHAVE[r.tipoChave]) : ''}
     ${r.url ? item('URL', r.url) : ''}
     ${r.nome ? item('RECEBEDOR', r.nome) : ''}
     ${r.cidade ? item('CIDADE', r.cidade) : ''}
     ${item('VALOR', r.valor !== undefined ? moeda(r.valor) : 'LIVRE')}
     ${r.descricao ? item('MENSAGEM', r.descricao) : ''}
     ${r.txid ? item('TXID', r.txid) : ''}
     ${r.crc.informado ? item('CRC INFORMADO', r.crc.informado) : ''}
     ${r.crc.calculado ? item('CRC CALCULADO', r.crc.calculado) : ''}
     ${r.unico ? item('USO', 'ÚNICO') : ''}
     ${erros(r.erros)}`,
    animar,
  );
}

entradaLer.addEventListener('input', debounce(() => renderLer(true), 250));
$('#exemplo-bcb').addEventListener('click', () => {
  entradaLer.value = EXEMPLO_BCB;
  renderLer(true);
});
$('#usar-gerado').addEventListener('click', () => {
  if (!pixAtual) renderPix(false);
  entradaLer.value = pixAtual;
  renderLer(true);
});

// ---------- BOLETO ----------
const entradaBoleto = $('#entrada-boleto');
const saidaBoleto = $('#saida-boleto');

function situacao(vencimento) {
  const d = diasAte(vencimento);
  if (d === 0) return 'VENCE HOJE';
  if (d > 0) return `VENCE EM ${d} DIA${d > 1 ? 'S' : ''}`;
  return `VENCEU HÁ ${-d} DIA${d < -1 ? 'S' : ''}`;
}

function renderBoleto(animar = true) {
  const texto = entradaBoleto.value.trim();
  if (!texto) {
    imprimir(saidaBoleto, '<p class="vazio">cole uma linha digitável ou gere um exemplo</p>', false);
    return;
  }
  const r = T.lerBoleto(texto);
  if (!r.tipo) {
    imprimir(saidaBoleto, `${carimbo(false)}${erros(r.erros)}`, animar);
    return;
  }
  let vencimento = '';
  if (r.vencimento) {
    vencimento = item('VENCIMENTO', `${dataBR(r.vencimento)} (${diaDaSemana(r.vencimento)})`) + item('SITUAÇÃO', situacao(r.vencimento));
    if (!T.ehDiaUtil(r.vencimento)) {
      const feriado = T.feriadoDoDia(r.vencimento);
      vencimento += item('PAGÁVEL SEM JUROS ATÉ', dataBR(T.proximoDiaUtil(r.vencimento)));
      vencimento += `<p class="aviso">· o vencimento cai em ${esc(feriado ? feriado.nome : 'fim de semana')}; vale o próximo dia útil.</p>`;
    }
  }
  imprimir(
    saidaBoleto,
    `${carimbo(r.valido)}
     ${item('TIPO', r.tipo === 'bancario' ? 'BANCÁRIO' : 'ARRECADAÇÃO')}
     ${r.banco ? item('BANCO', `${r.banco.codigo}${r.banco.nome ? ` · ${r.banco.nome}` : ''}`) : ''}
     ${r.segmento ? item('SEGMENTO', r.segmento.descricao) : ''}
     ${r.empresa ? item('EMPRESA/ÓRGÃO', r.empresa) : ''}
     ${r.valor !== undefined ? `<p class="destaque"><small>valor do documento</small><strong>${esc(moeda(r.valor))}</strong></p>` : item('VALOR', 'NÃO INFORMADO')}
     ${vencimento}
     ${r.fatorVencimento ? item('FATOR DE VENCIMENTO', String(r.fatorVencimento)) : ''}
     ${r.linhaDigitavelFormatada ? `<p class="rotulo">LINHA DIGITÁVEL ${r.valido ? '' : '(CORRIGIDA)'}</p><p class="copia">${esc(r.linhaDigitavelFormatada)}</p>` : ''}
     ${r.codigoBarras && r.valido ? `<div class="barras" role="img" aria-label="Código de barras do boleto">${T.codigoBarrasSvg(r.codigoBarras)}</div>` : ''}
     ${erros(r.erros)}
     ${avisos(r.avisos)}`,
    animar,
  );
}

entradaBoleto.addEventListener('input', debounce(() => renderBoleto(true), 250));
$('#exemplo-boleto').addEventListener('click', () => {
  const banco = ['001', '033', '104', '237', '341', '077', '260', '756'][aleatorio(0, 7)];
  const vencimento = new Date();
  vencimento.setDate(vencimento.getDate() + aleatorio(-3, 20));
  const { linhaDigitavel } = T.montarBoleto({
    banco,
    valor: aleatorio(1990, 98990) / 100,
    vencimento,
    campoLivre: digitos(25),
  });
  entradaBoleto.value = T.formatarLinhaDigitavel(linhaDigitavel);
  renderBoleto(true);
});
$('#estragar-boleto').addEventListener('click', () => {
  if (!entradaBoleto.value.trim()) $('#exemplo-boleto').click();
  const valor = entradaBoleto.value;
  const posicoes = [...valor].map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0 && i < 30);
  const p = posicoes[aleatorio(0, posicoes.length - 1)];
  entradaBoleto.value = valor.slice(0, p) + ((Number(valor[p]) + aleatorio(1, 9)) % 10) + valor.slice(p + 1);
  renderBoleto(true);
});

// ---------- CPF/CNPJ ----------
const entradaDoc = $('#entrada-doc');
const saidaDoc = $('#saida-doc');

function renderDoc(animar = true) {
  const texto = entradaDoc.value.trim();
  if (!texto) {
    imprimir(
      saidaDoc,
      '<p class="vazio">digite um CPF ou CNPJ. Desde julho de 2026, CNPJs novos podem ter letras nas 12 primeiras posições.</p>',
      false,
    );
    return;
  }
  const r = T.validarDocumento(texto);
  if (r.tipo === 'desconhecido') {
    imprimir(saidaDoc, erros(['Digite 11 dígitos (CPF) ou 14 caracteres (CNPJ).']), false);
    return;
  }
  const nome = r.tipo === 'cpf' ? 'CPF' : r.alfanumerico ? 'CNPJ ALFANUMÉRICO' : 'CNPJ NUMÉRICO';
  imprimir(
    saidaDoc,
    `${carimbo(r.valido)}
     ${item('TIPO', nome)}
     ${item('SITUAÇÃO', r.valido ? 'DÍGITOS CONFEREM' : 'DÍGITOS NÃO CONFEREM')}
     ${r.formatado ? item('FORMATADO', r.formatado) : ''}`,
    animar,
  );
}

entradaDoc.addEventListener('input', debounce(() => renderDoc(true), 250));
document.querySelectorAll('[data-gerar]').forEach((botao) =>
  botao.addEventListener('click', () => {
    const tipo = botao.dataset.gerar;
    entradaDoc.value =
      tipo === 'cpf'
        ? T.gerarCPF({ formatado: true })
        : T.gerarCNPJ({ alfanumerico: tipo === 'cnpj-alfa', formatado: true });
    renderDoc(true);
  }),
);

// ---------- DIAS ÚTEIS ----------
const formUteis = $('#form-uteis');
const saidaUteis = $('#saida-uteis');
formUteis.elements.data.value = hojeISO();

function renderUteis(animar = true) {
  const data = formUteis.elements.data.value;
  const n = Number(formUteis.elements.n.value);
  const facultativos = formUteis.elements.facultativos.checked;
  if (!data || !Number.isInteger(n)) {
    imprimir(saidaUteis, erros(['Informe uma data e um número inteiro de dias.']), false);
    return;
  }
  try {
    const opcoes = { facultativos };
    const resultado = T.somarDiasUteis(data, n, opcoes);
    const ano = Number(data.slice(0, 4));
    const util = T.ehDiaUtil(data, opcoes);
    const feriado = T.feriadoDoDia(data, opcoes);
    const lista = T.feriadosNacionais(ano, opcoes)
      .map((f) => item(`${dataBR(f.data).slice(0, 5)} ${diaDaSemana(f.data).slice(0, 3)}`, f.nome + (f.tipo === 'facultativo' ? ' *' : '')))
      .join('');
    imprimir(
      saidaUteis,
      `<p class="destaque"><small>${n >= 0 ? `${n} dias úteis depois` : `${-n} dias úteis antes`}</small><strong>${dataBR(resultado)}</strong><small>${esc(diaDaSemana(resultado))}</small></p>
       ${item(`${dataBR(data)} É DIA ÚTIL?`, util ? 'SIM' : feriado ? `NÃO · ${feriado.nome}` : 'NÃO · fim de semana')}
       ${item('DIAS ÚTEIS ATÉ O FIM DO ANO', String(T.diasUteisEntre(data, `${ano}-12-31`, opcoes)))}
       <p class="rotulo">FERIADOS NACIONAIS DE ${ano}${facultativos ? ' (* ponto facultativo)' : ''}</p>
       ${lista}`,
      animar,
    );
  } catch (e) {
    imprimir(saidaUteis, erros([e.message]), false);
  }
}

formUteis.addEventListener('input', debounce(() => renderUteis(true), 200));
formUteis.addEventListener('submit', (e) => e.preventDefault());

// ---------- início ----------
const RENDER = { pix: renderPix, ler: renderLer, boleto: renderBoleto, doc: renderDoc, uteis: renderUteis };
const abaDoHash = () => abas.find((a) => a.dataset.aba === location.hash.slice(1));
ativar(abaDoHash() ?? abas[0], { animar: false });
window.addEventListener('hashchange', () => {
  const aba = abaDoHash();
  if (aba && aba.getAttribute('aria-selected') !== 'true') ativar(aba);
});
renderPix(false);
