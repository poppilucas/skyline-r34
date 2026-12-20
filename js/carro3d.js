// Carro 3D. carregarR34(): o modelo "Nissan Skyline R34 GT-R" de Lexyc16 (CC BY 4.0), preparado por ferramentas/prepara_r34.mjs.
// criarCarroProvisorio(): reserva feita com formas simples, nas proporcoes
// do carro (4,60 x 1,78 x 1,36 m, entre-eixos 2,665 m): silhueta, farois, as 4 lanternas redondas, asa e rodas.
// Sistema local: frente = +X, cima = +Y, largura = Z. A raiz gira 90 graus para a frente ficar em -Z na cena.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const ENTRE=1.3325, RAIO=0.325, BITOLA=0.765;

function materiais(){
  return {
    pintura:new THREE.MeshPhysicalMaterial({color:0x040405,metalness:0.0,roughness:0.45,specularIntensity:0.08,clearcoat:0.9,clearcoatRoughness:0.08,envMapIntensity:1}), // preto solido: a base quase nao brilha; o verniz reflete macio (sem espelhar demais)
    vidro:new THREE.MeshPhysicalMaterial({color:0x06070a,metalness:0.2,roughness:0.03,clearcoat:1,envMapIntensity:1.4}),
    preto:new THREE.MeshStandardMaterial({color:0x050505,roughness:0.85}),
    plastico:new THREE.MeshStandardMaterial({color:0x121314,roughness:0.5,metalness:0.1}),
    pneu:new THREE.MeshStandardMaterial({color:0x0c0c0d,roughness:0.93}),
    aro:new THREE.MeshStandardMaterial({color:0x26282b,metalness:0.85,roughness:0.28}),
    disco:new THREE.MeshStandardMaterial({color:0x3a3c3f,metalness:0.9,roughness:0.45}),
    lente:new THREE.MeshPhysicalMaterial({color:0x0e1013,metalness:0.3,roughness:0.06,clearcoat:1}),
    farol:new THREE.MeshStandardMaterial({color:0x000000,emissive:0xe9f1ff,emissiveIntensity:0}),
    lanterna:new THREE.MeshStandardMaterial({color:0x1a0202,emissive:0xff1608,emissiveIntensity:0}),
    escape:new THREE.MeshStandardMaterial({color:0x4a4038,metalness:0.9,roughness:0.35})
  };
}

