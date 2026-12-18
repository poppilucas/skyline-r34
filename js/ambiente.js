// Ambiente "nevoa": chao de neve infinito com dunas, ceu, reflexos, feixes dos farois, neve caindo,
// nevoa em camadas, poeira/neve das rodas e o tratamento de imagem (preto e branco, granulado, vinheta).
// O carro fica parado na origem; quem anda e o mundo (uTravel = metros percorridos).
import * as THREE from 'three';

export const COR_NEVOA=new THREE.Color(0x2b2d30);
const GLSL_RUIDO=`
float hash3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ruido3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ruido2(vec2 x){ vec2 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
`;
// relevo: dunas dos lados e um corredor quase plano onde o carro anda (p = x,z do mundo; precisa de uTravel)
const GLSL_ALTURA=`
float altura(vec2 p){ vec2 q=vec2(p.x,p.y-uTravel); float lado=smoothstep(3.5,16.0,abs(p.x));
  float d=ruido2(q*0.035)*2.2+ruido2(q*0.09+7.3)*0.8+ruido2(q*0.2+1.7)*0.18;
  float longe=smoothstep(10.0,90.0,length(p));
  return lado*(d*(0.55+1.6*longe)-0.5) + (1.0-lado)*ruido2(q*0.25)*0.03; }
`;
// neve soprada: fios compridos na direcao em que a neve corre (vento de lado + chao passando) e rajadas que passam
// em manchas. q = x,z que andam com o chao; precisa de uVento, uDir, uRajada, uTempo
const GLSL_SOPRO=`
float fbm3(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<3;i++){ s+=a*ruido2(p); p=p*2.13+vec2(5.3,1.9); a*=0.5; } return s/0.875; }
float soprado(vec2 qm,vec3 P){
  vec2 w=qm-uVento, perp=vec2(-uDir.y,uDir.x);
  float al=dot(w,uDir), tr=dot(w,perp);
  tr+=(ruido2(w*0.21)-0.5)*1.6;                                      // os fios serpenteiam
  float fios=smoothstep(0.62,0.9,fbm3(vec2(al*0.22,tr*9.0)+vec2(0.0,uTempo*0.15)));
  float veu=smoothstep(0.35,0.85,fbm3(w*vec2(0.35,0.35)+vec2(uTempo*0.05,0.0)));   // veu macio
  float raj=smoothstep(0.35,0.8,ruido2(w*0.06+3.7));                 // rajadas: manchas grandes que passam
  vec2 b=abs(P.xz)-vec2(0.95,2.35); float abrigo=mix(0.25,1.0,smoothstep(0.0,1.3,length(max(b,0.0)))); // o carro segura o vento
  return (fios*0.36+veu*0.07)*mix(0.25,1.0,raj)*uRajada*abrigo;
}
`;
// luz dos farois num ponto do espaco (para iluminar neve, nevoa e poeira)
const GLSL_FAROL=`
uniform vec3 uL0, uL1, uD0, uD1; uniform float uLuz;
float feixe(vec3 p, vec3 L, vec3 D){ vec3 v=p-L; float d=length(v); float c=dot(v/max(d,1e-3),D);
  return smoothstep(0.86,0.975,c)*7.0/(1.0+0.05*d*d)*smoothstep(0.15,1.2,d); }
float farois(vec3 p){ return uLuz*(feixe(p,uL0,uD0)+feixe(p,uL1,uD1)); }
`;

// ---------- texturas geradas ----------
function ruidoValor(n,seed){ const g=new Float32Array(n*n); let s=seed||1; for(let i=0;i<g.length;i++){ s=(s*16807)%2147483647; g[i]=s/2147483647; } return g; }
function amostra(g,n,x,y){ const xi=Math.floor(x), yi=Math.floor(y), fx=x-xi, fy=y-yi, sx=fx*fx*(3-2*fx), sy=fy*fy*(3-2*fy);
  const a=g[((yi%n+n)%n)*n+((xi%n+n)%n)], b=g[((yi%n+n)%n)*n+(((xi+1)%n+n)%n)], c=g[(((yi+1)%n+n)%n)*n+((xi%n+n)%n)], d=g[(((yi+1)%n+n)%n)*n+(((xi+1)%n+n)%n)];
  return (a+(b-a)*sx)+((c+(d-c)*sx)-(a+(b-a)*sx))*sy; }

function amostraP(g,n,x,y,px,py){ // como amostra(), mas repete a cada px por py celulas (textura sem emenda)
  const xi=Math.floor(x), yi=Math.floor(y), fx=x-xi, fy=y-yi, sx=fx*fx*(3-2*fx), sy=fy*fy*(3-2*fy);
  const X0=((xi%px)+px)%px, X1=(X0+1)%px, Y0=((yi%py)+py)%py, Y1=(Y0+1)%py;
  const a=g[Y0*n+X0], b=g[Y0*n+X1], c=g[Y1*n+X0], d=g[Y1*n+X1];
  return (a+(b-a)*sx)+((c+(d-c)*sx)-(a+(b-a)*sx))*sy; }

