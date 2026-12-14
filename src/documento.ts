import { formatarCPF, validarCPF } from './cpf.ts';
import { cnpjEhAlfanumerico, formatarCNPJ, normalizarCNPJ, validarCNPJ } from './cnpj.ts';

export interface DocumentoValidado {
  tipo: 'cpf' | 'cnpj' | 'desconhecido';
  valido: boolean;
  /** Versão com máscara, quando o documento é válido. */
  formatado?: string;
  /** Só para CNPJ: indica o novo formato com letras. */
  alfanumerico?: boolean;
}

/** Descobre se o texto é CPF ou CNPJ (numérico ou alfanumérico) e valida. */
export function validarDocumento(documento: string): DocumentoValidado {
  const limpo = normalizarCNPJ(documento);
  if (/^\d{11}$/.test(limpo)) {
    const valido = validarCPF(limpo);
    return { tipo: 'cpf', valido, formatado: valido ? formatarCPF(limpo) : undefined };
  }
  if (/^[0-9A-Z]{12}\d{2}$/.test(limpo)) {
    const valido = validarCNPJ(limpo);
    return {
      tipo: 'cnpj',
      valido,
      formatado: valido ? formatarCNPJ(limpo) : undefined,
      alfanumerico: cnpjEhAlfanumerico(limpo),
    };
  }
  return { tipo: 'desconhecido', valido: false };
}
