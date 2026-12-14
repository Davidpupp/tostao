/**
 * CNPJ numérico e alfanumérico.
 *
 * A partir de julho de 2026 a Receita Federal passou a emitir CNPJs com letras
 * nas 12 primeiras posições (IN RFB 2.229/2024). Os dois dígitos verificadores
 * continuam numéricos e são calculados pelo módulo 11, usando como valor de cada
 * caractere o seu código ASCII menos 48 ('0' = 0 … '9' = 9, 'A' = 17 … 'Z' = 42).
 * CNPJs antigos, só com números, continuam válidos com o mesmo algoritmo.
 */

const PESOS_DV1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_DV2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Remove máscara e espaços e converte para maiúsculas. */
export function normalizarCNPJ(cnpj: string): string {
  return cnpj.replace(/[.\-/\s]/g, '').toUpperCase();
}

function digito(base: string, pesos: number[]): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i]!;
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

/** Calcula os dois dígitos verificadores para uma base de 12 caracteres. */
export function calcularDVsCNPJ(base: string): string {
  const b = normalizarCNPJ(base);
  if (!/^[0-9A-Z]{12}$/.test(b)) throw new TypeError('A base do CNPJ deve ter 12 caracteres [0-9A-Z].');
  const dv1 = digito(b, PESOS_DV1);
  const dv2 = digito(b + dv1, PESOS_DV2);
  return `${dv1}${dv2}`;
}

/** Valida CNPJ numérico ou alfanumérico, com ou sem máscara. */
export function validarCNPJ(cnpj: string): boolean {
  const c = normalizarCNPJ(cnpj);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) return false;
  if (/^(.)\1{13}$/.test(c)) return false;
  return c.slice(12) === calcularDVsCNPJ(c.slice(0, 12));
}

/** Indica se o CNPJ usa o novo formato com letras. */
export function cnpjEhAlfanumerico(cnpj: string): boolean {
  return /[A-Z]/.test(normalizarCNPJ(cnpj).slice(0, 12));
}

/** Formata como XX.XXX.XXX/XXXX-XX. */
export function formatarCNPJ(cnpj: string): string {
  const c = normalizarCNPJ(cnpj);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) throw new TypeError('CNPJ deve ter 14 caracteres.');
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}

/** Gera um CNPJ válido (matriz 0001). Com `alfanumerico: true`, usa o novo formato. */
export function gerarCNPJ(opcoes: { alfanumerico?: boolean; formatado?: boolean } = {}): string {
  const chars = opcoes.alfanumerico ? ALFABETO : ALFABETO.slice(0, 10);
  let raiz = '';
  do {
    raiz = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (opcoes.alfanumerico && !/[A-Z]/.test(raiz));
  const base = `${raiz}0001`;
  const cnpj = base + calcularDVsCNPJ(base);
  return opcoes.formatado ? formatarCNPJ(cnpj) : cnpj;
}
