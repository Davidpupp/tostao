/**
 * Feriados nacionais e dias úteis, calculados offline (inclusive a Páscoa).
 *
 * Nacionais: Lei 662/1949, Lei 6.802/1980 e Lei 14.759/2023 (20 de novembro,
 * a partir de 2024). Carnaval, Quarta-feira de Cinzas e Corpus Christi são pontos
 * facultativos e só entram com `facultativos: true`.
 */
import { DIA_MS, isoDeDiaUTC, paraDiaUTC } from './util.ts';

export interface Feriado {
  data: string;
  nome: string;
  tipo: 'nacional' | 'facultativo';
}

export interface OpcoesDiasUteis {
  /** Considera Carnaval, Cinzas e Corpus Christi como dias não úteis. */
  facultativos?: boolean;
  /** Feriados extras (estaduais, municipais, recessos) em AAAA-MM-DD. */
  extras?: string[];
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em AAAA-MM-DD. */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDeDiaUTC(Date.UTC(ano, mes - 1, dia));
}

/** Lista os feriados nacionais do ano, em ordem cronológica. */
export function feriadosNacionais(ano: number, opcoes: { facultativos?: boolean } = {}): Feriado[] {
  if (!Number.isInteger(ano) || ano < 1950 || ano > 2199) throw new RangeError('Ano fora do intervalo suportado (1950–2199).');
  const p = paraDiaUTC(pascoa(ano));
  const relativo = (dias: number) => isoDeDiaUTC(p + dias * DIA_MS);
  const fixo = (mes: number, dia: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

  const lista: Feriado[] = [
    { data: fixo(1, 1), nome: 'Confraternização Universal', tipo: 'nacional' },
    { data: relativo(-2), nome: 'Paixão de Cristo', tipo: 'nacional' },
    { data: fixo(4, 21), nome: 'Tiradentes', tipo: 'nacional' },
    { data: fixo(5, 1), nome: 'Dia do Trabalho', tipo: 'nacional' },
    { data: fixo(9, 7), nome: 'Independência do Brasil', tipo: 'nacional' },
    { data: fixo(10, 12), nome: 'Nossa Senhora Aparecida', tipo: 'nacional' },
    { data: fixo(11, 2), nome: 'Finados', tipo: 'nacional' },
    { data: fixo(11, 15), nome: 'Proclamação da República', tipo: 'nacional' },
    { data: fixo(12, 25), nome: 'Natal', tipo: 'nacional' },
  ];
  if (ano >= 2024) lista.push({ data: fixo(11, 20), nome: 'Dia Nacional de Zumbi e da Consciência Negra', tipo: 'nacional' });
  if (opcoes.facultativos) {
    lista.push(
      { data: relativo(-48), nome: 'Carnaval (segunda-feira)', tipo: 'facultativo' },
      { data: relativo(-47), nome: 'Carnaval (terça-feira)', tipo: 'facultativo' },
      { data: relativo(-46), nome: 'Quarta-feira de Cinzas', tipo: 'facultativo' },
      { data: relativo(60), nome: 'Corpus Christi', tipo: 'facultativo' },
    );
  }
  return lista.sort((x, y) => x.data.localeCompare(y.data));
}

const cache = new Map<string, Set<string>>();

function diasNaoUteis(ano: number, facultativos: boolean): Set<string> {
  const chave = `${ano}:${facultativos}`;
  let conjunto = cache.get(chave);
  if (!conjunto) {
    conjunto = new Set(feriadosNacionais(ano, { facultativos }).map((f) => f.data));
    cache.set(chave, conjunto);
  }
  return conjunto;
}

function ehUtilUTC(t: number, opcoes: OpcoesDiasUteis): boolean {
  const d = new Date(t);
  const semana = d.getUTCDay();
  if (semana === 0 || semana === 6) return false;
  const iso = isoDeDiaUTC(t);
  if (diasNaoUteis(d.getUTCFullYear(), Boolean(opcoes.facultativos)).has(iso)) return false;
  return !opcoes.extras?.includes(iso);
}

/** Retorna o feriado nacional da data, se houver. */
export function feriadoDoDia(data: Date | string, opcoes: { facultativos?: boolean } = {}): Feriado | undefined {
  const iso = isoDeDiaUTC(paraDiaUTC(data));
  return feriadosNacionais(Number(iso.slice(0, 4)), opcoes).find((f) => f.data === iso);
}

/** Dia útil = segunda a sexta, fora de feriados nacionais (e dos extras informados). */
export function ehDiaUtil(data: Date | string, opcoes: OpcoesDiasUteis = {}): boolean {
  return ehUtilUTC(paraDiaUTC(data), opcoes);
}

/** A própria data, se for útil; senão o próximo dia útil. Ex.: vencimento de boleto em feriado. */
export function proximoDiaUtil(data: Date | string, opcoes: OpcoesDiasUteis = {}): string {
  let t = paraDiaUTC(data);
  while (!ehUtilUTC(t, opcoes)) t += DIA_MS;
  return isoDeDiaUTC(t);
}

/** Soma (ou subtrai, com `n` negativo) dias úteis a uma data. */
export function somarDiasUteis(data: Date | string, n: number, opcoes: OpcoesDiasUteis = {}): string {
  if (!Number.isInteger(n)) throw new TypeError('n deve ser um número inteiro.');
  let t = paraDiaUTC(data);
  const passo = n >= 0 ? DIA_MS : -DIA_MS;
  let restantes = Math.abs(n);
  while (restantes > 0) {
    t += passo;
    if (ehUtilUTC(t, opcoes)) restantes--;
  }
  return isoDeDiaUTC(t);
}

/**
 * Conta os dias úteis no intervalo (inicio, fim] — exclui o dia inicial e inclui o
 * final, como em contagem de prazos. Negativo se `fim` vier antes de `inicio`.
 */
export function diasUteisEntre(inicio: Date | string, fim: Date | string, opcoes: OpcoesDiasUteis = {}): number {
  const a = paraDiaUTC(inicio);
  const b = paraDiaUTC(fim);
  if (b < a) return -diasUteisEntre(fim, inicio, opcoes);
  let total = 0;
  for (let t = a + DIA_MS; t <= b; t += DIA_MS) if (ehUtilUTC(t, opcoes)) total++;
  return total;
}