function texturaGraos(){ // neve de perto, num ladrilho de 1,6 m: torroes arredondados, graos finos e riscos do vento
  // rgb = normal, a = altura (para escurecer um pouco as cavidades, como oclusao)
  const N=512, alt=new Float32Array(N*N), g=ruidoValor(256,23), g2=ruidoValor(256,41), g3=ruidoValor(256,57);
  let sd=99; const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let k=0;k<520;k++){ // torroes: calombos macios de 2 a 9 cm de raio, alguns afundados (repete nas bordas)
    const cx=rnd()*N, cy=rnd()*N, r=(6+rnd()*22)*(rnd()<0.15?1.8:1), a=(rnd()<0.2?-0.6:1)*(0.4+rnd()*0.6), R=Math.ceil(r*2.6);
    for(let y=-R;y<=R;y++) for(let x=-R;x<=R;x++){ const q=(x*x+y*y)/(r*r); if(q>6.8) continue;
      const X=((Math.floor(cx)+x)%N+N)%N, Y=((Math.floor(cy)+y)%N+N)%N; alt[Y*N+X]+=a*Math.exp(-q); } }
  let mn=1e9, mx=-1e9;
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const t=x/N, w=y/N;
    const medio=amostraP(g,256,t*6,w*6,6,6)*1.2+amostraP(g,256,t*20,w*20,20,20)*0.35;
    const risco=amostraP(g2,256,t*4,w*90,4,90);                                 // riscos do vento: compridos em x
    const grao=amostraP(g3,256,t*200,w*200,200,200)*0.6+amostraP(g3,256,t*96+7,w*96,96,96)*0.4; // graos de 3 a 8 mm
    const h=alt[y*N+x]*0.5+medio*0.55+(risco-0.5)*0.06+grao*0.38; alt[y*N+x]=h; if(h<mn) mn=h; if(h>mx) mx=h; }
  const d=new Uint8Array(N*N*4);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const hx=alt[y*N+((x+1)%N)]-alt[y*N+((x-1+N)%N)], hy=alt[((y+1)%N)*N+x]-alt[((y-1+N)%N)*N+x];
    let nx=-hx*2.6, ny=-hy*2.6, nz=1; const l=Math.hypot(nx,ny,nz); nx/=l; ny/=l; nz/=l; const i=(y*N+x)*4;
    d[i]=(nx*0.5+0.5)*255; d[i+1]=(ny*0.5+0.5)*255; d[i+2]=(nz*0.5+0.5)*255; d[i+3]=(alt[y*N+x]-mn)/(mx-mn)*255; }
  const t=new THREE.DataTexture(d,N,N); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t;
}

function texturaOndulacoes(){ // mapa de normais das ondinhas de vento na neve (repete sem emenda)
  const N=512, alt=new Float32Array(N*N), g=ruidoValor(64,7), g2=ruidoValor(64,19);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const u=x/N*64, v=y/N*64, torc=amostra(g,64,u*0.25,v*0.25)*6.0;
    let h=Math.sin((y/N)*Math.PI*2*22+torc*2.2+Math.sin(x/N*Math.PI*2*3)*1.5)*0.3*(0.4+amostra(g,64,u*0.5+9,v*0.5));  // cristas suaves
    h+=amostra(g2,64,u,v)*0.55+amostra(g2,64,u*2,v*2)*0.3+amostra(g2,64,u*6,v*6)*0.08; alt[y*N+x]=h; }
  const d=new Uint8Array(N*N*4);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const hx=alt[y*N+((x+1)%N)]-alt[y*N+((x-1+N)%N)], hy=alt[((y+1)%N)*N+x]-alt[((y-1+N)%N)*N+x];
    let nx=-hx*0.9, ny=-hy*0.9, nz=1; const l=Math.hypot(nx,ny,nz); nx/=l; ny/=l; nz/=l; const i=(y*N+x)*4;
    d[i]=(nx*0.5+0.5)*255; d[i+1]=(ny*0.5+0.5)*255; d[i+2]=(nz*0.5+0.5)*255; d[i+3]=255; }
  const t=new THREE.DataTexture(d,N,N); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t;
}

function texturaNuvens(){ // atlas 2x2 de "fumacas" macias (r = brilho, a = opacidade)
  const N=256, d=new Uint8Array(N*2*N*2*4);
  for(let k=0;k<4;k++){ const g=ruidoValor(32,31+k*13), ox=(k%2)*N, oy=Math.floor(k/2)*N;
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){
      const u=x/N*2-1, v=y/N*2-1, r=Math.hypot(u,v), base=Math.max(0,1-r);
      let n=0,a=1,f=4; for(let o=0;o<4;o++){ n+=amostra(g,32,x/N*f+k*3.1,y/N*f)*a; a*=0.5; f*=2; } n/=1.875;
      const al=Math.pow(base,1.6)*Math.min(1,Math.max(0,(n-0.25)*1.8+base*0.6));
      const i=((oy+y)*N*2+(ox+x))*4; d[i]=(0.6+0.4*n)*255; d[i+1]=d[i]; d[i+2]=d[i]; d[i+3]=Math.min(255,al*255); } }
  const t=new THREE.DataTexture(d,N*2,N*2); t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.needsUpdate=true; return t;
}


