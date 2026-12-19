// Comprime um R34 que ja esta em metros (por exemplo o que sai do Blender, ver ztune_r34.py): junta repetidos,
// texturas em WebP (no maximo 1024) e malha em meshopt. Depois rode ao_r34.mjs e texturas_r34.mjs, como no modelo original.
// Uso: node comprime_r34.mjs entrada.glb saida.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [,, ENT, SAI] = process.argv;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ENT);
await doc.transform(dedup(), weld(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024,1024], quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const cena = doc.getRoot().listScenes()[0], b = getBounds(cena);
console.log('caixa (m) min', b.min.map(x=>x.toFixed(3)).join(' '), 'max', b.max.map(x=>x.toFixed(3)).join(' '));
console.log('pecas:', cena.listChildren().map(n=>n.getName()).join(', '));
await io.write(SAI, doc);
