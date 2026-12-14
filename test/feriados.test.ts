import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  diasUteisEntre,
  ehDiaUtil,
  feriadoDoDia,
  feriadosNacionais,
  pascoa,
  proximoDiaUtil,
  somarDiasUteis,
} from '../src/index.ts';

describe('Páscoa', () => {
  it('acerta datas conhecidas', () => {
    assert.equal(pascoa(2024), '2024-03-31');
    assert.equal(pascoa(2025), '2025-04-20');
    assert.equal(pascoa(2026), '2026-04-05');
    assert.equal(pascoa(2027), '2027-03-28');
    assert.equal(pascoa(2038), '2038-04-25');
  });
});

describe('feriados nacionais', () => {
  it('lista os feriados de 2026 com móveis corretos', () => {
    const datas = feriadosNacionais(2026).map((f) => f.data);
    assert.deepEqual(datas, [
      '2026-01-01',
      '2026-04-03',
      '2026-04-21',
      '2026-05-01',
      '2026-09-07',
      '2026-10-12',
      '2026-11-02',
      '2026-11-15',
      '2026-11-20',
      '2026-12-25',
    ]);
  });

  it('só inclui o 20 de novembro a partir de 2024', () => {
    assert.equal(feriadosNacionais(2023).some((f) => f.data === '2023-11-20'), false);
    assert.equal(feriadosNacionais(2024).some((f) => f.data === '2024-11-20'), true);
  });

  it('inclui Carnaval e Corpus Christi como facultativos sob demanda', () => {
    const lista = feriadosNacionais(2026, { facultativos: true });
    assert.equal(lista.find((f) => f.data === '2026-02-17')?.nome, 'Carnaval (terça-feira)');
    assert.equal(lista.find((f) => f.data === '2026-06-04')?.nome, 'Corpus Christi');
    assert.equal(feriadoDoDia('2026-06-04'), undefined);
    assert.equal(feriadoDoDia('2026-06-04', { facultativos: true })?.tipo, 'facultativo');
  });
});

describe('dias úteis', () => {
  it('identifica fins de semana e feriados', () => {
    assert.equal(ehDiaUtil('2026-12-14'), true);
    assert.equal(ehDiaUtil('2026-12-19'), false);
    assert.equal(ehDiaUtil('2026-12-25'), false);
    assert.equal(ehDiaUtil('2026-02-17'), true);
    assert.equal(ehDiaUtil('2026-02-17', { facultativos: true }), false);
    assert.equal(ehDiaUtil('2026-07-09', { extras: ['2026-07-09'] }), false);
  });

  it('soma e subtrai dias úteis pulando o Natal', () => {
    assert.equal(somarDiasUteis('2026-12-24', 1), '2026-12-28');
    assert.equal(somarDiasUteis('2026-12-28', -1), '2026-12-24');
    assert.equal(somarDiasUteis('2026-12-14', 0), '2026-12-14');
    assert.equal(somarDiasUteis('2026-12-18', 5), '2026-12-28');
  });

  it('acha o próximo dia útil (vencimento de boleto em feriado)', () => {
    assert.equal(proximoDiaUtil('2026-12-25'), '2026-12-28');
    assert.equal(proximoDiaUtil('2026-12-23'), '2026-12-23');
  });

  it('conta dias úteis entre datas', () => {
    assert.equal(diasUteisEntre('2026-12-01', '2026-12-31'), 21);
    assert.equal(diasUteisEntre('2026-12-31', '2026-12-01'), -21);
    assert.equal(diasUteisEntre('2026-12-14', '2026-12-14'), 0);
  });

  it('aceita objetos Date', () => {
    assert.equal(ehDiaUtil(new Date(2026, 11, 25)), false);
  });

  it('rejeita datas inexistentes', () => {
    assert.throws(() => ehDiaUtil('2026-02-30'), /inexistente/);
  });
});
