#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
  diasUteisEntre,
  feriadosNacionais,
  gerarCNPJ,
  gerarCPF,
  gerarPix,
  lerBoleto,
  lerPix,
  qrCodeTerminal,
  somarDiasUteis,
  validarDocumento,
} from './index.ts';
import { formatarMoeda } from './util.ts';

const cor = !process.env.NO_COLOR && process.stdout.isTTY;
const pinta = (codigo: string) => (s: string) => (cor ? `\x1b[${codigo}m${s}\x1b[0m` : s);
const verde = pinta('32');
const vermelho = pinta('31');
const amarelo = pinta('33');
const cinza = pinta('90');
const negrito = pinta('1');

const dataBR = (iso: string) => iso.split('-').reverse().join('/');
const campo = (rotulo: string, valor: string | undefined) => {
  if (valor) console.log(`  ${cinza(rotulo.padEnd(13))} ${valor}`);
};

const AJUDA = `
${negrito('tostão')} — PIX, boleto, CPF/CNPJ e dias úteis no terminal

${negrito('Uso')}
  tostao pix --chave <chave> --nome <nome> --cidade <cidade> [--valor 19.90] [--txid ID] [--descricao "texto"]
  tostao ler-pix "<código copia e cola>"
  tostao boleto "<linha digitável ou código de barras>"
  tostao doc <cpf|cnpj>              valida CPF ou CNPJ (inclusive alfanumérico)
  tostao gerar cpf|cnpj|cnpj-alfa    gera documento válido para testes
  tostao feriados [ano] [--facultativos]
  tostao uteis <AAAA-MM-DD> <+N|-N>  soma dias úteis
  tostao uteis <AAAA-MM-DD> <AAAA-MM-DD>   conta dias úteis entre datas
  tostao qr "<texto>"                desenha um QR Code no terminal

${negrito('Exemplo')}
  npx github:Davidpupp/tostao pix --chave voce@email.com --nome "Sua Loja" --cidade "Sorocaba" --valor 25
`;

function falhar(msg: string): never {
  console.error(vermelho(`✖ ${msg}`));
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    chave: { type: 'string' },
    nome: { type: 'string' },
    cidade: { type: 'string' },
    valor: { type: 'string' },
    txid: { type: 'string' },
    descricao: { type: 'string' },
    'sem-qr': { type: 'boolean' },
    facultativos: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' },
  },
});

const [comando, ...args] = positionals;

if (values.version) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  console.log(pkg.version);
  process.exit(0);
}
if (!comando || values.help) {
  console.log(AJUDA);
  process.exit(comando || values.help ? 0 : 1);
}

try {
  switch (comando) {
    case 'pix': {
      if (!values.chave || !values.nome || !values.cidade) falhar('Informe --chave, --nome e --cidade.');
      const valor = values.valor ? Number(values.valor.replace(',', '.')) : undefined;
      const codigo = gerarPix({
        chave: values.chave,
        nome: values.nome,
        cidade: values.cidade,
        valor,
        txid: values.txid,
        descricao: values.descricao,
      });
      if (!values['sem-qr']) console.log(`\n${qrCodeTerminal(codigo)}\n`);
      console.log(cinza('PIX copia e cola:'));
      console.log(codigo);
      break;
    }
    case 'ler-pix': {
      const r = lerPix(args.join(' '));
      console.log(r.valido ? verde('✔ PIX válido') : vermelho('✖ PIX com problemas'));
      campo('Recebedor', r.nome);
      campo('Cidade', r.cidade);
      campo('Chave', r.chave && `${r.chave} ${cinza(`(${r.tipoChave ?? '?'})`)}`);
      campo('URL', r.url);
      campo('Valor', r.valor !== undefined ? formatarMoeda(r.valor) : 'definido pelo pagador');
      campo('Descrição', r.descricao);
      campo('TXID', r.txid);
      campo('Tipo', r.dinamico ? 'dinâmico' : 'estático');
      for (const e of r.erros) console.log(`  ${vermelho('•')} ${e}`);
      process.exitCode = r.valido ? 0 : 2;
      break;
    }
    case 'boleto': {
      const r = lerBoleto(args.join(''));
      console.log(r.valido ? verde(`✔ Boleto ${r.tipo === 'bancario' ? 'bancário' : 'de arrecadação'} válido`) : vermelho('✖ Boleto inválido'));
      if (r.banco) campo('Banco', `${r.banco.codigo}${r.banco.nome ? ` · ${r.banco.nome}` : ''}`);
      if (r.segmento) campo('Segmento', `${r.segmento.codigo} · ${r.segmento.descricao}`);
      campo('Valor', r.valor !== undefined ? formatarMoeda(r.valor) : undefined);
      campo('Vencimento', r.vencimento && dataBR(r.vencimento));
      campo('Linha', r.linhaDigitavelFormatada);
      campo('Cód. barras', r.codigoBarras);
      for (const e of r.erros) console.log(`  ${vermelho('•')} ${e}`);
      for (const a of r.avisos) console.log(`  ${amarelo('•')} ${a}`);
      process.exitCode = r.valido ? 0 : 2;
      break;
    }
    case 'doc': {
      const r = validarDocumento(args.join(''));
      if (r.tipo === 'desconhecido') falhar('Não parece CPF (11 dígitos) nem CNPJ (14 caracteres).');
      const nome = r.tipo === 'cpf' ? 'CPF' : r.alfanumerico ? 'CNPJ alfanumérico' : 'CNPJ';
      console.log(r.valido ? verde(`✔ ${nome} válido: ${r.formatado}`) : vermelho(`✖ ${nome} inválido`));
      process.exitCode = r.valido ? 0 : 2;
      break;
    }
    case 'gerar': {
      const tipo = args[0];
      if (tipo === 'cpf') console.log(gerarCPF({ formatado: true }));
      else if (tipo === 'cnpj') console.log(gerarCNPJ({ formatado: true }));
      else if (tipo === 'cnpj-alfa') console.log(gerarCNPJ({ alfanumerico: true, formatado: true }));
      else falhar('Use: tostao gerar cpf | cnpj | cnpj-alfa');
      break;
    }
    case 'feriados': {
      const ano = args[0] ? Number(args[0]) : new Date().getFullYear();
      for (const f of feriadosNacionais(ano, { facultativos: values.facultativos })) {
        const dia = new Date(`${f.data}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
        const etiqueta = f.tipo === 'facultativo' ? cinza(' (ponto facultativo)') : '';
        console.log(`  ${dataBR(f.data)} ${cinza(dia.padEnd(5))} ${f.nome}${etiqueta}`);
      }
      break;
    }
    case 'uteis': {
      const [data, alvo] = args;
      if (!data || !alvo) falhar('Use: tostao uteis 2026-12-20 +5   ou   tostao uteis 2026-12-01 2026-12-31');
      const opcoes = { facultativos: values.facultativos };
      if (/^[+-]?\d+$/.test(alvo)) {
        console.log(dataBR(somarDiasUteis(data, Number(alvo), opcoes)));
      } else {
        console.log(`${diasUteisEntre(data, alvo, opcoes)} dias úteis`);
      }
      break;
    }
    case 'qr':
      console.log(qrCodeTerminal(args.join(' ')));
      break;
    default:
      falhar(`Comando desconhecido: ${comando}. Rode "tostao --help".`);
  }
} catch (e) {
  falhar((e as Error).message);
}
