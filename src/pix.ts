/**
 * PIX "copia e cola" (BR Code), no padrão EMV® QRCPS-MPM usado pelo Banco Central.
 *
 * Estrutura TLV: cada campo é `ID (2) + TAMANHO (2) + VALOR`. O payload termina
 * sempre no campo 63 (CRC16) calculado sobre todo o texto anterior, incluindo "6304".
 */
import { crc16 } from './crc16.ts';
import { validarCPF } from './cpf.ts';
import { normalizarCNPJ, validarCNPJ } from './cnpj.ts';
import { removerAcentos, somenteDigitos } from './util.ts';

export type TipoChavePix = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';

export interface OpcoesPix {
  /** Chave PIX: CPF, CNPJ, e-mail, telefone ou chave aleatória (EVP). */
  chave: string;
  /** Força o tipo da chave quando a detecção automática for ambígua (ex.: telefone de 11 dígitos). */
  tipoChave?: TipoChavePix;
  /** Nome do recebedor. Acentos são removidos e o texto é cortado em 25 caracteres. */
  nome: string;
  /** Cidade do recebedor. Acentos são removidos e o texto é cortado em 15 caracteres. */
  cidade: string;
  /** Valor em reais. Omitido = o pagador digita o valor. */
  valor?: number;
  /** Identificador da transação (até 25 caracteres alfanuméricos). Padrão: "***". */
  txid?: string;
  /** Mensagem exibida ao pagador (campo 26.02). */
  descricao?: string;
  /** CEP do recebedor (campo 61), opcional. */
  cep?: string;
  /** Marca o QR como de uso único (campo 01 = "12"). */
  unico?: boolean;
}

export interface PixLido {
  valido: boolean;
  erros: string[];
  payload: string;
  chave?: string;
  tipoChave?: TipoChavePix;
  /** URL do payload JSON quando o QR é dinâmico (campo 26.25). */
  url?: string;
  dinamico: boolean;
  unico: boolean;
  descricao?: string;
  valor?: number;
  nome?: string;
  cidade?: string;
  cep?: string;
  txid?: string;
  crc: { informado?: string; calculado?: string };
}

const GUI_PIX = 'br.gov.bcb.pix';
const RE_EVP = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Monta um campo TLV. */
export function tlv(id: string, valor: string): string {
  if (valor.length > 99) throw new RangeError(`O campo ${id} excede 99 caracteres.`);
  return id + String(valor.length).padStart(2, '0') + valor;
}

/** Lê uma sequência de campos TLV. Lança erro se a estrutura estiver quebrada. */
export function lerTLV(texto: string): Map<string, string> {
  const campos = new Map<string, string>();
  let i = 0;
  while (i < texto.length) {
    const id = texto.slice(i, i + 2);
    const tamanho = texto.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(tamanho)) {
      throw new SyntaxError(`Campo malformado na posição ${i}.`);
    }
    const valor = texto.slice(i + 4, i + 4 + Number(tamanho));
    if (valor.length !== Number(tamanho)) {
      throw new SyntaxError(`O campo ${id} declara ${Number(tamanho)} caracteres, mas o texto acaba antes.`);
    }
    campos.set(id, valor);
    i += 4 + valor.length;
  }
  return campos;
}

/** Limpa texto livre para o BR Code: sem acentos, ASCII imprimível, espaços colapsados. */
function limparTexto(valor: string, maximo: number): string {
  return removerAcentos(valor)
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximo)
    .trim();
}

/**
 * Identifica o tipo da chave PIX e a normaliza no formato do DICT
 * (telefone como +55DDDNUMERO, e-mail e EVP em minúsculas, CPF/CNPJ sem máscara).
 */
export function identificarChavePix(chave: string, tipo?: TipoChavePix): { tipo: TipoChavePix; chave: string } {
  const bruta = chave.trim();
  const digitos = somenteDigitos(bruta);
  const detectado: TipoChavePix | undefined =
    tipo ??
    (RE_EVP.test(bruta)
      ? 'aleatoria'
      : bruta.includes('@')
        ? 'email'
        : bruta.startsWith('+') || /^\(\d{2}\)/.test(bruta)
          ? 'telefone'
          : /^[\d.\-\s]+$/.test(bruta) && validarCPF(bruta)
            ? 'cpf'
            : validarCNPJ(bruta)
              ? 'cnpj'
              : /^[\d\s\-()]+$/.test(bruta) &&
                  (digitos.length === 10 ||
                    digitos.length === 11 ||
                    (digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)))
                ? 'telefone'
                : undefined);

  switch (detectado) {
    case 'aleatoria':
      if (!RE_EVP.test(bruta)) throw new TypeError('Chave aleatória deve ser um UUID.');
      return { tipo: 'aleatoria', chave: bruta.toLowerCase() };
    case 'email':
      if (!RE_EMAIL.test(bruta) || bruta.length > 77) throw new TypeError('E-mail inválido para chave PIX.');
      return { tipo: 'email', chave: bruta.toLowerCase() };
    case 'telefone': {
      const nacional = digitos.startsWith('55') && digitos.length >= 12 ? digitos.slice(2) : digitos;
      if (nacional.length !== 10 && nacional.length !== 11) {
        throw new TypeError('Telefone deve ter DDD + número (10 ou 11 dígitos).');
      }
      return { tipo: 'telefone', chave: `+55${nacional}` };
    }
    case 'cpf':
      if (!validarCPF(bruta)) throw new TypeError('CPF inválido.');
      return { tipo: 'cpf', chave: digitos };
    case 'cnpj':
      if (!validarCNPJ(bruta)) throw new TypeError('CNPJ inválido.');
      return { tipo: 'cnpj', chave: normalizarCNPJ(bruta) };
    default:
      throw new TypeError(`Não reconheci "${chave}" como chave PIX (CPF, CNPJ, e-mail, telefone ou aleatória).`);
  }
}

