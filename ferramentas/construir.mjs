// Junta e comprime o codigo do site (js/main.js e tudo que ele importa, inclusive o three.js) num arquivo so: dist/main.js.
// Um download em vez de ~25 em cascata e bem menos bytes (so a parte do three.js que o site usa, sem espacos e comentarios).
// Rode depois de mudar qualquer arquivo em js/ (o index.html carrega dist/main.js):
//   node construir.mjs [pasta do site]     (precisa do pacote esbuild; a pasta padrao e a de cima desta)
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const three = { name: 'three', setup(b) {   // o mesmo mapa do importmap: 'three' e 'three/addons/...' ficam em vendor/three
  b.onResolve({ filter: /^three(\/addons\/.*)?$/ }, a => ({ path: a.path === 'three' ? path.join(raiz, 'vendor/three/three.module.js') : path.join(raiz, 'vendor/three', a.path.slice(6)) }));
} };
await esbuild.build({ entryPoints: [path.join(raiz, 'js/main.js')], bundle: true, format: 'esm', target: 'es2022', minify: true,
  outfile: path.join(raiz, 'dist/main.js'), legalComments: 'eof', plugins: [three], logLevel: 'info' });