// halo das lanternas: o mesmo anel vermelho da entrada (lanternas.js), num plano virado para tras com brilho somado.
// Em unidades de raio da lanterna: anel em 0,86, lente acesa por dentro, brilho fraco em volta.
function criarHalos(corpo,lista){
  const mat=new THREE.ShaderMaterial({
    uniforms:{uAnel:{value:0},uMiolo:{value:0}},
    vertexShader:'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`uniform float uAnel,uMiolo; varying vec2 vP;
      float faixa(float d,float c,float w){ float x=(d-c)/w; return exp(-x*x); }
      void main(){
        float d=length(vP);
        vec3 anel=vec3(1.0,0.42,0.34)*faixa(d,0.86,0.024)*1.1+vec3(1.0,0.05,0.025)*faixa(d,0.86,0.06)*1.3
                 +vec3(1.0,0.03,0.015)*(faixa(d,0.86,0.15)*0.35+faixa(d,0.86,0.34)*0.08);
        vec3 lente=vec3(1.0,0.06,0.03)*smoothstep(0.97,0.86,d)*(0.25+0.35*(1.0-d));
        vec3 halo=vec3(1.0,0.05,0.02)*exp(-max(d-0.6,0.0)*1.5)*0.07;
        vec3 c=uAnel*anel+uMiolo*lente+(uAnel*0.5+uMiolo*0.5)*halo;
        gl_FragColor=vec4(c*smoothstep(3.0,2.3,d),1.0);
      }`,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
  });
  const geo=new THREE.PlaneGeometry(6,6);
  for(const l of lista){ const h=new THREE.Mesh(geo,mat); h.scale.setScalar(l.r); h.rotation.y=-Math.PI/2; h.position.copy(l.pos); h.renderOrder=2; corpo.add(h); }
  return mat;
}
// as 4 lanternas da malha (separadas pelos 3 maiores vaos em z): centro logo atras da ponta da lente (curva) e raio
function medirLanternas(g){
  const p=g.attributes.position, pts=[]; for(let i=0;i<p.count;i++) pts.push(new THREE.Vector3().fromBufferAttribute(p,i));
  pts.sort((a,b)=>a.z-b.z);
  const vaos=[]; for(let i=1;i<pts.length;i++) vaos.push([pts[i].z-pts[i-1].z,i]);
  const cortes=vaos.sort((a,b)=>b[0]-a[0]).slice(0,3).map(v=>v[1]).sort((a,b)=>a-b);
  const out=[]; let ini=0;
  for(const k of [...cortes,pts.length]){ const b=new THREE.Box3().setFromPoints(pts.slice(ini,k)); ini=k;
    out.push({pos:new THREE.Vector3(b.min.x-0.004,(b.min.y+b.max.y)/2,(b.min.z+b.max.z)/2),r:((b.max.y-b.min.y)+(b.max.z-b.min.z))/4}); }
  return out;
}

function caixa(m,sx,sy,sz,x,y,z,pai){ const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m); o.position.set(x,y,z); pai.add(o); return o; }

function lataria(M){
  const s=new THREE.Shape();
  s.moveTo(-2.24,0.30); s.lineTo(-1.80,0.29); s.lineTo(-1.79,0.32);
  s.absarc(-ENTRE,0.32,0.46,Math.PI,0,true);
  s.lineTo(-0.87,0.27); s.lineTo(0.87,0.27); s.lineTo(0.87,0.32);
  s.absarc(ENTRE,0.32,0.46,Math.PI,0,true);
  s.lineTo(1.80,0.29); s.lineTo(2.25,0.29); s.lineTo(2.32,0.40); s.lineTo(2.31,0.60); s.lineTo(2.22,0.71);
  s.quadraticCurveTo(1.80,0.84,1.10,0.89); s.lineTo(-1.40,0.93);
  s.quadraticCurveTo(-1.85,0.95,-2.20,0.92); s.lineTo(-2.30,0.85); s.lineTo(-2.33,0.62); s.lineTo(-2.30,0.40); s.lineTo(-2.24,0.30);
  const g=new THREE.ExtrudeGeometry(s,{depth:1.56,bevelEnabled:true,bevelThickness:0.11,bevelSize:0.07,bevelSegments:6,curveSegments:28});
  g.translate(0,0,-0.78); g.computeVertexNormals();
  const c=new THREE.Shape();
  c.moveTo(-1.44,0.92); c.lineTo(-0.80,1.29); c.quadraticCurveTo(-0.28,1.36,0.22,1.32); c.lineTo(1.10,0.90); c.lineTo(-1.44,0.92);
  const gc=new THREE.ExtrudeGeometry(c,{depth:1.22,bevelEnabled:true,bevelThickness:0.09,bevelSize:0.045,bevelSegments:5,curveSegments:20});
  gc.translate(0,0,-0.61); gc.computeVertexNormals();
  const grupo=new THREE.Group();
  grupo.add(new THREE.Mesh(g,M.pintura));
  grupo.add(new THREE.Mesh(gc,M.vidro));
  // teto e colunas na cor do carro (o vidro fica so nas janelas)
  const teto=caixa(M.pintura,0.98,0.03,1.18,-0.30,1.345,0,grupo); teto.scale.set(1,1,1);
  for(const z of [-0.62,0.62]){ const col=caixa(M.pintura,0.16,0.42,0.04,-1.18,1.10,z*0.97,grupo); col.rotation.z=-0.62; }
  return grupo;
}

function roda(M,lado){
  const g=new THREE.Group(), gira=new THREE.Group(); g.add(gira);
  const pneu=new THREE.Mesh(new THREE.CylinderGeometry(RAIO,RAIO,0.245,44,1),M.pneu); pneu.rotation.x=Math.PI/2; gira.add(pneu);
  const fora=lado*0.105;
  const aro=new THREE.Mesh(new THREE.CylinderGeometry(0.235,0.235,0.03,40),M.aro); aro.rotation.x=Math.PI/2; aro.position.z=fora; gira.add(aro);
  const miolo=new THREE.Mesh(new THREE.CylinderGeometry(0.205,0.205,0.035,40),M.preto); miolo.rotation.x=Math.PI/2; miolo.position.z=fora+lado*0.004; gira.add(miolo);
  for(let i=0;i<6;i++){ const r=caixa(M.aro,0.042,0.2,0.03,0,0,fora+lado*0.012,gira); r.geometry.translate(0,0.1,0); r.rotation.z=i*Math.PI/3; }
  const cubo=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,0.04,20),M.aro); cubo.rotation.x=Math.PI/2; cubo.position.z=fora+lado*0.02; gira.add(cubo);
  const disco=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.17,0.03,32),M.disco); disco.rotation.x=Math.PI/2; disco.position.z=lado*0.06; g.add(disco);
  const pinca=caixa(M.plastico,0.12,0.09,0.05,0.12,0.1,lado*0.08,g); pinca.rotation.z=0.5;
  return {g,gira};
}

export function criarCarroProvisorio(){
  const M=materiais(), raiz=new THREE.Group(), corpo=new THREE.Group(); raiz.add(corpo);
  corpo.add(lataria(M));
  // por baixo e caixas de roda escuras
  caixa(M.preto,4.1,0.08,1.5,0,0.24,0,corpo);
  for(const x of [-ENTRE,ENTRE]) caixa(M.preto,0.86,0.46,1.12,x,0.52,0,corpo);
  // frente: grade, entrada de ar, defletor, farois (2 projetores por lado), milha
  caixa(M.preto,0.04,0.1,0.6,2.335,0.60,0,corpo);
  caixa(M.preto,0.05,0.17,1.25,2.36,0.43,0,corpo);
  caixa(M.plastico,0.28,0.025,1.74,2.27,0.215,0,corpo);
  caixa(M.preto,0.42,0.012,0.46,1.55,0.875,0,corpo).rotation.z=0.06; // saida de ar do capo (Z-tune)
  const farois=[], lanternas=[];
  for(const z of [-0.58,0.58]){
    const caixaF=caixa(M.lente,0.07,0.14,0.44,2.285,0.70,z,corpo); caixaF.rotation.y=-Math.sign(z)*0.22;
    for(const dz of [-0.1,0.1]){
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.048,0.048,0.02,24),M.farol); p.rotation.z=Math.PI/2; p.position.set(2.322,0.70,z+dz-Math.sign(z)*Math.abs(dz)*0.05); corpo.add(p);
    }
    farois.push({pos:new THREE.Vector3(2.34,0.70,z),dir:new THREE.Vector3(1,-0.045,Math.sign(z)*0.03).normalize()});
    const milha=caixa(M.farol,0.02,0.045,0.13,2.37,0.38,z*1.18,corpo); milha.userData.milha=true;
  }
  // traseira: as 4 lanternas redondas, difusor, escape, asa
  for(const z of [-0.64,-0.40,0.40,0.64]){
    const anel=new THREE.Mesh(new THREE.TorusGeometry(0.075,0.017,10,28),M.plastico); anel.rotation.y=Math.PI/2; anel.position.set(-2.355,0.78,z); corpo.add(anel);
    const luz=new THREE.Mesh(new THREE.CircleGeometry(0.07,28),M.lanterna); luz.rotation.y=-Math.PI/2; luz.position.set(-2.358,0.78,z); corpo.add(luz); lanternas.push(luz);
  }
  caixa(M.plastico,0.3,0.05,1.3,-2.24,0.235,0,corpo);
  const esc=new THREE.Mesh(new THREE.CylinderGeometry(0.058,0.058,0.16,24),M.escape); esc.rotation.z=Math.PI/2; esc.position.set(-2.36,0.30,0.52); corpo.add(esc);
  for(const z of [-0.55,0.55]) caixa(M.plastico,0.1,0.27,0.03,-2.06,1.07,z,corpo);
  caixa(M.pintura,0.32,0.035,1.64,-2.09,1.215,0,corpo).rotation.z=0.06;
  for(const z of [-0.82,0.82]) caixa(M.plastico,0.36,0.14,0.02,-2.09,1.19,z,corpo);
  for(const z of [-0.86,0.86]) caixa(M.pintura,0.12,0.08,0.15,1.0,1.0,z,corpo); // retrovisores
  // rodas
  const rodas=[];
  for(const x of [-ENTRE,ENTRE]) for(const lado of [-1,1]){ const r=roda(M,lado); r.g.position.set(x,RAIO,lado*BITOLA); raiz.add(r.g); rodas.push({...r,x,lado}); }
  M.halo=criarHalos(corpo,[-0.64,-0.40,0.40,0.64].map(z=>({pos:new THREE.Vector3(-2.362,0.78,z),r:0.075})));
  raiz.rotation.y=Math.PI/2; // frente (+X local) para -Z na cena
  return {raiz,corpo,rodas,farois,M,raio:RAIO,
    escapes:[new THREE.Vector3(-2.44,0.30,0.52)],
    contatoTraseiro:[new THREE.Vector3(-ENTRE,0.05,-BITOLA),new THREE.Vector3(-ENTRE,0.05,BITOLA)],
    contatoDianteiro:[new THREE.Vector3(ENTRE,0.05,-BITOLA),new THREE.Vector3(ENTRE,0.05,BITOLA)],
    traseira:new THREE.Vector3(-2.4,0.75,0),
    luzes(f,l,anel,miolo){ M.farol.emissiveIntensity=f; M.lanterna.emissiveIntensity=l; M.halo.uniforms.uAnel.value=anel; M.halo.uniforms.uMiolo.value=miolo; }
  };
}

// ---------- modelo de verdade ----------
// Pecas do arquivo (pelo nome do material): Material001 lataria, Material006 vidros, Material lentes dos farois,
// Material005 aros cromados dos farois, Material009 lanternas, Material010 pneus, Material012 rodas, Material004 cromados/escape.
function paraFloat(m){ // tira a quantizacao (Int16 normalizado) e assa a transformacao do no nos vertices
  const g=m.geometry;
  for(const nome of Object.keys(g.attributes)){ const a=g.attributes[nome]; if(a.array instanceof Float32Array&&!a.normalized&&!a.isInterleavedBufferAttribute) continue;
    const n=a.count, k=a.itemSize, f=new Float32Array(n*k);
    for(let i=0;i<n;i++) for(let c=0;c<k;c++) f[i*k+c]=a.getComponent?a.getComponent(i,c):[a.getX(i),a.getY(i),a.getZ(i),a.getW(i)][c];
    g.setAttribute(nome,new THREE.BufferAttribute(f,k)); }
  m.updateMatrix(); g.applyMatrix4(m.matrix); m.position.set(0,0,0); m.quaternion.identity(); m.scale.set(1,1,1); m.updateMatrix();
  return g;
}
function caixaDe(g,filtro){ const p=g.attributes.position, b=new THREE.Box3(), v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i); if(!filtro||filtro(v)) b.expandByPoint(v); } return b; }
function separarRodas(m){ // os 4 pneus (ou as 4 rodas) vem numa malha so: separa os triangulos por quadrante
  const g=paraFloat(m), p=g.attributes.position, idx=g.index.array, grupos={};
  for(let t=0;t<idx.length;t+=3){ const a=idx[t],b=idx[t+1],c=idx[t+2];
    const x=p.getX(a)+p.getX(b)+p.getX(c), z=p.getZ(a)+p.getZ(b)+p.getZ(c), k=(x>0?'F':'T')+(z>0?'+':'-');
    (grupos[k]||(grupos[k]=[])).push(a,b,c); }
  const out={};
  for(const k in grupos){ const ng=new THREE.BufferGeometry(); for(const n in g.attributes) ng.setAttribute(n,g.attributes[n]);
    ng.setIndex(grupos[k]); const cx=new THREE.Box3(); const v=new THREE.Vector3(); for(const i of grupos[k]){ v.fromBufferAttribute(p,i); cx.expandByPoint(v); }
    out[k]={geo:ng,caixa:cx}; }
  return out;
}
// sombra de ambiente gravada nos vertices (atributo _ao, de ferramentas/ao_r34.mjs): escurece a luz indireta e os reflexos
// nas frestas, caixas de roda e embaixo do carro, como o aoMap do three (mas sem precisar de uma segunda UV)
function usarAO(material,forca){
  if(material.userData.ao) return; material.userData.ao=true;
  const antes=material.onBeforeCompile;
  material.onBeforeCompile=(sh,r)=>{ if(antes) antes(sh,r);
    sh.vertexShader='attribute float _ao;\nvarying float vAoV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n  vAoV=_ao;');
    sh.fragmentShader='varying float vAoV;\n'+sh.fragmentShader.replace('#include <aomap_fragment>',`
      float ambientOcclusion=mix(1.0,vAoV*vAoV*(3.0-2.0*vAoV),${forca.toFixed(2)});
      reflectedLight.indirectDiffuse*=ambientOcclusion;
      #if defined( USE_CLEARCOAT )
        clearcoatSpecularIndirect*=ambientOcclusion;
      #endif
      #if defined( USE_ENVMAP ) && defined( STANDARD )
        float dotNVao=saturate(dot(geometryNormal,geometryViewDir));
        reflectedLight.indirectSpecular*=computeSpecularOcclusion(dotNVao,ambientOcclusion,material.roughness);
      #endif`); };
  chaveDoPrograma(material,'ao'+forca);
}
// O carro e oco: vistas pela frente, atraves da janela, as lanternas acesas apareciam dentro da cabine. A lente tem
// as duas faces (sem elas o rebaixo de dentro fica com buraco), entao o brilho dela depende de onde a camera esta:
// de tras e de lado acende normal; da frente (de onde so daria para ver a lanterna por dentro do carro) fica apagada e escura.
// No mundo a traseira do carro aponta para +z (raiz girada 90 graus).
function lanternaSoPorFora(m){
  const antes=m.onBeforeCompile;
  m.onBeforeCompile=(sh,rd)=>{ if(antes) antes(sh,rd);
    sh.vertexShader='varying vec3 vPLant;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n  vPLant=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader='varying vec3 vPLant;\n'+sh.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n  float vistaLant=smoothstep(-0.3,-0.1,normalize(cameraPosition-vPLant).z);\n  totalEmissiveRadiance*=vistaLant;')
      .replace('#include <dithering_fragment>','#include <dithering_fragment>\n  gl_FragColor.rgb*=mix(0.15,1.0,vistaLant);'); };   // vista por dentro: escura como a cabine
  chaveDoPrograma(m,'lantFora');
}
// A luz vermelha do freio na neve (luzCauda em main.js) nao tem sombra: no carro ela acendia, por dentro da lataria,
// as bordas que olham para tras (friso da janela, porta, macaneta, caixas de roda). No carro ela so vale na ponta de tras.
export const uniTraseira={value:2.4};   // z (no mundo) da ponta de tras do carro; main.js atualiza a cada quadro
export function luzCaudaSoAtras(material){
  if(material.userData.luzCauda||!material.isMeshStandardMaterial) return; material.userData.luzCauda=true;
  const antes=material.onBeforeCompile;
  material.onBeforeCompile=(sh,rd)=>{ if(antes) antes(sh,rd);
    sh.uniforms.uZTraseira=uniTraseira;
    sh.vertexShader='varying float vZMundo;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n  vZMundo=(modelMatrix*vec4(transformed,1.0)).z;');
    sh.fragmentShader='varying float vZMundo;\nuniform float uZTraseira;\n'+sh.fragmentShader.replace('#include <lights_fragment_begin>',
      THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
        'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color*=smoothstep(uZTraseira-1.0,uZTraseira-0.55,vZMundo);')); };
  chaveDoPrograma(material,'lc');
}
function chaveDoPrograma(material,chave){
  (material.userData.chaves||(material.userData.chaves=[])).push(chave);
  material.customProgramCacheKey=()=>material.userData.chaves.join('|');
  material.needsUpdate=true;
}
// A luz da cena vem da nevoa (fonte grande e difusa), mas as luzes do three sao pontuais: no verniz e no vidro, que sao lisos,
// elas viravam pontinhos estourados que o bloom aumentava e que piscavam ao girar a camera. So para essas luzes diretas
// a superficie conta como no minimo 'rug' de aspereza: o brilho delas fica largo e suave. Os reflexos do ambiente nao mudam.
export function luzLarga(material,rug){
  if(material.userData.luzLarga||!material.isMeshStandardMaterial) return; material.userData.luzLarga=true;
  const antes=material.onBeforeCompile, r=rug.toFixed(3);
  material.onBeforeCompile=(sh,rd)=>{ if(antes) antes(sh,rd);
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_begin>',`
      float rugLL=material.roughness; material.roughness=max(rugLL,${r});
      #ifdef USE_CLEARCOAT
        float rugCcLL=material.clearcoatRoughness; material.clearcoatRoughness=max(rugCcLL,${r});
      #endif
      #include <lights_fragment_begin>
      material.roughness=rugLL;
      #ifdef USE_CLEARCOAT
        material.clearcoatRoughness=rugCcLL;
      #endif`); };
  chaveDoPrograma(material,'ll'+r);
}
// A pintura grava alfa 0 na imagem da cena (o resto e opaco, alfa 1). Nevoa, neve e farois desenhados por cima
// sobem o alfa de novo, entao a marca enfraquece onde algo cobre o carro. O tratamento final le essa marca
// para deixar a cor da pintura passar no site preto e branco (js/pintura.js).
export function marcarPintura(material){
  if(material.userData.marcaPintura) return; material.userData.marcaPintura=true;
  const antes=material.onBeforeCompile;
  material.onBeforeCompile=(sh,rd)=>{ if(antes) antes(sh,rd);
    sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\n  gl_FragColor.a=0.0;'); };
  chaveDoPrograma(material,'mp');
}
// sombra de contato: olha o carro de baixo para cima e marca o quao perto do chao cada parte esta (pneus = escuro total,
// assoalho = escuro, laterais altas = nada); depois borra em duas larguras (contato + sombra aberta da luz da nevoa).
// O resultado do R34 vem pronto em modelo/sombra.png (calcular na hora trava a placa de video ate ler a imagem de volta);
// gerarSombra so roda com ?gerarSombra (para refazer o arquivo) ou no carro provisorio.
const SOMBRA={LX:5.6, LZ:2.7, NX:256, NZ:128, ALT:0.75};
export function gerarSombra(renderer,carro){
  const {LX,LZ,NX,NZ,ALT}=SOMBRA;
  const rt=new THREE.WebGLRenderTarget(NZ,NX), cam=new THREE.OrthographicCamera(-LZ/2,LZ/2,LX/2,-LX/2,0,ALT+0.1);
  cam.position.set(0,-0.05,0); cam.up.set(1,0,0); cam.lookAt(0,1,0);
  const cena=new THREE.Scene(), raiz=carro.raiz, pai=raiz.parent, rot=raiz.rotation.y, pos=raiz.position.clone();
  raiz.rotation.y=0; raiz.position.set(0,0,0); cena.add(raiz); raiz.updateMatrixWorld(true);
  cena.overrideMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,
    vertexShader:'varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:`varying float vY; void main(){ gl_FragColor=vec4(vec3(1.0-smoothstep(0.0,${ALT.toFixed(2)},vY)),1.0); }`});
  const corAntes=renderer.getClearColor(new THREE.Color()), aAntes=renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000,1); renderer.clear(); renderer.render(cena,cam);
  const px=new Uint8Array(NZ*NX*4); renderer.readRenderTargetPixels(rt,0,0,NZ,NX,px);
  renderer.setRenderTarget(null); renderer.setClearColor(corAntes,aAntes); rt.dispose(); cena.overrideMaterial.dispose();
  raiz.rotation.y=rot; raiz.position.copy(pos); if(pai) pai.add(raiz);
  // reorganiza para a textura do plano: coluna = x (comprimento), linha = z (largura)
  const base=new Float32Array(NX*NZ); for(let r=0;r<NZ;r++) for(let c=0;c<NX;c++) base[r*NX+c]=px[(c*NZ+r)*4]/255;
  const borra=(src,raio,passes)=>{ let a=Float32Array.from(src), b=new Float32Array(a.length);
    for(let k=0;k<passes;k++){
      for(let r=0;r<NZ;r++){ let s=0; for(let c=-raio;c<=raio;c++) s+=a[r*NX+Math.min(NX-1,Math.max(0,c))];
        for(let c=0;c<NX;c++){ b[r*NX+c]=s/(2*raio+1); s+=a[r*NX+Math.min(NX-1,c+raio+1)]-a[r*NX+Math.max(0,c-raio)]; } }
      for(let c=0;c<NX;c++){ let s=0; for(let r=-raio;r<=raio;r++) s+=b[Math.min(NZ-1,Math.max(0,r))*NX+c];
        for(let r=0;r<NZ;r++){ a[r*NX+c]=s/(2*raio+1); s+=b[Math.min(NZ-1,r+raio+1)*NX+c]-b[Math.max(0,r-raio)*NX+c]; } } }
    return a; };
  const perto=borra(base,2,3), aberta=borra(base,9,3), d=new Uint8ClampedArray(NX*NZ*4);
  for(let i=0;i<NX*NZ;i++){ const r=Math.floor(i/NX), c=i%NX, borda=Math.min(1,Math.min(r,NZ-1-r)/10)*Math.min(1,Math.min(c,NX-1-c)/10);
    const a=1-(1-Math.pow(perto[i],1.3)*0.95)*(1-aberta[i]*0.6), v=Math.round(255*Math.min(1,a)*borda); d[i*4]=d[i*4+1]=d[i*4+2]=v; d[i*4+3]=255; }
  const tex=new THREE.DataTexture(d,NX,NZ); tex.needsUpdate=true;
  return tex;
}
// a sombra como imagem PNG (para salvar em modelo/sombra.png)
export function sombraPNG(tex){ const {NX,NZ}=SOMBRA, c=document.createElement('canvas'); c.width=NX; c.height=NZ;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(tex.image.data),NX,NZ),0,0); return c.toDataURL('image/png'); }
export function sombraDeContato(carro,tex){
  const {LX,LZ}=SOMBRA; tex.flipY=false; tex.magFilter=THREE.LinearFilter; tex.minFilter=THREE.LinearFilter; tex.generateMipmaps=false; tex.needsUpdate=true;
  const g=new THREE.PlaneGeometry(LX,LZ); g.rotateX(-Math.PI/2);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x000000,alphaMap:tex,transparent:true,depthWrite:false,opacity:0.92}));
  m.position.y=0.008; m.renderOrder=1; carro.raiz.add(m); return m;
}
export async function carregarR34(url,progresso){
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url,e=>{ if(progresso&&e.total) progresso(e.loaded/e.total); });
  const P={}; gltf.scene.traverse(o=>{ if(o.isMesh) P[o.name]=o; });
  const M=materiais(), raiz=new THREE.Group(), corpo=new THREE.Group(); raiz.add(corpo);
  // materiais: pintura preta com verniz (trocavel), vidro escuro, lentes claras, lanternas que acendem
  P.Material001.material=M.pintura;
  M.vidro=new THREE.MeshPhysicalMaterial({color:0x05060a,metalness:0,roughness:0.04,clearcoat:1,transparent:true,opacity:0.9,envMapIntensity:1.4});
  P.Material006.material=M.vidro;
  M.lenteF=new THREE.MeshPhysicalMaterial({color:0xffffff,metalness:0,roughness:0.03,transparent:true,opacity:0.2,envMapIntensity:1.6,emissive:0xdde7ff,emissiveIntensity:0,depthWrite:false});
  P.Material.material=M.lenteF;
  const lant=P.Material009.material; lant.emissive.setRGB(1,0.09,0.05); lant.emissiveIntensity=0; M.lanternaTex=lant; // tinge de vermelho ate a parte branca (luz de re), que nao acende aqui
  for(const n of ['Material010','Material012']) P[n].material.envMapIntensity=1;
  // sombra de ambiente: em tudo que tem o atributo (o cromado dentro dos farois fica de fora: la dentro e claro de verdade)
  for(const [n,m] of Object.entries(P)) if(m.geometry.attributes._ao&&n!=='Material005'&&!Array.isArray(m.material)) usarAO(m.material,1);
  // tudo menos as rodas vai no corpo (que balanca com a aceleracao)
  const rodasMalha=[P.Material010,P.Material012];
  for(const m of Object.values(P)) if(!rodasMalha.includes(m)){ corpo.add(m); }
  // rodas: cada uma num pivo no centro, para girar
  const pn=separarRodas(P.Material010), ar=separarRodas(P.Material012), rodas=[];
  let raio=0.325;
  for(const k of ['T-','T+','F-','F+']){ const cx=pn[k].caixa, c=cx.getCenter(new THREE.Vector3()); raio=(cx.max.y-cx.min.y)/2;
    const g=new THREE.Group(), gira=new THREE.Group(); g.position.copy(c); g.add(gira); raiz.add(g);
    for(const [parte,mat] of [[pn[k],P.Material010.material],[ar[k],P.Material012.material]]){ const m=new THREE.Mesh(parte.geo,mat); m.position.copy(c).negate(); m.frustumCulled=false; gira.add(m); }
    rodas.push({g,gira,x:c.x,lado:Math.sign(c.z),centro:c}); }
  // farois: os aros cromados (Material005) da frente mostram onde ficam os 2 projetores de cada lado
  const ga=paraFloat(P.Material005), pa=ga.attributes.position, farois=[], v=new THREE.Vector3();
  for(const lado of [-1,1]){ const pts=[]; for(let i=0;i<pa.count;i++){ v.fromBufferAttribute(pa,i); if(v.x>1.6&&Math.sign(v.z)===lado&&v.y<0.9) pts.push(v.clone()); }
    pts.sort((a,b)=>a.z-b.z); let corte=1, maior=-1; for(let i=1;i<pts.length;i++){ const d=pts[i].z-pts[i-1].z; if(d>maior){ maior=d; corte=i; } }
    const centro=new THREE.Vector3();
    for(const grupo of [pts.slice(0,corte),pts.slice(corte)]){ const b=new THREE.Box3().setFromPoints(grupo), c=b.getCenter(new THREE.Vector3()), r=Math.min(b.max.y-b.min.y,b.max.z-b.min.z)*0.42;
      const d=new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.02,r),28),M.farol); d.rotation.y=Math.PI/2; d.position.set(b.max.x-0.012,c.y,c.z); corpo.add(d); centro.add(c); }
    centro.multiplyScalar(0.5); centro.x+=0.04;
    farois.push({pos:centro,dir:new THREE.Vector3(1,-0.045,lado*0.03).normalize()}); }
  // escape (ponta cromada atras e embaixo) e lanternas
  const ge=paraFloat(P.Material004), be=caixaDe(ge,p=>p.x<-1.9&&p.y<0.5);
  const escape=be.isEmpty()?new THREE.Vector3(-2.44,0.3,0.5):new THREE.Vector3(be.min.x-0.05,(be.min.y+be.max.y)/2,(be.min.z+be.max.z)/2);
  const gl=paraFloat(P.Material009), bl=caixaDe(gl), lanternas=medirLanternas(gl);
  M.halo=criarHalos(corpo,lanternas); lanternaSoPorFora(P.Material009.material);
  raiz.rotation.y=Math.PI/2;
  const tras=rodas.filter(r=>r.x<0), frente=rodas.filter(r=>r.x>0);
  return {raiz,corpo,rodas,farois,M,raio,
    escapes:[escape],
    contatoTraseiro:tras.map(r=>new THREE.Vector3(r.centro.x,0.05,r.centro.z)),
    contatoDianteiro:frente.map(r=>new THREE.Vector3(r.centro.x,0.05,r.centro.z)),
    traseira:new THREE.Vector3(bl.min.x-0.02,(bl.min.y+bl.max.y)/2,0),
    lanternas,
    luzes(f,l,anel,miolo){ M.farol.emissiveIntensity=f; M.lenteF.emissiveIntensity=f*0.025; M.lanternaTex.emissiveIntensity=l*1.1; M.halo.uniforms.uAnel.value=anel; M.halo.uniforms.uMiolo.value=miolo; },
    credito:'Modelo 3D: “Nissan Skyline R34 GT-R”, por Lexyc16 (CC BY 4.0)'
  };
}
