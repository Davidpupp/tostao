/**
 * Gera amostras de QR Code (todos os níveis, de 1 a 2.900 bytes, com acentos e
 * emojis) em JSON, para o script verificar-qr.py decodificar com o ZXing.
 */
import { gerarPix } from '../src/pix.ts';
import { gerarQrCode, type NivelCorrecao } from '../src/qrcode.ts';

const textos: string[] = [
  'A',
  'tostão',
  'Ação, coração e pão de queijo 🧀',
  'https://github.com/Davidpupp/tostao',
  gerarPix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' }),
  gerarPix({ chave: 'loja@exemplo.com', nome: 'Loja Exemplo', cidade: 'Sorocaba', valor: 1234.56, txid: 'ABC123', descricao: 'Pedido 42' }),
];
for (const n of [13, 14, 15, 31, 32, 33, 77, 106, 154, 230, 271, 321, 367, 425, 511, 586, 666, 779, 857, 997, 1171, 1367, 1528, 1732, 1952, 2188, 2431, 2700, 2900]) {
  let s = '';
  for (let i = 0; s.length < n; i++) s += String.fromCharCode(33 + ((i * 7919) % 94));
  textos.push(s.slice(0, n));
}

const amostras = [];
for (const texto of textos) {
  for (const nivel of ['L', 'M', 'Q', 'H'] as NivelCorrecao[]) {
    let qr;
    try {
      qr = gerarQrCode(texto, nivel);
    } catch {
      continue; // não cabe neste nível
    }
    amostras.push({
      texto,
      nivel,
      versao: qr.versao,
      linhas: qr.modulos.map((l) => l.map((c) => (c ? '1' : '0')).join('')),
    });
  }
}
process.stdout.write(JSON.stringify(amostras));
