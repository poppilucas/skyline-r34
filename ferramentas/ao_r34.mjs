// Sombra de ambiente (AO) gravada nos vertices do R34: quanto de cada ponto o proprio carro e o chao escondem do ceu.
// Escurece caixas de roda, frestas, parte de baixo e o encontro com o chao, sem custo nenhum no site.
// Vai como atributo "_AO" (0..1, 1 = livre) em cada malha. As rodas (pneus e aros) giram, entao so contam com elas mesmas.
// Vidros e lentes nao bloqueiam (sao transparentes).
// Uso: node ao_r34.mjs entrada.glb saida.glb   (precisa de @gltf-transform/* e meshoptimizer, como o prepara_r34.mjs)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [,, ENT, SAI] = process.argv;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ENT);
const RODAS = new Set(['Material010','Material012']), TRANSP = new Set(['Material006','Material']);
const RAIOS = 160, ALCANCE = 0.55, ALCANCE_RODA = 0.25;

// ---------- leitura: triangulos em coordenadas do mundo ----------
const mul = (m, x, y, z, w) => [m[0]*x+m[4]*y+m[8]*z+m[12]*w, m[1]*x+m[5]*y+m[9]*z+m[13]*w, m[2]*x+m[6]*y+m[10]*z+m[14]*w];
const pecas = [];
for (const n of doc.getRoot().listNodes()) { const mesh = n.getMesh(); if (!mesh) continue;
  const M = n.getWorldMatrix(), nome = n.getName().replace(/\./g,''); // 'Material.010' -> 'Material010' (como no site)
  for (const prim of mesh.listPrimitives()) {
    const pa = prim.getAttribute('POSITION'), na = prim.getAttribute('NORMAL'), ia = prim.getIndices();
    const cnt = pa.getCount(), P = new Float32Array(cnt*3), N = new Float32Array(cnt*3), e = [0,0,0];
    for (let i=0;i<cnt;i++){ pa.getElement(i,e); const p = mul(M,e[0],e[1],e[2],1); P.set(p,i*3);
      na.getElement(i,e); const q = mul(M,e[0],e[1],e[2],0), l = Math.hypot(...q)||1; N.set([q[0]/l,q[1]/l,q[2]/l],i*3); }
    pecas.push({ nome, prim, P, N, I: ia ? ia.getArray() : null, cnt });
  }
}
console.log('pecas:', pecas.map(p=>p.nome+'('+p.cnt+')').join(' '));

// ---------- BVH simples (divide pela mediana do eixo mais comprido) ----------
function bvh(tris) { // tris: Float32Array com 9 numeros por triangulo
  const n = tris.length/9, cen = new Float32Array(n*3), ord = new Uint32Array(n); for (let i=0;i<n;i++){ ord[i]=i; for(let k=0;k<3;k++) cen[i*3+k]=(tris[i*9+k]+tris[i*9+3+k]+tris[i*9+6+k])/3; }
  const nos = []; // [minx,miny,minz,maxx,maxy,maxz, esquerda, direita, ini, fim]
  function caixa(a,b){ const c=[1e9,1e9,1e9,-1e9,-1e9,-1e9]; for(let j=a;j<b;j++){ const t=ord[j]*9; for(let v=0;v<9;v+=3) for(let k=0;k<3;k++){ const x=tris[t+v+k]; if(x<c[k])c[k]=x; if(x>c[3+k])c[3+k]=x; } } return c; }
  function fazer(a,b){ const c=caixa(a,b), id=nos.length; nos.push(null);
    if (b-a<=6){ nos[id]=[...c,-1,-1,a,b]; return id; }
    const ext=[c[3]-c[0],c[4]-c[1],c[5]-c[2]], ax=ext[0]>ext[1]?(ext[0]>ext[2]?0:2):(ext[1]>ext[2]?1:2);
    const sub=Array.from(ord.subarray(a,b)).sort((p,q)=>cen[p*3+ax]-cen[q*3+ax]); ord.set(sub,a); const m=(a+b)>>1;
    const e=fazer(a,m), d=fazer(m,b); nos[id]=[...c,e,d,a,b]; return id; }
  fazer(0,n);
  function caixaRaio(no,o,inv,tmax){ let t0=0,t1=tmax; for(let k=0;k<3;k++){ let ta=(no[k]-o[k])*inv[k], tb=(no[3+k]-o[k])*inv[k]; if(ta>tb){const s=ta;ta=tb;tb=s;} if(ta>t0)t0=ta; if(tb<t1)t1=tb; if(t0>t1) return false; } return true; }
  function tri(t,o,d,tmax){ const ax=tris[t],ay=tris[t+1],az=tris[t+2], e1x=tris[t+3]-ax,e1y=tris[t+4]-ay,e1z=tris[t+5]-az, e2x=tris[t+6]-ax,e2y=tris[t+7]-ay,e2z=tris[t+8]-az;
    const px=d[1]*e2z-d[2]*e2y, py=d[2]*e2x-d[0]*e2z, pz=d[0]*e2y-d[1]*e2x, det=e1x*px+e1y*py+e1z*pz; if(Math.abs(det)<1e-12) return -1;
    const id=1/det, sx=o[0]-ax, sy=o[1]-ay, sz=o[2]-az, u=(sx*px+sy*py+sz*pz)*id; if(u<0||u>1) return -1;
    const qx=sy*e1z-sz*e1y, qy=sz*e1x-sx*e1z, qz=sx*e1y-sy*e1x, v=(d[0]*qx+d[1]*qy+d[2]*qz)*id; if(v<0||u+v>1) return -1;
    const tt=(e2x*qx+e2y*qy+e2z*qz)*id; return tt>1e-4&&tt<tmax?tt:-1; }
  return function acerta(o,d,tmax){ // distancia do primeiro acerto (ou -1)
    const inv=[1/d[0],1/d[1],1/d[2]], pilha=[0]; let melhor=-1, lim=tmax;
    while(pilha.length){ const no=nos[pilha.pop()]; if(!caixaRaio(no,o,inv,lim)) continue;
      if(no[6]<0){ for(let j=no[8];j<no[9];j++){ const h=tri(ord[j]*9,o,d,lim); if(h>0){ melhor=h; lim=h; } } }
      else { pilha.push(no[6],no[7]); } }
    return melhor; };
}
function juntar(lista){ let n=0; for(const p of lista) n+=(p.I?p.I.length:p.cnt)/3; const T=new Float32Array(n*9); let o=0;
  for(const p of lista){ const idx=p.I||Array.from({length:p.cnt},(_,i)=>i); for(let t=0;t<idx.length;t+=3){ for(let v=0;v<3;v++){ const i=idx[t+v]*3; T[o++]=p.P[i]; T[o++]=p.P[i+1]; T[o++]=p.P[i+2]; } } } return T; }
