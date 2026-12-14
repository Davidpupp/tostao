import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calcularDVsCNPJ,
  cnpjEhAlfanumerico,
  formatarCNPJ,
  formatarCPF,
  gerarCNPJ,
  gerarCPF,
  validarCNPJ,
  validarCPF,
  validarDocumento,
} from '../src/index.ts';

describe('CPF', () => {
  it('valida com e sem máscara', () => {
    assert.equal(validarCPF('529.982.247-25'), true);
    assert.equal(validarCPF('52998224725'), true);
    assert.equal(validarCPF('529.982.247-24'), false);
  });

  it('rejeita repetidos, tamanho errado e letras', () => {
    assert.equal(validarCPF('111.111.111-11'), false);
    assert.equal(validarCPF('5299822472'), false);
    assert.equal(validarCPF('529.982.247-2A'), false);
  });

  it('gera CPFs válidos', () => {
    for (let i = 0; i < 200; i++) assert.equal(validarCPF(gerarCPF()), true);
    assert.match(gerarCPF({ formatado: true }), /^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
    assert.equal(formatarCPF('52998224725'), '529.982.247-25');
  });
});

describe('CNPJ', () => {
  it('valida CNPJ numérico tradicional', () => {
    assert.equal(validarCNPJ('11.222.333/0001-81'), true);
    assert.equal(validarCNPJ('11222333000181'), true);
    assert.equal(validarCNPJ('11.222.333/0001-82'), false);
    assert.equal(validarCNPJ('00.000.000/0000-00'), false);
  });

  it('valida o novo CNPJ alfanumérico (exemplo da Receita Federal)', () => {
    assert.equal(calcularDVsCNPJ('12ABC34501DE'), '35');
    assert.equal(validarCNPJ('12.ABC.345/01DE-35'), true);
    assert.equal(validarCNPJ('12.abc.345/01de-35'), true);
    assert.equal(validarCNPJ('12.ABC.345/01DE-36'), false);
    assert.equal(cnpjEhAlfanumerico('12.ABC.345/01DE-35'), true);
    assert.equal(cnpjEhAlfanumerico('11.222.333/0001-81'), false);
  });

  it('rejeita letras nos dígitos verificadores', () => {
    assert.equal(validarCNPJ('12ABC34501DE3A'), false);
  });

  it('gera CNPJs válidos nos dois formatos', () => {
    for (let i = 0; i < 200; i++) {
      assert.equal(validarCNPJ(gerarCNPJ()), true);
      const alfa = gerarCNPJ({ alfanumerico: true });
      assert.equal(validarCNPJ(alfa), true);
      assert.equal(cnpjEhAlfanumerico(alfa), true);
    }
    assert.equal(formatarCNPJ('12abc34501de35'), '12.ABC.345/01DE-35');
  });
});

describe('validarDocumento', () => {
  it('descobre o tipo sozinho', () => {
    assert.deepEqual(validarDocumento('52998224725'), { tipo: 'cpf', valido: true, formatado: '529.982.247-25' });
    assert.deepEqual(validarDocumento('12ABC34501DE35'), {
      tipo: 'cnpj',
      valido: true,
      formatado: '12.ABC.345/01DE-35',
      alfanumerico: true,
    });
    assert.equal(validarDocumento('123').tipo, 'desconhecido');
  });
});