function formatarValorPix(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) throw new RangeError('O valor deve ser maior que zero.');
  const texto = valor.toFixed(2);
  if (texto.length > 13) throw new RangeError('Valor alto demais para o BR Code.');
  return texto;
}

/** Gera o código PIX "copia e cola" de um QR estático. */
export function gerarPix(opcoes: OpcoesPix): string {
  const { chave } = identificarChavePix(opcoes.chave, opcoes.tipoChave);
  const nome = limparTexto(opcoes.nome, 25);
  const cidade = limparTexto(opcoes.cidade, 15);
  if (!nome) throw new TypeError('Informe o nome do recebedor.');
  if (!cidade) throw new TypeError('Informe a cidade do recebedor.');

  const txid = opcoes.txid?.trim() || '***';
  if (txid !== '***' && !/^[A-Za-z0-9]{1,25}$/.test(txid)) {
    throw new TypeError('O txid deve ter de 1 a 25 caracteres alfanuméricos, sem espaços.');
  }

  let conta = tlv('00', GUI_PIX) + tlv('01', chave);
  const descricao = opcoes.descricao ? limparTexto(opcoes.descricao, 99) : '';
  if (descricao) {
    const espaco = 99 - conta.length - 4;
    if (descricao.length > espaco) {
      throw new RangeError(`A descrição pode ter no máximo ${Math.max(espaco, 0)} caracteres com esta chave.`);
    }
    conta += tlv('02', descricao);
  }

  let payload = tlv('00', '01');
  if (opcoes.unico) payload += tlv('01', '12');
  payload += tlv('26', conta) + tlv('52', '0000') + tlv('53', '986');
  if (opcoes.valor !== undefined) payload += tlv('54', formatarValorPix(opcoes.valor));
  payload += tlv('58', 'BR') + tlv('59', nome) + tlv('60', cidade);
  if (opcoes.cep) {
    const cep = somenteDigitos(opcoes.cep);
    if (cep.length !== 8) throw new TypeError('CEP deve ter 8 dígitos.');
    payload += tlv('61', cep);
  }
  payload += tlv('62', tlv('05', txid));
  payload += '6304';
  return payload + crc16(payload);
}

/**
 * Lê um PIX "copia e cola" (estático ou dinâmico) e confere o CRC.
 * Nunca lança erro: problemas vêm em `erros` e `valido` fica `false`.
 */
export function lerPix(entrada: string): PixLido {
  const payload = entrada.replace(/[\r\n]+/g, '').trim();
  const r: PixLido = { valido: false, erros: [], payload, dinamico: false, unico: false, crc: {} };

  let campos: Map<string, string>;
  try {
    campos = lerTLV(payload);
  } catch (e) {
    r.erros.push((e as Error).message);
    return r;
  }

  if (campos.get('00') !== '01') r.erros.push('Campo 00 (versão do payload) deve ser "01".');

  if (!/6304[0-9A-Fa-f]{4}$/.test(payload)) {
    r.erros.push('CRC (campo 63) ausente ou fora do final do código.');
  } else {
    r.crc.informado = payload.slice(-4).toUpperCase();
    r.crc.calculado = crc16(payload.slice(0, -4));
    if (r.crc.informado !== r.crc.calculado) {
      r.erros.push(`CRC não confere: informado ${r.crc.informado}, calculado ${r.crc.calculado}. O código foi alterado ou digitado errado.`);
    }
  }

  let achouConta = false;
  for (let id = 26; id <= 51; id++) {
    const bruto = campos.get(String(id));
    if (!bruto) continue;
    let sub: Map<string, string>;
    try {
      sub = lerTLV(bruto);
    } catch {
      continue;
    }
    if (sub.get('00')?.toLowerCase() !== GUI_PIX) continue;
    achouConta = true;
    r.chave = sub.get('01');
    r.descricao = sub.get('02');
    r.url = sub.get('25');
    break;
  }
  if (!achouConta) r.erros.push('Nenhuma conta PIX (br.gov.bcb.pix) encontrada no código.');
  else if (!r.chave && !r.url) r.erros.push('O código não traz chave nem URL de cobrança.');

  if (r.chave) {
    try {
      r.tipoChave = identificarChavePix(r.chave).tipo;
    } catch {
      r.erros.push(`Chave PIX em formato desconhecido: ${r.chave}`);
    }
  }
  r.dinamico = Boolean(r.url);
  r.unico = campos.get('01') === '12';

  const valor = campos.get('54');
  if (valor !== undefined) {
    if (/^\d+(\.\d{1,2})?$/.test(valor)) r.valor = Number(valor);
    else r.erros.push(`Valor em formato inválido: "${valor}".`);
  }
  if (campos.get('53') !== '986') r.erros.push('Moeda (campo 53) deve ser 986 (Real).');
  if (campos.get('58') !== 'BR') r.erros.push('País (campo 58) deve ser BR.');

  r.nome = campos.get('59');
  r.cidade = campos.get('60');
  r.cep = campos.get('61');
  if (!r.nome) r.erros.push('Nome do recebedor (campo 59) ausente.');
  if (!r.cidade) r.erros.push('Cidade do recebedor (campo 60) ausente.');

  const adicionais = campos.get('62');
  if (adicionais) {
    try {
      r.txid = lerTLV(adicionais).get('05');
    } catch {
      r.erros.push('Campo 62 (dados adicionais) malformado.');
    }
  }

  r.valido = r.erros.length === 0;
  return r;
}
