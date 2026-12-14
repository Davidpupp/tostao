import { somenteDigitos } from './util.ts';

function digitoCPF(base: string): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Valida um CPF com ou sem máscara. Rejeita sequências repetidas (000.000.000-00 etc.). */
export function validarCPF(cpf: string): boolean {
  if (/[^\d.\-\s]/.test(cpf)) return false;
  const d = somenteDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv1 = digitoCPF(d.slice(0, 9));
  const dv2 = digitoCPF(d.slice(0, 9) + dv1);
  return d.endsWith(`${dv1}${dv2}`);
}

/** Formata 11 dígitos como 000.000.000-00. */
export function formatarCPF(cpf: string): string {
  const d = somenteDigitos(cpf);
  if (d.length !== 11) throw new TypeError('CPF deve ter 11 dígitos.');
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Gera um CPF válido aleatório, útil para testes e seeds. */
export function gerarCPF(opcoes: { formatado?: boolean } = {}): string {
  let base = '';
  do {
    base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  } while (/^(\d)\1{8}$/.test(base));
  const dv1 = digitoCPF(base);
  const cpf = base + dv1 + digitoCPF(base + dv1);
  return opcoes.formatado ? formatarCPF(cpf) : cpf;
}