// ---------- reflexos (ambiente para a pintura) ----------
export function ambienteReflexos(renderer){
  const cena=new THREE.Scene();
  const ceu=new THREE.Mesh(new THREE.SphereGeometry(50,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,
    vertexShader:'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:'varying vec3 vP; void main(){ float y=vP.y; vec3 hor=vec3(0.17,0.175,0.185), topo=vec3(0.025,0.026,0.03), chao=vec3(0.03,0.03,0.033);'+
      'vec3 c=y>0.0? mix(hor,topo,pow(y,0.45)) : mix(hor,chao,pow(-y,0.3)); c+=vec3(0.5)*exp(-pow((y-0.02)*16.0,2.0))*0.22; gl_FragColor=vec4(c,1.0); }'}));
  cena.add(ceu);
  const painel=(w,h,x,y,z,b)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(b,b,b*1.04),side:THREE.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); cena.add(m); };
  painel(30,4,0,18,22,1.6);  painel(4,26,-24,10,-4,0.9); painel(18,2.5,10,16,-20,1.1);
  const pm=new THREE.PMREMGenerator(renderer); const rt=pm.fromScene(cena,0.02); pm.dispose(); return rt.texture;
}
export function ambienteEstudio(renderer){
  // "estudio na nevoa": o que o carro reflete (so a pintura, vidros, rodas e cromados usam; a neve fica com o de cima). Fundo escuro, brilho da nevoa no horizonte e caixas de luz como numa
  // foto de carro: uma grande em cima (teto e capo), faixas compridas dos lados (a linha da cintura nas portas),
  // faixas baixas (a luz da neve nas soleiras) e um recorte atras. As bordas sao suaves mas definidas, como softbox.
  const cena=new THREE.Scene();
  const ceu=new THREE.Mesh(new THREE.SphereGeometry(50,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,
    vertexShader:'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:'varying vec3 vP; void main(){ float y=vP.y; vec3 hor=vec3(0.11), topo=vec3(0.012), chao=vec3(0.02);'+
      'vec3 c=y>0.0? mix(hor,topo,pow(y,0.35)) : mix(hor,chao,pow(-y,0.25)); c+=vec3(1.6)*exp(-pow((y-0.015)*22.0,2.0)); gl_FragColor=vec4(c,1.0); }'}));
  cena.add(ceu);
  const caixaLuz=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uB:{value:1},uS:{value:new THREE.Vector2(1,1)}},
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`uniform float uB; uniform vec2 uS; varying vec2 vUv;
      void main(){ vec2 d=min(vUv,1.0-vUv)*uS;                                     // distancia ate a borda, em metros
        float m=smoothstep(0.0,0.18,d.x)*smoothstep(0.0,0.18,d.y);                  // borda do tecido
        float centro=1.0-0.25*length((vUv-0.5)*2.0);                                // um pouco mais forte no meio
        gl_FragColor=vec4(vec3(uB*m*centro),1.0); }`});
  const caixa=(w,h,pos,alvo,b)=>{ const mat=caixaLuz.clone(); mat.uniforms.uB.value=b; mat.uniforms.uS.value.set(w,h);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat); m.position.set(...pos); m.lookAt(...alvo); cena.add(m); };
  caixa(4.5,11,[0,9,0],[0,0,0],9);                 // em cima, comprida no sentido do carro (frente/tras = eixo z)
  caixa(0.9,22,[-9,2.4,0],[0,1.2,0],14);            // faixas dos lados, na altura da cintura
  caixa(0.9,22,[9,2.4,0],[0,1.2,0],14);
  caixa(0.5,22,[-8,0.25,0],[0,0.6,0],3);           // faixas baixas: a neve clara refletida nas soleiras
  caixa(0.5,22,[8,0.25,0],[0,0.6,0],3);
  caixa(7,3.2,[0,3.2,13],[0,0.8,0],6);             // recorte atras
  caixa(5,1.6,[0,2.6,-14],[0,0.8,0],2);           // frente, fraca
  // as faixas de cima e dos lados giram um pouco em volta do eixo vertical: em vez de paralelas ao carro, cruzam a lataria
  // em diagonal suave, como numa foto de estudio
  cena.children.slice(1,4).forEach((m,k)=>m.rotateOnWorldAxis(new THREE.Vector3(0,1,0),[0.15,-0.1,0.1][k]));
  const pm=new THREE.PMREMGenerator(renderer); const rt=pm.fromScene(cena,0.015); pm.dispose(); return rt.texture;
}

// ---------- ceu e chao ----------
export function criarCeu(cor){
  return new THREE.Mesh(new THREE.SphereGeometry(500,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{uNevoa:{value:cor||COR_NEVOA}},
    vertexShader:'varying vec3 vP; void main(){ vP=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }',
    fragmentShader:'uniform vec3 uNevoa; varying vec3 vP; void main(){ float y=max(vP.y,0.0); vec3 c=mix(uNevoa,uNevoa*0.32,pow(y,0.55)); gl_FragColor=vec4(c,1.0); }'}));
}

