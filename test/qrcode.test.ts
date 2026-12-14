import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gerarQrCode, qrCodeSvg, qrCodeTerminal, type NivelCorrecao } from '../src/index.ts';

function lerFormato(m: boolean[][]): { copia1: number; copia2: number } {
  const n = m.length;
  const b = (x: number, y: number) => (m[y]![x] ? 1 : 0);
  let copia1 = 0;
  let copia2 = 0;
  const bits1: number[] = [];
  for (let i = 0; i <= 5; i++) bits1[i] = b(8, i);
  bits1[6] = b(8, 7);
  bits1[7] = b(8, 8);
  bits1[8] = b(7, 8);
  for (let i = 9; i < 15; i++) bits1[i] = b(14 - i, 8);
  const bits2: number[] = [];
  for (let i = 0; i < 8; i++) bits2[i] = b(n - 1 - i, 8);
  for (let i = 8; i < 15; i++) bits2[i] = b(8, n - 15 + i);
  for (let i = 0; i < 15; i++) {
    copia1 |= bits1[i]! << i;
    copia2 |= bits2[i]! << i;
  }
  return { copia1, copia2 };
}

describe('gerarQrCode', () => {
  it('escolhe a menor versão que comporta o texto', () => {
    assert.equal(gerarQrCode('A', 'M').versao, 1);
    assert.equal(gerarQrCode('x'.repeat(14), 'M').versao, 1);
    assert.equal(gerarQrCode('x'.repeat(15), 'M').versao, 2);
    assert.equal(gerarQrCode('x'.repeat(17), 'L').versao, 1);
    assert.equal(gerarQrCode('x'.repeat(2953), 'L').versao, 40);
    assert.throws(() => gerarQrCode('x'.repeat(2954), 'L'), /longo demais/);
  });

  it('tem o tamanho certo e localizadores nos três cantos', () => {
    const qr = gerarQrCode('tostão', 'Q');
    assert.equal(qr.tamanho, qr.versao * 4 + 17);
    const n = qr.tamanho;
    for (const [x0, y0] of [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ] as const) {
      for (let i = 0; i < 7; i++) {
        assert.equal(qr.modulos[y0]![x0 + i], true, 'borda superior do localizador');
        assert.equal(qr.modulos[y0 + 6]![x0 + i], true, 'borda inferior do localizador');
      }
      assert.equal(qr.modulos[y0 + 3]![x0 + 3], true, 'centro do localizador');
      assert.equal(qr.modulos[y0 + 1]![x0 + 1], false, 'anel claro do localizador');
    }
  });

  it('grava o mesmo formato nas duas cópias, com nível e máscara corretos', () => {
    const niveis: Record<NivelCorrecao, number> = { L: 1, M: 0, Q: 3, H: 2 };
    for (const nivel of ['L', 'M', 'Q', 'H'] as const) {
      const qr = gerarQrCode('https://github.com/Davidpupp/tostao', nivel);
      const { copia1, copia2 } = lerFormato(qr.modulos);
      assert.equal(copia1, copia2);
      const dados = (copia1 ^ 0x5412) >>> 10;
      assert.equal(dados >>> 3, niveis[nivel]);
      assert.equal(dados & 7, qr.mascara);
    }
  });

  it('desenha o padrão de temporização', () => {
    const qr = gerarQrCode('x'.repeat(100));
    for (let i = 8; i < qr.tamanho - 8; i++) {
      assert.equal(qr.modulos[6]![i], i % 2 === 0);
      assert.equal(qr.modulos[i]![6], i % 2 === 0);
    }
  });
});

describe('renderização', () => {
  it('gera SVG com zona de silêncio', () => {
    const svg = qrCodeSvg('oi', { margem: 4, pixels: 200 });
    assert.match(svg, /^<svg[^>]+viewBox="0 0 29 29"/);
    assert.match(svg, /width="200"/);
  });

  it('recusa cores que quebrariam o SVG', () => {
    assert.throws(() => qrCodeSvg('oi', { corEscura: '"/><script>' }), /Cor inválida/);
  });

  it('desenha no terminal com meios-blocos', () => {
    const qr = gerarQrCode('oi');
    const linhas = qrCodeTerminal('oi', { margem: 2 }).split('\n');
    assert.equal(linhas.length, Math.ceil((qr.tamanho + 4) / 2));
  });
});
