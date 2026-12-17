// Carro 3D. Enquanto o modelo de verdade (modelo/r34.glb) nao chega, monta um R34 provisorio com as proporcoes
// do carro (4,60 x 1,78 x 1,36 m, entre-eixos 2,665 m): silhueta, farois, as 4 lanternas redondas, asa e rodas.
// Sistema local: frente = +X, cima = +Y, largura = Z. A raiz gira 90 graus para a frente ficar em -Z na cena.
import * as THREE from 'three';

const ENTRE=1.3325, RAIO=0.325, BITOLA=0.765;

function materiais(){
  return {
    pintura:new THREE.MeshPhysicalMaterial({color:0x060708,metalness:0.0,roughness:0.42,clearcoat:1,clearcoatRoughness:0.025,envMapIntensity:1.2}), // preto solido com verniz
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
  raiz.rotation.y=Math.PI/2; // frente (+X local) para -Z na cena
  return {raiz,corpo,rodas,farois,M,raio:RAIO,
    escapes:[new THREE.Vector3(-2.44,0.30,0.52)],
    contatoTraseiro:[new THREE.Vector3(-ENTRE,0.05,-BITOLA),new THREE.Vector3(-ENTRE,0.05,BITOLA)],
    contatoDianteiro:[new THREE.Vector3(ENTRE,0.05,-BITOLA),new THREE.Vector3(ENTRE,0.05,BITOLA)],
    traseira:new THREE.Vector3(-2.4,0.75,0),
    luzes(f,l,milha){ M.farol.emissiveIntensity=f; M.lanterna.emissiveIntensity=l; }
  };
}