export function criarChao(uniFarol){
  const TAM=420, SEG=220, REP=36, GRAO=1.6; // GRAO: metros por ladrilho da textura de perto
  const g=new THREE.PlaneGeometry(TAM,TAM,SEG,SEG); g.rotateX(-Math.PI/2);
  const tex=texturaOndulacoes(); tex.repeat.set(REP,REP);
  const m=new THREE.MeshStandardMaterial({color:0xa4a8ad,roughness:0.95,metalness:0,normalMap:tex,normalScale:new THREE.Vector2(0.32,0.32)});
  const uni={uTravel:{value:0},uBorrao:{value:0},uGraos:{value:texturaGraos()},uDetalhe:{value:1},uCristais:{value:1},
    uVento:{value:new THREE.Vector2()},uDir:{value:new THREE.Vector2(1,0)},uRajada:{value:0.5},uTempo:{value:0}};
  m.onBeforeCompile=sh=>{ Object.assign(sh.uniforms,uni,uniFarol||{uL0:{value:new THREE.Vector3()},uL1:{value:new THREE.Vector3()},uD0:{value:new THREE.Vector3(0,0,-1)},uD1:{value:new THREE.Vector3(0,0,-1)},uLuz:{value:0}});
    sh.vertexShader='uniform float uTravel;\nvarying vec2 vMundo;\nvarying vec3 vP3;\n'+GLSL_RUIDO+GLSL_ALTURA+sh.vertexShader.replace('#include <beginnormal_vertex>',`vec2 wp=position.xz; float h0=altura(wp), hx=altura(wp+vec2(0.4,0.0)), hz=altura(wp+vec2(0.0,0.4));
  vec3 objectNormal=normalize(vec3(h0-hx,0.4,h0-hz));`).replace('#include <begin_vertex>','vec3 transformed=vec3(position.x,h0,position.z); vMundo=vec2(position.x,position.z); vP3=transformed;');
    sh.fragmentShader='uniform float uTravel,uBorrao,uDetalhe,uCristais,uRajada,uTempo;\nuniform vec2 uVento,uDir;\nuniform sampler2D uGraos;\nvarying vec2 vMundo;\nvarying vec3 vP3;\n'+GLSL_RUIDO+GLSL_FAROL+GLSL_SOPRO+sh.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 qm=vec2(vMundo.x,vMundo.y-uTravel);
        // neve de perto: torroes, graos e riscos do vento; as cavidades escurecem (some de longe e em velocidade)
        float dCam=distance(vP3,cameraPosition);
        vec2 uvG=vec2(qm.x,-qm.y);
        vec4 gr=texture2D(uGraos,uvG/${GRAO.toFixed(2)});                 // escala fina: graos de perto
        vec4 gr2=texture2D(uGraos,uvG/${(GRAO*2.9).toFixed(2)}+0.37);      // escala grossa: torroes que aparecem de longe
        float kG=uDetalhe*(1.0-smoothstep(6.0,30.0,dCam)), kG2=uDetalhe*smoothstep(1.5,7.0,dCam)*(1.0-smoothstep(14.0,70.0,dCam));
        diffuseColor.rgb*=mix(1.0,0.74+0.36*gr.a,kG)*mix(1.0,0.66+0.48*gr2.a,kG2);
        // neve depositada em tufos: manchas claras e escuras de meio metro, como couve-flor
        float tufo=smoothstep(0.38,0.72,fbm3(qm*vec2(1.1,1.4)+gr2.a*0.6));
        diffuseColor.rgb*=mix(1.0,0.8+0.34*tufo,max(kG2,0.35));
        // neve solta correndo com o vento por cima da superficie (como riscos brancos que deslizam)
        float sopro=soprado(qm,vP3);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.97,0.98,1.0),sopro);
        diffuseColor.rgb*=0.84+0.22*ruido2(qm*0.04)+0.1*ruido2(qm*0.17+3.1);          // manchas grandes: dao referencia de velocidade
        float rodas=-1.3325, tr=smoothstep(0.17,0.09,abs(abs(vMundo.x)-0.765))*step(rodas,vMundo.y)*step(vMundo.y,rodas+uTravel);
        diffuseColor.rgb*=1.0-0.3*tr*(0.8+0.2*ruido2(qm*3.0));                            // marcas de pneu na neve`)
      .replace('#include <normal_fragment_maps>',`vec3 mapN=vec3(0.0);                                 // ondinhas com borrao de movimento
        for(int k=-2;k<=2;k++) mapN+=texture2D(normalMap,vNormalMapUv+vec2(0.0,float(k)*uBorrao)).xyz;
        mapN=mapN*0.4-1.0; mapN.xy*=normalScale;
        vec3 nG=gr.xyz*2.0-1.0, nG2=gr2.xyz*2.0-1.0; mapN=normalize(vec3(mapN.xy+nG.xy*0.65*kG+nG2.xy*0.9*kG2,mapN.z));
        normal=normalize(tbn*mapN);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        { // cristais de gelo: cada celula de ~2 cm tem uma faceta virada para um lado e pisca quando reflete o farol para a camera
          vec2 gc=vec2(qm.x,-qm.y)*36.0, gi=mod(floor(gc),1024.0), gf=fract(gc);
          float h1=hash2(gi), h2=hash2(gi+19.7), h3=hash2(gi+47.3);
          float ponto=smoothstep(0.24,0.06,length(gf-(vec2(h1,h2)*0.6+0.2)))*step(0.3,h3);
          float ct=sqrt(hash2(gi+3.1)), fi=6.2832*hash2(gi+8.9);                       // faceta em qualquer direcao (cristais em pe tambem)
          vec3 nf=vec3(sqrt(1.0-ct*ct)*cos(fi),ct,sqrt(1.0-ct*ct)*sin(fi)), V=normalize(cameraPosition-vP3);
          float s=pow(max(dot(nf,normalize(normalize(uL0-vP3)+V)),0.0),420.0)*feixe(vP3,uL0,uD0)
                 +pow(max(dot(nf,normalize(normalize(uL1-vP3)+V)),0.0),420.0)*feixe(vP3,uL1,uD1);
          float fw=fwidth(gc.x)+fwidth(gc.y);
          totalEmissiveRadiance+=vec3(0.93,0.96,1.0)*s*uLuz*ponto*smoothstep(1.6,0.5,fw)*uCristais*2.2;
        }`);
  };
  const mesh=new THREE.Mesh(g,m); mesh.renderOrder=-1;
  return {mesh,uni,atualizar(travel,v){ uni.uTravel.value=travel; tex.offset.y=(travel*REP/TAM)%1; uni.uDetalhe.value=1-0.8*Math.min(1,(v||0)/30);
    uni.uBorrao.value=(v||0)/60/4*REP/TAM; m.normalScale.setScalar(0.32*(1-0.55*Math.min(1,(v||0)/55))); }};
}