const acertaCorpo = bvh(juntar(pecas.filter(p=>!TRANSP.has(p.nome))));
const acertaRoda = bvh(juntar(pecas.filter(p=>RODAS.has(p.nome))));

// direcoes no hemisferio (espiral de Fibonacci, distribuicao em cosseno)
const DIR=[]; for(let i=0;i<RAIOS;i++){ const u=(i+0.5)/RAIOS, r=Math.sqrt(u), f=i*2.399963; DIR.push([r*Math.cos(f), r*Math.sin(f), Math.sqrt(1-u)]); }

let total=0; const t0=Date.now();
for (const p of pecas) {
  const roda = RODAS.has(p.nome), acerta = roda ? acertaRoda : acertaCorpo, alc = roda ? ALCANCE_RODA : ALCANCE;
  const ao = new Uint8Array(p.cnt);
  for (let i=0;i<p.cnt;i++){
    const o=[p.P[i*3],p.P[i*3+1],p.P[i*3+2]], n=[p.N[i*3],p.N[i*3+1],p.N[i*3+2]];
    // base ortonormal em volta da normal (girada por vertice para nao formar desenho)
    const a=Math.abs(n[0])>0.9?[0,1,0]:[1,0,0]; let t=[n[1]*a[2]-n[2]*a[1], n[2]*a[0]-n[0]*a[2], n[0]*a[1]-n[1]*a[0]]; const lt=Math.hypot(...t); t=t.map(x=>x/lt);
    let b=[n[1]*t[2]-n[2]*t[1], n[2]*t[0]-n[0]*t[2], n[0]*t[1]-n[1]*t[0]]; const rot=(i*0.618034%1)*6.2832, c=Math.cos(rot), s=Math.sin(rot);
    const T=[t[0]*c+b[0]*s,t[1]*c+b[1]*s,t[2]*c+b[2]*s], B=[b[0]*c-t[0]*s,b[1]*c-t[1]*s,b[2]*c-t[2]*s];
    const oo=[o[0]+n[0]*0.002,o[1]+n[1]*0.002,o[2]+n[2]*0.002]; let oc=0;
    for (const [x,y,z] of DIR){ const d=[T[0]*x+B[0]*y+n[0]*z, T[1]*x+B[1]*y+n[1]*z, T[2]*x+B[2]*y+n[2]*z];
      let h=acerta(oo,d,alc);
      if(!roda && d[1]<0){ const tc=-oo[1]/d[1]; if(tc>0&&tc<alc&&(h<0||tc<h)) h=tc; } // o chao (y = 0)
      if(h>0) oc+=1-0.6*(h/alc); }  // perto bloqueia mais que longe
    ao[i]=Math.round(255*Math.max(0,Math.min(1,1-oc/RAIOS)));
    total++; }
  const acc = doc.createAccessor().setType('SCALAR').setArray(ao).setNormalized(true).setBuffer(doc.getRoot().listBuffers()[0]);
  p.prim.setAttribute('_AO', acc);
  const media = ao.reduce((s,v)=>s+v,0)/ao.length/255; console.log(p.nome.padEnd(12), 'vertices', p.cnt, 'AO medio', media.toFixed(2));
}
console.log('vertices', total, 'em', ((Date.now()-t0)/1000).toFixed(1),'s');
await io.write(SAI, doc);
