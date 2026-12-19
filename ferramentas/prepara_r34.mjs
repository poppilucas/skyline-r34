// Prepara o R34 (Lexyc16, CC BY 4.0) para o site: metros, frente = +X, cima = +Y, largura = Z, origem no chao entre os eixos,
// nomes das pecas pelo material, malha comprimida (meshopt) e texturas em WebP.
// O arquivo do Sketchfab vem com Z para cima e a frente em -Y (a raiz tem uma matriz que so gira); aqui os vertices sao
// convertidos direto e todas as transformacoes dos nos viram identidade.
// Uso: node prepara_r34.mjs entrada.glb saida.glb [--cru]   (--cru: sem comprimir, para abrir no Blender; ver ztune_r34.py)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [,, ENT, SAI, OPC] = process.argv, CRU = OPC === '--cru';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ENT);
const raiz = doc.getRoot(), cena = raiz.listScenes()[0];
const nosMalha = raiz.listNodes().filter(n => n.getMesh());
for (const n of raiz.listNodes()) { n.setTranslation([0,0,0]); n.setRotation([0,0,0,1]); n.setScale([1,1,1]); n.setMatrix && 0; }

// medidas pelos pneus (Material.010), em coordenadas originais (Z para cima, frente em -Y)
const pneus = nosMalha.find(n => n.getMesh().listPrimitives()[0].getMaterial()?.getName() === 'Material.010');
const pa = pneus.getMesh().listPrimitives()[0].getAttribute('POSITION');
const mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9], e=[0,0,0];
for (let i=0;i<pa.getCount();i++){ pa.getElement(i,e); for(let k=0;k<3;k++){ mn[k]=Math.min(mn[k],e[k]); mx[k]=Math.max(mx[k],e[k]); } }
const raioU=(mx[2]-mn[2])/2, g=mn[2], cx=(mn[0]+mx[0])/2, cy=(mn[1]+mx[1])/2, eixoU=(mx[1]-mn[1])-2*raioU, S=2.665/eixoU;
console.log('raio (unid.)',raioU.toFixed(4),'entre-eixos (unid.)',eixoU.toFixed(4),'escala',S.toFixed(4));

// (x,y,z) original -> (-(y-cy), z-g, -(x-cx)) * S ; normais/tangentes so giram
const feito=new Set();
const conv=(a,fn)=>{ if(!a||feito.has(a)) return; feito.add(a); const t=new Array(a.getElementSize()).fill(0); for(let i=0;i<a.getCount();i++){ a.getElement(i,t); a.setElement(i,fn(t)); } };
for (const n of nosMalha) {
  const m=n.getMesh(), mat=m.listPrimitives()[0].getMaterial(); n.setName(mat?mat.getName():'sem_material'); m.setName(n.getName());
  for (const p of m.listPrimitives()) {
    conv(p.getAttribute('POSITION'), ([x,y,z])=>[-(y-cy)*S,(z-g)*S,-(x-cx)*S]);
    conv(p.getAttribute('NORMAL'),   ([x,y,z])=>[-y,z,-x]);
    conv(p.getAttribute('TANGENT'),  ([x,y,z,w])=>[-y,z,-x,w]);
  }
}
// tira os nos vazios do meio: as pecas ficam direto na cena
for (const n of nosMalha) { for (const pai of n.listParents()) if (pai.propertyType==='Node') pai.removeChild(n); cena.addChild(n); }
for (const n of raiz.listNodes()) if (!n.getMesh()) n.dispose();

await doc.transform(dedup(), weld(), prune(), ...(CRU ? [] : [
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024,1024], quality: 88 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' })]));
const b=getBounds(cena); console.log('caixa final (m) min',b.min.map(x=>x.toFixed(3)).join(' '),'max',b.max.map(x=>x.toFixed(3)).join(' '));
console.log('raio da roda (m)',(raioU*S).toFixed(3),'| pecas:',cena.listChildren().map(n=>n.getName()).join(', '));
await io.write(SAI, doc);