// luz de fundo na nevoa: um clarao grande e macio sempre atras do carro (visto da camera), como a luz de um fotografo
// atras do carro numa sessao com fumaca. Separa a silhueta do fundo. A nevoa que passa deixa o clarao irregular.
export function criarLuzFundo(){
  const uni={uForca:{value:0},uTempo:{value:0},uDeriva:{value:0}};
  const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,fog:false,
    vertexShader:'varying vec2 vUv; varying float vY; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader:'uniform float uForca,uTempo,uDeriva; varying vec2 vUv; varying float vY;\n'+GLSL_RUIDO+`
      void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p*vec2(1.0,1.25));
        float n=ruido2(vUv*vec2(3.0,2.0)+vec2(uTempo*0.04+uDeriva,0.0))*0.6+ruido2(vUv*vec2(7.0,5.0)-vec2(uTempo*0.07+uDeriva*1.7,0.0))*0.4;
        float b=exp(-r*r*2.6)*(0.55+0.65*n)+exp(-r*r*14.0)*0.35;
        b*=smoothstep(0.0,1.6,vY);                                   // some antes do chao: sem linha dura onde encosta
        gl_FragColor=vec4(vec3(0.86,0.9,0.95)*b*uForca,1.0); }`}));
  m.renderOrder=6; m.frustumCulled=false; return {mesh:m,uni};
}


// ---------- feixes de luz dos farois na nevoa ----------
export function criarFeixe(){
  // O cone e so o "envelope": o brilho de cada pixel vem da distancia entre o raio de visao e o eixo do farol,
  // entao o feixe fica macio de qualquer angulo (sem parede nem borda dura quando a camera chega perto).
  const L=26, RF=3.6, g=new THREE.ConeGeometry(RF*1.15,L,40,1,true); g.translate(0,-L/2,0); g.rotateX(-Math.PI/2); // apice na origem, abre para +Z
  const uni={uLuz:{value:0},uTravel:{value:0},uTempo:{value:0}};
  const m=new THREE.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.BackSide,
    vertexShader:`varying vec3 vW; varying vec3 vO; varying vec3 vD;
      void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vO=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vD=normalize((modelMatrix*vec4(0.0,0.0,1.0,0.0)).xyz);
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:GLSL_RUIDO+`uniform float uLuz,uTravel,uTempo; varying vec3 vW; varying vec3 vO; varying vec3 vD;
      void main(){ vec3 C=cameraPosition, rv=vW-C; float sMax=length(rv); vec3 rd=rv/sMax;
        vec3 w0=C-vO; float b=dot(rd,vD), d=dot(rd,w0), e=dot(vD,w0), den=max(1.0-b*b,1e-4);
        float sP=clamp((b*e-d)/den,0.0,sMax);                       // ponto do raio mais perto do eixo
        vec3 P=C+rd*sP; float t=dot(P-vO,vD); float r=length(P-(vO+vD*t));
        float R=max(t,0.0)*${(RF/L).toFixed(4)}+0.04;
        float corpo=exp(-pow(r/(R*0.62),2.0));
        float ao=pow(1.0-clamp(t/${L.toFixed(1)},0.0,1.0),1.5)*smoothstep(0.0,1.0,t);
        vec3 q=vec3(P.x,P.y,P.z-uTravel)*0.32+vec3(uTempo*0.05,0.0,uTempo*0.03);
        float n=0.5+0.7*ruido3(q)+0.3*ruido3(q*2.3);
        float contra=mix(1.0,0.12,smoothstep(0.2,0.85,-dot(rd,vD)));            // olhando de frente para o farol: nao vira uma parede branca
        float a=uLuz*0.2*corpo*ao*n*contra*smoothstep(0.0,0.6,P.y)*smoothstep(0.4,2.5,sP);
        gl_FragColor=vec4(vec3(0.86,0.9,1.0)*a,1.0); }`});
  const mesh=new THREE.Mesh(g,m); mesh.renderOrder=5; mesh.frustumCulled=false; return {mesh,uni};
}

