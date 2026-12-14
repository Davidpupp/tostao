// Monta o site estático do playground em _site/ (site/ + módulos compilados em lib/).
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const saida = new URL('../_site/', import.meta.url);
rmSync(saida, { recursive: true, force: true });
cpSync(new URL('../site/', import.meta.url), saida, { recursive: true });
mkdirSync(new URL('lib/', saida), { recursive: true });

const dist = new URL('../dist/', import.meta.url);
for (const arquivo of readdirSync(dist)) {
  if (arquivo.endsWith('.js') && arquivo !== 'cli.js') cpSync(new URL(arquivo, dist), new URL(`lib/${arquivo}`, saida));
}
console.log('site gerado em _site/');
