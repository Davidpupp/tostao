import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crc16, gerarPix, identificarChavePix, lerPix } from '../src/index.ts';

// Exemplo oficial do Manual de Padrões para Iniciação do Pix (Banco Central).
const EXEMPLO_BCB =
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

describe('crc16', () => {
  it('bate com o vetor de teste do CRC-16/CCITT-FALSE', () => {
    assert.equal(crc16('123456789'), '29B1');
  });
});

describe('gerarPix', () => {
  it('reproduz byte a byte o exemplo do Banco Central', () => {
    const codigo = gerarPix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' });
    assert.equal(codigo, EXEMPLO_BCB);
  });

  it('inclui valor, txid e descrição e continua legível', () => {
    const codigo = gerarPix({
      chave: 'Loja@Exemplo.com',
      nome: 'Café São João',
      cidade: 'São Paulo',
      valor: 19.9,
      txid: 'PEDIDO123',
      descricao: 'Pedido #123',
    });
    const lido = lerPix(codigo);
    assert.equal(lido.valido, true, lido.erros.join('; '));
    assert.equal(lido.chave, 'loja@exemplo.com');
    assert.equal(lido.tipoChave, 'email');
    assert.equal(lido.nome, 'Cafe Sao Joao');
    assert.equal(lido.cidade, 'Sao Paulo');
    assert.equal(lido.valor, 19.9);
    assert.equal(lido.txid, 'PEDIDO123');
    assert.equal(lido.descricao, 'Pedido #123');
    assert.match(codigo, /540519\.90/);
  });

  it('corta nome em 25 e cidade em 15 caracteres', () => {
    const lido = lerPix(
      gerarPix({ chave: '+5515991234567', nome: 'Nome Muito Comprido Para Caber No Campo', cidade: 'Cidade Com Nome Grande' }),
    );
    assert.equal(lido.nome!.length <= 25, true);
    assert.equal(lido.cidade!.length <= 15, true);
  });

  it('marca QR de uso único', () => {
    const lido = lerPix(gerarPix({ chave: '52998224725', nome: 'Ana', cidade: 'Recife', unico: true }));
    assert.equal(lido.unico, true);
  });

  it('rejeita entradas inválidas com mensagens claras', () => {
    assert.throws(() => gerarPix({ chave: 'nao-e-chave', nome: 'X', cidade: 'Y' }), /chave PIX/);
    assert.throws(() => gerarPix({ chave: '52998224725', nome: 'X', cidade: 'Y', valor: 0 }), /maior que zero/);
    assert.throws(() => gerarPix({ chave: '52998224725', nome: 'X', cidade: 'Y', txid: 'com espaço' }), /txid/);
    assert.throws(() => gerarPix({ chave: '52998224725', nome: '', cidade: 'Y' }), /nome/);
  });
});

describe('identificarChavePix', () => {
  it('detecta e normaliza cada tipo de chave', () => {
    assert.deepEqual(identificarChavePix('529.982.247-25'), { tipo: 'cpf', chave: '52998224725' });
    assert.deepEqual(identificarChavePix('11.222.333/0001-81'), { tipo: 'cnpj', chave: '11222333000181' });
    assert.deepEqual(identificarChavePix('12.abc.345/01de-35'), { tipo: 'cnpj', chave: '12ABC34501DE35' });
    assert.deepEqual(identificarChavePix('(15) 99123-4567'), { tipo: 'telefone', chave: '+5515991234567' });
    assert.deepEqual(identificarChavePix('+55 11 91234-5678'), { tipo: 'telefone', chave: '+5511912345678' });
    assert.deepEqual(identificarChavePix('Fulano@Email.COM'), { tipo: 'email', chave: 'fulano@email.com' });
    assert.equal(identificarChavePix('123E4567-E12B-12D1-A456-426655440000').tipo, 'aleatoria');
  });

  it('aceita forçar o tipo quando a detecção é ambígua', () => {
    assert.deepEqual(identificarChavePix('52998224725', 'telefone'), { tipo: 'telefone', chave: '+5552998224725' });
  });
});

describe('lerPix', () => {
  it('lê o exemplo do Banco Central', () => {
    const r = lerPix(EXEMPLO_BCB);
    assert.equal(r.valido, true);
    assert.equal(r.nome, 'Fulano de Tal');
    assert.equal(r.tipoChave, 'aleatoria');
    assert.equal(r.valor, undefined);
    assert.equal(r.txid, '***');
  });

  it('detecta adulteração pelo CRC', () => {
    const adulterado = EXEMPLO_BCB.replace('Fulano', 'Golpe!');
    const r = lerPix(adulterado);
    assert.equal(r.valido, false);
    assert.match(r.erros.join(' '), /CRC não confere/);
  });

  it('lê QR dinâmico (com URL em vez de chave)', () => {
    const conta = '0014br.gov.bcb.pix2533pix.exemplo.com/qr/v2/cobv/abc123';
    let p = `000201010212${'26' + String(conta.length).padStart(2, '0') + conta}52040000530398654041.005802BR5905Teste6009Sao Paulo62070503***6304`;
    p += crc16(p);
    const r = lerPix(p);
    assert.equal(r.valido, true, r.erros.join('; '));
    assert.equal(r.dinamico, true);
    assert.equal(r.url, 'pix.exemplo.com/qr/v2/cobv/abc123');
    assert.equal(r.valor, 1);
  });

  it('não lança erro com lixo', () => {
    assert.equal(lerPix('isso não é pix').valido, false);
    assert.equal(lerPix('').valido, false);
  });
});