// ---------- neve caindo (pontos) + rastros dos flocos em velocidade (linhas) ----------
const GLSL_FLOCO=`uniform float uTempo,uTravel,uPx,uVel,uRastro,uVentoX;
vec3 floco(vec3 q,float aS){ q.y=mod(q.y-uTempo*(0.6+aS*0.9),12.0);
  q.x+=sin(uTempo*(0.5+aS)+aS*40.0)*0.35+uVentoX*(0.55+0.3*aS); q.x=mod(q.x+24.0,48.0)-24.0;
  q.z=mod(q.z+uTravel+48.0,64.0)-48.0; return q; }`;
export function criarNeve(qtd,uniCom){
  const p=new Float32Array(qtd*3), s=new Float32Array(qtd);
  for(let i=0;i<qtd;i++){ p[i*3]=(Math.random()*2-1)*24; p[i*3+1]=Math.random()*12; p[i*3+2]=-48+Math.random()*64; s[i]=Math.random(); }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(p,3)); g.setAttribute('aS',new THREE.BufferAttribute(s,1));
  const uni=Object.assign({uTempo:{value:0},uTravel:{value:0},uPx:{value:1},uVel:{value:0},uRastro:{value:0},uVentoX:{value:0}},uniCom);
  const m=new THREE.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,
    vertexShader:GLSL_FAROL+GLSL_FLOCO+`attribute float aS; varying float vA; varying float vB;
      void main(){ vec3 q=floco(position,aS);
        vec4 mv=modelViewMatrix*vec4(q,1.0); float d=-mv.z;
        gl_PointSize=uPx*(0.028+0.03*aS)*(1.0+uVel*0.8)/max(d,0.1)*300.0;
        gl_Position=projectionMatrix*mv; vB=0.16+farois(q)*0.9; vA=(0.35+0.4*aS)*exp(-d*0.045)*smoothstep(0.3,2.0,d)*(1.0-0.6*uVel); }`,
    fragmentShader:`varying float vA; varying float vB; void main(){ vec2 c=gl_PointCoord-0.5; float a=smoothstep(0.5,0.1,length(c))*vA; if(a<0.01) discard; gl_FragColor=vec4(vec3(vB),a); }`});
  const pts=new THREE.Points(g,m); pts.frustumCulled=false; pts.renderOrder=6;
  // rastros: cada floco vira um segmento esticado na direcao do movimento (como o obturador de uma camera)
  const p2=new Float32Array(qtd*6), s2=new Float32Array(qtd*2), f2=new Float32Array(qtd*2);
  for(let i=0;i<qtd;i++) for(let k=0;k<2;k++){ p2.set(p.subarray(i*3,i*3+3),(i*2+k)*3); s2[i*2+k]=s[i]; f2[i*2+k]=k; }
  const g2=new THREE.BufferGeometry(); g2.setAttribute('position',new THREE.BufferAttribute(p2,3)); g2.setAttribute('aS',new THREE.BufferAttribute(s2,1)); g2.setAttribute('aFim',new THREE.BufferAttribute(f2,1));
  const m2=new THREE.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:GLSL_FAROL+GLSL_FLOCO+`attribute float aS; attribute float aFim; varying float vA;
      void main(){ vec3 q=floco(position,aS); float ok=step(uRastro,q.z+48.0); q.z-=aFim*uRastro;
        vec4 mv=modelViewMatrix*vec4(q,1.0); float d=-mv.z; gl_Position=projectionMatrix*mv;
        vA=ok*smoothstep(0.08,0.6,uVel)*(0.25+0.5*aS)*(0.14+farois(q)*0.5)*exp(-d*0.05)*smoothstep(0.5,2.5,d); }`,
    fragmentShader:`varying float vA; void main(){ gl_FragColor=vec4(vec3(vA),1.0); }`});
  const linhas=new THREE.LineSegments(g2,m2); linhas.frustumCulled=false; linhas.renderOrder=6;
  return {pts,linhas,uni};
}

