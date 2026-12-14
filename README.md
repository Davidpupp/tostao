<div align="center">

# tostão

**O kit que todo sistema brasileiro acaba reescrevendo — feito uma vez, direito, e testado.**

PIX copia e cola · boleto · CPF · CNPJ alfanumérico · feriados e dias úteis · QR Code

[![CI](https://github.com/Davidpupp/tostao/actions/workflows/ci.yml/badge.svg)](https://github.com/Davidpupp/tostao/actions/workflows/ci.yml)
![zero dependências](https://img.shields.io/badge/depend%C3%AAncias-0-2ea44f)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6)
![licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

[**Abrir o playground →**](https://davidpupp.github.io/tostao/)

<a href="https://davidpupp.github.io/tostao/"><img src="docs/playground.webp" alt="Playground do tostão: um cupom fiscal saindo da impressora com um QR Code PIX" width="860"></a>

</div>

---

## Por que existe

Todo ERP, e-commerce, PDV ou bot de cobrança no Brasil precisa das mesmas coisas: gerar um PIX, ler um boleto, validar um CNPJ, saber se amanhã é dia útil. Normalmente isso vira um `utils.js` copiado de projeto em projeto, com bugs sutis que só aparecem em produção.

O **tostão** junta tudo isso em uma biblioteca pequena, sem nenhuma dependência, tipada e com testes que conferem contra fontes oficiais e leitores independentes.

### Detalhes que muita implementação erra

| Problema | O que o tostão faz |
| --- | --- |
| O **fator de vencimento** dos boletos chegou a 9999 em 21/02/2025 e voltou para 1000 no dia seguinte. Código antigo passou a mostrar vencimentos em 2000. | Resolve o fator para o ciclo mais próximo da data de referência. Boletos antigos e novos mostram a data certa. |
| Desde **julho de 2026** a Receita emite **CNPJ com letras** (`12.ABC.345/01DE-35`). Validadores que só aceitam dígitos rejeitam empresas novas. | Valida, formata e gera CNPJ numérico e alfanumérico com o mesmo algoritmo oficial. |
| PIX com acento no nome quebra o leitor do banco; o **CRC16** é calculado sobre bytes, não caracteres. | Normaliza nome e cidade, respeita os limites de tamanho e reproduz **byte a byte** o exemplo do manual do Banco Central. |
| **QR Code com acentos** sem o marcador ECI faz o leitor assumir ISO-8859-1 e corromper o texto. | Gerador próprio que declara UTF-8 quando precisa, validado contra o ZXing nas 40 versões. |
| Linha digitável com um dígito errado vira só "boleto inválido". | Aponta **qual campo** tem o dígito errado e devolve a linha corrigida. |

## Instalação

```bash
npm i github:Davidpupp/tostao
```

Funciona em Node 22.18+ e em qualquer navegador moderno (ESM puro, sem APIs do Node na biblioteca).

## Uso

### PIX

```ts
import { gerarPix, lerPix, qrCodeSvg } from 'tostao';

const codigo = gerarPix({
  chave: 'loja@exemplo.com',   // CPF, CNPJ, e-mail, telefone ou chave aleatória
  nome: 'Padaria Pão Quente',  // acentos removidos, cortado em 25 caracteres
  cidade: 'Sorocaba',
  valor: 12.5,                 // opcional
  txid: 'PEDIDO42',            // opcional
});
// 00020126380014br.gov.bcb.pix0116loja@exemplo.com5204000053039865405...6304XXXX

const svg = qrCodeSvg(codigo);           // QR pronto para <img> ou impressão

const lido = lerPix(codigoColadoPeloCliente);
lido.valido;      // false se o CRC não bater (código adulterado ou mal copiado)
lido.valor;       // 12.5
lido.tipoChave;   // 'email'
lido.erros;       // mensagens em português, prontas para mostrar ao usuário
```

### Boleto

```ts
import { lerBoleto, montarBoleto, codigoBarrasSvg } from 'tostao';

const b = lerBoleto('34191.23454 67890.123457 67890.123457 7 16660000123456');
b.valido;          // true/false
b.banco;           // { codigo: '341', nome: 'Itaú Unibanco' }
b.valor;           // 1234.56
b.vencimento;      // '2026-12-20'
b.erros;           // com um dígito trocado: ['Dígito do 2º campo inválido: informado 3, esperado 7.']

// Contas de consumo e tributos (48 dígitos, começam com 8) também:
lerBoleto('83690000001-6 57900123444-5 44444444444-2 44444444444-2').segmento;
// { codigo: '3', descricao: 'Energia elétrica e gás' }

// Emitindo: monte o campo livre conforme o layout do seu banco
const { codigoBarras, linhaDigitavel } = montarBoleto({
  banco: '341', valor: 89.9, vencimento: '2026-12-28', campoLivre: '1234567890123456789012345',
});
codigoBarrasSvg(codigoBarras); // barras Intercalado 2 de 5, legíveis por leitor de boleto
```

### CPF e CNPJ

```ts
import { validarDocumento, validarCNPJ, gerarCNPJ } from 'tostao';

validarDocumento('12.ABC.345/01DE-35');
// { tipo: 'cnpj', valido: true, formatado: '12.ABC.345/01DE-35', alfanumerico: true }

validarCNPJ('11.222.333/0001-81');            // true
gerarCNPJ({ alfanumerico: true, formatado: true }); // para seeds e testes
```

### Feriados e dias úteis

```ts
import { somarDiasUteis, diasUteisEntre, proximoDiaUtil, feriadosNacionais } from 'tostao';

somarDiasUteis('2026-12-24', 1);                 // '2026-12-28' (pula Natal e fim de semana)
proximoDiaUtil('2026-12-25');                    // '2026-12-28' (vencimento em feriado)
diasUteisEntre('2026-12-01', '2026-12-31');      // 21
somarDiasUteis('2026-02-13', 1, { facultativos: true, extras: ['2026-07-09'] });
feriadosNacionais(2027);                         // Páscoa calculada, nada de tabela fixa
```

## Linha de comando

```bash
npx github:Davidpupp/tostao pix --chave voce@email.com --nome "Sua Loja" --cidade Sorocaba --valor 25
```

Desenha o QR Code direto no terminal (com cores fixas, então funciona em tema escuro) e imprime o copia e cola.

```text
tostao ler-pix "<código>"          confere CRC e mostra recebedor, valor, chave
tostao boleto "<linha digitável>"  banco, valor, vencimento e qual dígito está errado
tostao doc 12.ABC.345/01DE-35      valida CPF/CNPJ
tostao gerar cnpj-alfa             gera documento válido para testes
tostao feriados 2027 --facultativos
tostao uteis 2026-12-20 +5         soma dias úteis
tostao qr "qualquer texto"         QR Code no terminal
```

## API

| Módulo | Funções |
| --- | --- |
| PIX | `gerarPix`, `lerPix`, `identificarChavePix`, `tlv`, `lerTLV`, `crc16` |
| Boleto | `lerBoleto`, `montarBoleto`, `codigoBarrasSvg`, `formatarLinhaDigitavel`, `fatorDeVencimento`, `dataDoFator`, `mod10`, `mod11Bancario`, `mod11Arrecadacao`, `nomeDoBanco` |
| Documentos | `validarDocumento`, `validarCPF`, `formatarCPF`, `gerarCPF`, `validarCNPJ`, `formatarCNPJ`, `gerarCNPJ`, `calcularDVsCNPJ`, `cnpjEhAlfanumerico` |
| Datas | `feriadosNacionais`, `feriadoDoDia`, `pascoa`, `ehDiaUtil`, `proximoDiaUtil`, `somarDiasUteis`, `diasUteisEntre` |
| QR Code | `gerarQrCode`, `qrCodeSvg`, `qrCodeTerminal` |

Datas entram como `'AAAA-MM-DD'` ou `Date` e saem como `'AAAA-MM-DD'`, para não haver surpresa de fuso horário. Funções de leitura (`lerPix`, `lerBoleto`) nunca lançam exceção: devolvem `valido`, `erros` e `avisos`.

## Como é testado

- **50 testes unitários** com `node:test`, incluindo o exemplo oficial do manual do PIX reproduzido byte a byte, o vetor padrão do CRC-16/CCITT-FALSE, o exemplo de CNPJ alfanumérico da Receita e a virada do fator de vencimento.
- **123 QR Codes decodificados pelo ZXing** (um leitor independente, em C++): as 40 versões, os 4 níveis de correção, textos com acento e emoji. Roda no CI a cada push.
- O código de barras dos boletos também foi conferido no ZXing como ITF.

```bash
npm test                                              # testes unitários
node scripts/amostras-qr.ts | python scripts/verificar-qr.py   # QR Codes contra o ZXing
npm run site                                          # gera o playground em _site/
```

## Limites conhecidos

- O PIX gerado é **estático**. QR dinâmico (cobrança com URL) é lido, mas a criação depende da API do seu PSP.
- Vencimento de boletos de arrecadação não é padronizado pela FEBRABAN, então não é extraído.
- Feriados estaduais e municipais entram pelo parâmetro `extras`.

## Licença

MIT © Davi Pupp
