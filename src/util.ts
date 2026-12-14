/** Utilitários internos compartilhados pelos módulos. */

export const DIA_MS = 86_400_000;

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D+/g, '');
}

export function removerAcentos(valor: string): string {
  return valor.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Aceita `Date` (usa o dia do calendário local) ou `'AAAA-MM-DD'` e devolve o instante UTC da meia-noite. */
export function paraDiaUTC(data: Date | string): number {
  if (typeof data === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data.trim());
    if (!m) throw new TypeError(`Data inválida: "${data}". Use o formato AAAA-MM-DD.`);
    const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (new Date(t).toISOString().slice(0, 10) !== data.trim()) {
      throw new TypeError(`Data inexistente: "${data}".`);
    }
    return t;
  }
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) {
    throw new TypeError('Data inválida.');
  }
  return Date.UTC(data.getFullYear(), data.getMonth(), data.getDate());
}

export function isoDeDiaUTC(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}