// ---------- neve soprada rente ao chao (vento) ----------
// Camadas finas que seguem o relevo, logo acima da neve, com "fios" de ruido esticados na direcao em que a neve corre
// (o vento de lado + o chao passando). Rajadas passam como manchas mais densas; o carro segura o vento perto dele;
// o farol acende o que passa na frente.
export function criarVentoRasteiro(uniCom,qtd){
  const uni=Object.assign({uTravel:{value:0},uVento:{value:new THREE.Vector2()},uDir:{value:new THREE.Vector2(1,0)},uTempo:{value:0},
    uRajada:{value:0.5},uAmb:{value:0.3},uForca:{value:1}},uniCom);
  const grupo=new THREE.Group(), geo=new THREE.PlaneGeometry(150,150,90,90); geo.rotateX(-Math.PI/2);
  const camadas=[[0.16,1.0,1.15,3.7],[0.42,0.5,1.4,8.1]].slice(0,qtd||2);
  for(const [h,dens,vel,sem] of camadas){
    const m=new THREE.ShaderMaterial({uniforms:Object.assign({uH:{value:h},uDens:{value:dens},uVelC:{value:vel},uSem:{value:sem}},uni),
      transparent:true,depthWrite:false,
      vertexShader:'uniform float uTravel,uH; varying vec3 vP;\n'+GLSL_RUIDO+GLSL_ALTURA+
        'void main(){ vec3 p=position; p.y=altura(p.xz)+uH; vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }',
      fragmentShader:GLSL_RUIDO+GLSL_FAROL+`uniform float uTravel,uTempo,uRajada,uAmb,uForca,uH,uDens,uVelC,uSem; uniform vec2 uVento,uDir; varying vec3 vP;
        `+GLSL_SOPRO.replace('vec2 w=qm-uVento','vec2 w=qm-uVento*uVelC+uSem')+`
        void main(){
          vec3 V=cameraPosition-vP; float d=length(V);
          float a=soprado(vec2(vP.x,vP.z-uTravel),vP)*uDens*uForca;
          a*=smoothstep(0.06,0.4,abs(V.y)/d);                          // de raspao vira faixa: some
          a*=exp(-pow(d*0.03,2.0))*smoothstep(0.5,3.0,d);
          if(a<0.004) discard;
          vec3 cor=vec3(uAmb)+vec3(0.9,0.94,1.0)*farois(vP)*0.3;
          gl_FragColor=vec4(cor,min(1.0,a*0.35));
        }`});
    const p=new THREE.Mesh(geo,m); p.renderOrder=3; p.frustumCulled=false; grupo.add(p);
  }
  return {grupo,uni};
}

// ---------- "fumacas" em billboards: nevoa em camadas + poeira de neve das rodas + vapor do escape ----------
function materialFumaca(tex,uniCom){
  return new THREE.ShaderMaterial({uniforms:Object.assign({uTex:{value:tex},uAmb:{value:0.42},uCauda:{value:new THREE.Vector3()},uFreio:{value:0}},uniCom),
    transparent:true,depthWrite:false,
    vertexShader:GLSL_FAROL+`attribute vec3 iPos; attribute vec4 iP; uniform vec3 uCauda; uniform float uFreio,uAmb;
      varying vec2 vUv; varying float vA; varying vec3 vC;
      void main(){ vec3 c=iPos; c.y=max(c.y,iP.x*0.42);  // nunca corta no chao
        vec4 mv=viewMatrix*vec4(c,1.0); float cs=cos(iP.z), sn=sin(iP.z); vec2 q=position.xy; q=vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);
        mv.xy+=q*iP.x; gl_Position=projectionMatrix*mv;
        float k=floor(fract(iP.w*7.13)*4.0); vUv=(uv+vec2(mod(k,2.0),floor(k/2.0)))*0.5;
        float lit=farois(c); vec3 dc=c-uCauda; float cauda=uFreio/(1.0+0.25*dot(dc,dc));
        vC=vec3(uAmb)+vec3(0.9,0.94,1.0)*lit*0.38+vec3(1.0,0.1,0.06)*cauda*0.9;
        float d=-mv.z; vA=iP.y*exp(-d*0.012)*smoothstep(0.5,3.0,d); }`,
    fragmentShader:`uniform sampler2D uTex; varying vec2 vUv; varying float vA; varying vec3 vC;
      void main(){ vec4 t=texture2D(uTex,vUv); float a=t.a*vA; if(a<0.003) discard; gl_FragColor=vec4(vC*(0.7+0.45*t.r),a); }`});
}

export class Fumacas{
  constructor(qtd,tex,uniCom,ordem){
    this.qtd=qtd; const base=new THREE.PlaneGeometry(1,1), g=new THREE.InstancedBufferGeometry();
    g.index=base.index; g.setAttribute('position',base.getAttribute('position')); g.setAttribute('uv',base.getAttribute('uv'));
    this.pos=new Float32Array(qtd*3); this.par=new Float32Array(qtd*4);
    this.aPos=new THREE.InstancedBufferAttribute(this.pos,3); this.aPar=new THREE.InstancedBufferAttribute(this.par,4);
    this.aPos.setUsage(THREE.DynamicDrawUsage); this.aPar.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos',this.aPos); g.setAttribute('iP',this.aPar); g.instanceCount=qtd;
    this.mat=materialFumaca(tex,uniCom); this.mesh=new THREE.Mesh(g,this.mat); this.mesh.frustumCulled=false; this.mesh.renderOrder=ordem||7;
  }
  enviar(){ this.aPos.needsUpdate=true; this.aPar.needsUpdate=true; }
}

