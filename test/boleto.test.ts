import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  dataDoFator,
  fatorDeVencimento,
  formatarLinhaDigitavel,
  lerBoleto,
  mod10,
  mod11Arrecadacao,
  montarBoleto,
} from '../src/index.ts';

describe('fator de vencimento', () => {
  it('segue a tabela FEBRABAN, inclusive a virada de fevereiro de 2025', () => {
    assert.equal(fatorDeVencimento('2000-07-03'), 1000);
    assert.equal(fatorDeVencimento('2025-02-21'), 9999);
    assert.equal(fatorDeVencimento('2025-02-22'), 1000);
    assert.equal(fatorDeVencimento('2026-12-14'), 1660);
  });

  it('resolve o ciclo certo a partir da data de referência', () => {
    assert.equal(dataDoFator(1000, '2001-01-01'), '2000-07-03');
    assert.equal(dataDoFator(1000, '2025-03-01'), '2025-02-22');
    assert.equal(dataDoFator(9999, '2026-12-14'), '2025-02-21');
    assert.equal(dataDoFator(1660, '2026-12-14'), '2026-12-14');
    assert.equal(dataDoFator(0), undefined);
  });
});

describe('boleto bancário', () => {
  const livre = '1234567890123456789012345';
  const { codigoBarras, linhaDigitavel } = montarBoleto({ banco: '341', valor: 1234.56, vencimento: '2026-12-20', campoLivre: livre });

  it('monta código de barras e linha com tamanhos corretos', () => {
    assert.equal(codigoBarras.length, 44);
    assert.equal(linhaDigitavel.length, 47);
    assert.equal(codigoBarras.slice(5, 19), '16660000123456');
  });

  it('lê a linha digitável de volta', () => {
    const r = lerBoleto(formatarLinhaDigitavel(linhaDigitavel), { referencia: '2026-12-14' });
    assert.equal(r.valido, true, r.erros.join('; '));
    assert.equal(r.tipo, 'bancario');
    assert.equal(r.banco?.nome, 'Itaú Unibanco');
    assert.equal(r.valor, 1234.56);
    assert.equal(r.vencimento, '2026-12-20');
    assert.equal(r.codigoBarras, codigoBarras);
    assert.equal(r.campoLivre, livre);
  });

  it('lê o código de barras e gera a mesma linha', () => {
    const r = lerBoleto(codigoBarras, { referencia: '2026-12-14' });
    assert.equal(r.valido, true);
    assert.equal(r.linhaDigitavel, linhaDigitavel);
  });

  it('aponta exatamente qual dígito foi digitado errado', () => {
    const errada = linhaDigitavel.slice(0, 12) + ((Number(linhaDigitavel[12]) + 1) % 10) + linhaDigitavel.slice(13);
    const r = lerBoleto(errada);
    assert.equal(r.valido, false);
    assert.match(r.erros.join(' '), /2º campo/);
  });

  it('detecta qualquer troca de um dígito no código de barras', () => {
    for (let i = 0; i < 44; i++) {
      if (i === 4) continue;
      const trocado = codigoBarras.slice(0, i) + ((Number(codigoBarras[i]) + 3) % 10) + codigoBarras.slice(i + 1);
      if (trocado[0] === '8') continue;
      assert.equal(lerBoleto(trocado).valido, false, `troca na posição ${i} passou`);
    }
  });

  it('aceita boleto sem vencimento e sem valor', () => {
    const b = montarBoleto({ banco: '001', campoLivre: '0'.repeat(25) });
    const r = lerBoleto(b.linhaDigitavel);
    assert.equal(r.valido, true);
    assert.equal(r.vencimento, undefined);
    assert.equal(r.valor, undefined);
    assert.ok(r.avisos.some((a) => a.includes('sem valor')));
  });
});

describe('boleto de arrecadação', () => {
  function montarArrecadacao(identificador: '6' | '8', valorCentavos: number): string {
    const corpo = `8${'3'}${identificador}`;
    const resto = String(valorCentavos).padStart(11, '0') + '0123' + '4'.repeat(25);
    const semDv = corpo + resto;
    const dv = identificador === '6' ? mod10(semDv) : mod11Arrecadacao(semDv);
    return corpo + dv + resto;
  }

  for (const id of ['6', '8'] as const) {
    it(`lê conta de energia com módulo ${id === '6' ? '10' : '11'}`, () => {
      const barras = montarArrecadacao(id, 15790);
      const daBarra = lerBoleto(barras);
      assert.equal(daBarra.valido, true, daBarra.erros.join('; '));
      assert.equal(daBarra.tipo, 'arrecadacao');
      assert.equal(daBarra.segmento?.descricao, 'Energia elétrica e gás');
      assert.equal(daBarra.valor, 157.9);
      assert.equal(daBarra.empresa, '0123');
      assert.equal(daBarra.linhaDigitavel?.length, 48);

      const daLinha = lerBoleto(daBarra.linhaDigitavelFormatada!);
      assert.equal(daLinha.valido, true, daLinha.erros.join('; '));
      assert.equal(daLinha.codigoBarras, barras);
    });
  }

  it('aponta o bloco com dígito errado', () => {
    const linha = lerBoleto(montarArrecadacao('8', 990)).linhaDigitavel!;
    const errada = linha.slice(0, 30) + ((Number(linha[30]) + 1) % 10) + linha.slice(31);
    const r = lerBoleto(errada);
    assert.equal(r.valido, false);
    assert.match(r.erros.join(' '), /3º bloco/);
  });
});

describe('entradas inválidas', () => {
  it('explica o tamanho esperado', () => {
    const r = lerBoleto('123');
    assert.equal(r.valido, false);
    assert.match(r.erros[0]!, /44 dígitos/);
  });
});

describe('codigoBarrasSvg', () => {
  it('desenha 114 barras no padrão Intercalado 2 de 5', async () => {
    const { codigoBarrasSvg } = await import('../src/index.ts');
    const { codigoBarras } = montarBoleto({ banco: '104', valor: 50, campoLivre: '9'.repeat(25) });
    const svg = codigoBarrasSvg(codigoBarras);
    assert.equal(svg.match(/<rect x=/g)?.length, 4 / 2 + 22 * 5 + 2);
    assert.throws(() => codigoBarrasSvg('123'), /44 dígitos/);
  });
});
