// Diminui as texturas grandes do R34 que aparecem pequenas na tela (pneus e a malha Material.011): 1024 -> 512.
// A das lanternas (Material.009) fica em 1024, porque na entrada a camera para bem atras delas. Menos download e menos memoria.
// Uso: node texturas_r34.mjs entrada.glb saida.glb   (precisa de @gltf-transform/*, meshoptimizer e sharp, como o prepara_r34.mjs)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [,, ENT, SAI] = process.argv, LADO = 512, MANTER = new Set(['Material.009']);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ENT);
for (const t of doc.getRoot().listTextures()) {
  const mats = t.listParents().filter(p => p.propertyType === 'Material').map(m => m.getName());
  const [w, h] = t.getSize();
  if (mats.some(n => MANTER.has(n)) || Math.max(w, h) <= LADO) { console.log('mantem', mats.join(','), w + 'x' + h); continue; }
  const k = LADO / Math.max(w, h), antes = t.getImage().byteLength;
  const img = await sharp(Buffer.from(t.getImage())).resize(Math.round(w * k), Math.round(h * k)).webp({ quality: 88 }).toBuffer();
  t.setImage(new Uint8Array(img)).setMimeType('image/webp');
  console.log('reduz', mats.join(','), w + 'x' + h, '->', Math.round(w * k) + 'x' + Math.round(h * k), antes, '->', img.byteLength);
}
await io.write(SAI, doc);