export class Nevoa extends Fumacas{ // nuvens grandes e baixas que passam com a velocidade
  constructor(tex,uni){ super(70,tex,uni,4); this.it=[];
    for(let i=0;i<this.qtd;i++) this.it.push(i<18?this.naFrente():this.novo(-130+Math.random()*160,true)); }
  naFrente(){ return {x:(Math.random()*2-1)*7, y:0.2+Math.random()*1.3, z:-4-Math.random()*24, s:3+Math.random()*5, a:0.06+Math.random()*0.07, r:Math.random()*6.28, w:Math.random(), vx:(Math.random()-0.5)*0.3}; } // nevoa baixa na frente do carro, onde os farois batem
  novo(z,ini){ const perto=Math.random()<0.35;
    return {x:(Math.random()*2-1)*(perto?14:70), y:perto?0.3+Math.random()*1.2:0.5+Math.random()*7, z, s:perto?5+Math.random()*8:10+Math.random()*24,
      a:perto?0.10+Math.random()*0.10:0.07+Math.random()*0.12, r:Math.random()*6.28, w:Math.random(), vx:(Math.random()-0.3)*0.6}; }
  quadro(dt,v){ for(let i=0;i<this.qtd;i++){ const n=this.it[i]; n.z+=v*dt; n.x+=n.vx*dt; n.r+=dt*0.02*(n.w-0.5);
      if(n.z>30) Object.assign(n,this.novo(-130-Math.random()*10));
      this.pos[i*3]=n.x; this.pos[i*3+1]=n.y; this.pos[i*3+2]=n.z; this.par[i*4]=n.s; this.par[i*4+1]=n.a; this.par[i*4+2]=n.r; this.par[i*4+3]=n.w; }
    this.enviar(); }
}

export class Poeira extends Fumacas{ // neve levantada pelas rodas e vapor do escape (piscina de particulas)
  constructor(tex,uni){ super(420,tex,uni,8); this.it=[]; this.prox=0;
    for(let i=0;i<this.qtd;i++) this.it.push({vida:0}); }
  emitir(p,vel,s0,s1,a,vida){ const n=this.it[this.prox]; this.prox=(this.prox+1)%this.qtd;
    Object.assign(n,{x:p.x,y:p.y,z:p.z,vx:vel.x,vy:vel.y,vz:vel.z,s0,s1,a,vida,t:0,r:Math.random()*6.28,w:Math.random(),gr:(Math.random()-0.5)*0.6}); }
  quadro(dt,v){ for(let i=0;i<this.qtd;i++){ const n=this.it[i]; let a=0,s=0;
      if(n.vida>0&&n.t<n.vida){ n.t+=dt; const u=Math.min(1,n.t/n.vida); // sem passar de 1: pow(negativo) daria NaN e apagaria a tela no bloom
        const arr=Math.min(1,dt*1.6); n.vx*=1-arr; n.vy=n.vy*(1-arr)-0.25*dt; n.vz+=(v-n.vz)*arr; // o ar freia a poeira; ela fica para tras com o chao
        n.x+=n.vx*dt; n.y=Math.max(0.05,n.y+n.vy*dt); n.z+=n.vz*dt; n.r+=n.gr*dt;
        s=n.s0+(n.s1-n.s0)*(1-Math.pow(1-u,2)); a=n.a*Math.min(1,u*6)*Math.pow(1-u,1.4); }
      this.pos[i*3]=n.x||0; this.pos[i*3+1]=n.y||0; this.pos[i*3+2]=n.z||0; this.par[i*4]=s; this.par[i*4+1]=a; this.par[i*4+2]=n.r||0; this.par[i*4+3]=n.w||0; }
    this.enviar(); }
}

export function texturasFumaca(){ return texturaNuvens(); }

// ---------- tratamento de imagem ----------
export const TratamentoShader={
  uniforms:{tDiffuse:{value:null},uTempo:{value:0},uSat:{value:0.16},uVinheta:{value:1.05},uGrao:{value:0.055},uAspecto:{value:1}},
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:`uniform sampler2D tDiffuse; uniform float uTempo,uSat,uVinheta,uGrao,uAspecto; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(0.299,0.587,0.114));
      // tudo quase sem cor, menos o vermelho forte (lanternas e o brilho delas na nevoa)
      float verm=smoothstep(0.4,0.8,(c.r-max(c.g,c.b))/(c.r+0.002))*smoothstep(0.01,0.06,c.r);
      c=mix(vec3(l),c,mix(uSat,1.0,verm)); c=c*c*(3.0-2.0*c)*0.35+c*0.65;  // um pouco mais de contraste
      vec2 d=(vUv-0.5)*vec2(uAspecto,1.0); c*=1.0-uVinheta*0.55*dot(d,d);
      float g=h(vUv*vec2(1733.0,977.0)+fract(uTempo*7.3))-0.5; c+=g*uGrao*(0.35+0.65*(1.0-l));
      gl_FragColor=vec4(c,1.0); }`
};
