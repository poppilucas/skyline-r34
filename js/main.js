// Hero "Nevoa": o R34 parado numa planicie de neve com nevoa. A entrada (lanternas.js) mostra so as lanternas numa tela
// preta enquanto carrega; ao ligar o motor a tela passa para esta cena com a camera atras do carro, olhando as mesmas
// lanternas, e ela recua e da a volta ate a frente enquanto os farois cortam a nevoa. Acelerando, o mundo passa.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { COR_NEVOA, ambienteReflexos, criarCeu, criarChao, criarFeixe, criarNeve, criarVentoRasteiro, Nevoa, Poeira, texturasFumaca, TratamentoShader } from './ambiente.js';
import { criarCarroProvisorio, carregarR34, sombraDeContato, gerarSombra, sombraPNG, luzLarga, luzCaudaSoAtras, uniTraseira, marcarPintura } from './carro3d.js';
import { CORES, criarPintura, painelCores } from './pintura.js';
import { Som } from './som.js';
import { criarPainel } from './painel.js';
/* global Carro, RB26_PARTIDA */

const $=id=>document.getElementById(id);
const toqueTela=matchMedia('(pointer: coarse)').matches; if(toqueTela) document.body.classList.add('touch');
const qs=new URLSearchParams(location.search);
const painel=criarPainel($('painel'));
const Lant=window.Lanternas; Lant.progresso(0.15); // three.js chegou

// ---------- render ----------
const canvas=$('cena');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
let PR=Math.min(devicePixelRatio||1,toqueTela?1.5:1.75);
renderer.setPixelRatio(PR); renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
const cena=new THREE.Scene(); cena.fog=new THREE.FogExp2(COR_NEVOA.clone(),0.03); cena.background=cena.fog.color; // a cor da nevoa escurece antes da chegada
cena.environment=ambienteReflexos(renderer); cena.environmentIntensity=0.9;
const camera=new THREE.PerspectiveCamera(30,1,0.1,900);

const ceu=criarCeu(cena.fog.color); ceu.renderOrder=-2; cena.add(ceu);
// luz dos farois compartilhada (chao, neve, nevoa, poeira e vento leem daqui)
const uniFarol={uL0:{value:new THREE.Vector3()},uL1:{value:new THREE.Vector3()},uD0:{value:new THREE.Vector3(0,0,-1)},uD1:{value:new THREE.Vector3(0,0,-1)},uLuz:{value:0}};
const chao=criarChao(uniFarol); cena.add(chao.mesh);
const hemi=new THREE.HemisphereLight(0x9aa1a8,0x101112,0.7); cena.add(hemi);
const contraLuz=new THREE.DirectionalLight(0xc8ced4,0.8); contraLuz.position.set(4,9,14); cena.add(contraLuz);   // luz da nevoa atras do carro (contorno)
const lateral=new THREE.DirectionalLight(0x9aa3ad,0.25); lateral.position.set(-10,4,-2); cena.add(lateral);

// carro
// carro: o modelo de verdade (com a porcentagem no "carregando"); se falhar, o provisorio
let carro3d;
// versoes do carro (o nome no topo abre a lista): o R34 GT-R e o Nismo Z-Tune, a versao Nevoa (o modelo do Lexyc16
// modificado no Blender, ver ferramentas/ztune_r34.py). O site lembra a escolha; ?ztune ou ?gtr no endereco escolhem sem guardar.
// O credito de cada versao fica numa linha pequena no rodape; o do Lexyc16 (CC BY 4.0) aparece nas duas.
const LINK_LEXYC='<a href="https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c" target="_blank" rel="noopener">';
const CC_BY='<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
const MODELOS={
  gtr:  {nome:'R34 GT-R',     titulo:'R34 Nismo',         glb:'modelo/r34.glb',         sombra:'modelo/sombra.png',
         credito:'Modelo 3D '+LINK_LEXYC+'“Nissan Skyline R34 GT-R” · Lexyc16</a> · '+CC_BY+' · modificado'},
  ztune:{nome:'Nismo Z-Tune', titulo:'R34 Nismo Z-Tune',  glb:'modelo/nevoa_ztune.glb', sombra:'modelo/sombra_ztune.png',
         credito:'Z-Tune Névoa · poppilucas · base '+LINK_LEXYC+'“Nissan Skyline R34 GT-R” · Lexyc16</a> · '+CC_BY},
};
const CHAVE_MODELO='r34.modelo';
let modeloAtual=qs.has('ztune')?'ztune':qs.has('gtr')?'gtr':(()=>{ try{ const m=localStorage.getItem(CHAVE_MODELO); return MODELOS[m]?m:'gtr'; }catch(e){ return 'gtr'; } })();
const ARQ_MODELO=MODELOS[modeloAtual].glb, ARQ_SOMBRA=MODELOS[modeloAtual].sombra;
const sombraPronta=qs.has('provisorio')||qs.has('gerarSombra')?null:new THREE.TextureLoader().loadAsync(ARQ_SOMBRA).catch(()=>null); // baixa junto com o modelo
if(qs.has('provisorio')) carro3d=criarCarroProvisorio();
else try{ carro3d=await carregarR34(ARQ_MODELO,f=>Lant.progresso(0.15+0.7*f)); }
catch(e){ console.error('modelo 3D nao carregou, usando o provisorio',e); carro3d=criarCarroProvisorio(); }
{ // sombra de contato com o formato do carro: vem pronta em modelo/sombra.png (?gerarSombra refaz e baixa o arquivo)
  let tex=sombraPronta&&carro3d.credito?await sombraPronta:null;
  if(!tex){ tex=gerarSombra(renderer,carro3d);
    if(qs.has('gerarSombra')){ const a=document.createElement('a'); a.href=window.__sombraPNG=sombraPNG(tex); a.download=ARQ_SOMBRA.split('/').pop(); a.click(); } }
  sombraDeContato(carro3d,tex); }
// partes brilhantes do carro (pintura, vidros, rodas, cromados): refletem o proprio ambiente, fotografado mais abaixo
const RUG_LUZ=0.4; // as luzes da cena no verniz e no vidro: brilho largo e suave (ver luzLarga)
const reflexoCarro=[]; let envCarro=null, ganhoReflexo=1; // o reflexo fotografado (para o carro que entrar depois, na troca de versao)
function prepararReflexo(c){ c.raiz.traverse(o=>{ if(!o.isMesh) return; for(const m of [].concat(o.material)){
  if(!m.isMeshStandardMaterial) continue;
  if(m.roughness<=0.5&&!reflexoCarro.includes(m)){
    m.userData.envOrig=m.envMapIntensity; reflexoCarro.push(m); luzLarga(m,RUG_LUZ);
    if(envCarro){ m.envMap=envCarro; m.userData.envBase=m.userData.envOrig*ganhoReflexo; m.needsUpdate=true; } }
  luzCaudaSoAtras(m); } }); }   // sempre depois de luzLarga: ela procura o trecho das luzes que luzCaudaSoAtras troca
prepararReflexo(carro3d);
marcarPintura(carro3d.M.pintura); // a pintura pode ter cor no site preto e branco (js/pintura.js)
const brilhoReflexo=k=>{ for(const m of reflexoCarro) m.envMapIntensity=m.userData.envBase*k; };
cena.add(carro3d.raiz); Lant.progresso(0.86);
$('versao').textContent=MODELOS[modeloAtual].titulo;
if(!qs.has('limpo')) $('credito').innerHTML=carro3d.credito?MODELOS[modeloAtual].credito:'carro provisório';

// luzes dos farois (spot) + feixes visiveis na nevoa
const spots=[], feixes=[];
for(let i=0;i<2;i++){
  const s=new THREE.SpotLight(0xe8efff,0,75,0.42,0.75,1.35); cena.add(s); cena.add(s.target); spots.push(s);
  const f=criarFeixe(); cena.add(f.mesh); feixes.push(f);
}
const luzCauda=new THREE.PointLight(0xff2010,0,7,1.6); cena.add(luzCauda);

// nevoa, neve, poeira
const texFumaca=texturasFumaca();
const nevoa=new Nevoa(texFumaca,uniFarol); cena.add(nevoa.mesh);
const poeira=new Poeira(texFumaca,uniFarol); cena.add(poeira.mesh);
const neve=criarNeve(toqueTela?1600:2600,uniFarol); cena.add(neve.pts,neve.linhas);
nevoa.mat.uniforms.uAmb.value=0.34; poeira.mat.uniforms.uAmb.value=0.46;
const ventoRas=criarVentoRasteiro(uniFarol,toqueTela?1:2); cena.add(ventoRas.grupo); // neve soprada rente ao chao

// O que o carro reflete e o proprio ambiente: o ceu de nevoa, o horizonte e a neve,
// fotografados uma vez (ainda na tela de carregando) de onde o carro esta, com a cena como fica depois da chegada.
// Entram tambem as areas claras da nevoa de onde ja vem a luz da cena (as mesmas do reflexo antigo: atras e em cima,
// do lado esquerdo e na frente alta) e a faixa clara rente ao horizonte. O ambiente na tela nao muda; so o carro o reflete.
const REFLEXO={ganho:0.9,ceu:1,paineis:0.7,horizonte:0.3,lh:0.06};
function reflexoDoAmbiente(cfg=REFLEXO){
  const rt=new THREE.WebGLCubeRenderTarget(256,{type:THREE.HalfFloatType});
  const cubo=new THREE.CubeCamera(0.1,900,rt); cubo.position.set(0,0.8,0);
  const extra=new THREE.Group(); extra.position.copy(cubo.position);
  extra.add(new THREE.Mesh(new THREE.SphereGeometry(400,48,24),new THREE.ShaderMaterial({side:THREE.BackSide,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,
    uniforms:{uH:{value:cfg.horizonte},uLH:{value:cfg.lh},uCeu:{value:cfg.ceu},uG:{value:cfg.ganho}},
    vertexShader:'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`uniform float uH,uLH,uCeu,uG; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float y=d.y;
        float c=uCeu*mix(0.17,0.025,pow(max(y,0.0),0.45))       // a nevoa do ceu como o carro sempre refletiu (clara no horizonte, escura no alto)
               +uH*exp(-pow((y-0.03)/uLH,2.0));                  // faixa clara rente ao horizonte
        gl_FragColor=vec4(vec3(c*smoothstep(-0.02,0.01,y)/uG),1.0); }`})));
  const painel=(w,h,x,y,z,b)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(b,b,b*1.04).multiplyScalar(cfg.paineis/cfg.ganho),side:THREE.DoubleSide,fog:false}));
    m.position.set(x,y,z); m.lookAt(0,0,0); extra.add(m); };
  painel(30,4,0,18,22,1.6); painel(4,26,-24,10,-4,0.9); painel(18,2.5,10,16,-20,1.1);
  cena.add(extra);
  const ocultos=[carro3d.raiz,...feixes.map(f=>f.mesh),nevoa.mesh,poeira.mesh,neve.pts,neve.linhas,ventoRas.grupo], vis=ocultos.map(o=>o.visible);
  // sem a luz dos farois: a foto e tirada do meio do carro, e a neve acesa logo a frente apareceria refletida na porta
  const antes={cor:cena.fog.color.clone(),dens:cena.fog.density,luz:uniFarol.uLuz.value,hemi:hemi.intensity,contra:contraLuz.intensity,lat:lateral.intensity,ceu:ceu.position.clone(),spots:spots.map(s=>s.intensity)};
  ocultos.forEach(o=>o.visible=false);
  cena.fog.color.copy(COR_NEVOA); cena.fog.density=0.026; hemi.intensity=0.7; contraLuz.intensity=0.45; lateral.intensity=0.25;
  uniFarol.uLuz.value=0; spots.forEach(s=>s.intensity=0); ceu.position.copy(cubo.position);
  cubo.update(renderer,cena);
  cena.remove(extra); extra.traverse(o=>{ if(o.isMesh){ o.geometry.dispose(); o.material.dispose(); } });
  ocultos.forEach((o,k)=>o.visible=vis[k]);
  cena.fog.color.copy(antes.cor); cena.fog.density=antes.dens; uniFarol.uLuz.value=antes.luz;
  hemi.intensity=antes.hemi; contraLuz.intensity=antes.contra; lateral.intensity=antes.lat; ceu.position.copy(antes.ceu); spots.forEach((s,k)=>s.intensity=antes.spots[k]);
  const pm=new THREE.PMREMGenerator(renderer), env=pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose();
  envCarro=env; ganhoReflexo=cfg.ganho;
  for(const m of reflexoCarro){ m.envMap=env; m.userData.envBase=m.userData.envOrig*cfg.ganho; m.needsUpdate=true; }
}
reflexoDoAmbiente();

// pos-processamento
// A cena e desenhada numa imagem com MSAA (bordas do carro limpas, sem serrilhado) e dali segue a cadeia de sempre.
// So essa imagem tem MSAA, para gastar pouca memoria no celular.
const alvoCena=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});
class PassoCena extends RenderPass{ render(r,escrita,leitura,dt,mascara){ super.render(r,escrita,alvoCena,dt,mascara); } }
const composer=new EffectComposer(renderer); composer.setPixelRatio(PR);
composer.addPass(new PassoCena(cena,camera));
const limite=new ShaderPass({uniforms:{tDiffuse:{value:null}}, // limita brilhos extremos (reflexo especular no verniz) que estouram o bloom e escurecem a tela
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader:'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); if(any(isnan(c.rgb))||any(isinf(c.rgb))) c.rgb=vec3(0.0); gl_FragColor=vec4(min(c.rgb,vec3(10.0)),c.a); }'},'leAlvoCena');
limite.uniforms.tDiffuse.value=alvoCena.texture; composer.addPass(limite);
const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),0.8,0.55,0.86); composer.addPass(bloom);
composer.addPass(new OutputPass());
const trat=new ShaderPass(TratamentoShader); composer.addPass(trat);
trat.uniforms.tMascara.value=alvoCena.texture; // onde a pintura esta (alfa da imagem da cena, antes do bloom)
const pintura=criarPintura(carro3d.M.pintura,trat.uniforms.uCorPintura,qs.has('ztune')?'prata':null); painelCores(pintura);

// troca de versao na hora (sem recarregar): baixa o outro carro, prepara os materiais e os shaders, escurece a tela
// um instante e troca; a cor, o motor e a camera continuam como estavam
const botaoModelo=$('modeloBtn'), painelModelos=$('modelos'); let trocando=false;
function descartarCarro(c){
  const mats=new Set(), geos=new Set();
  c.raiz.traverse(o=>{ if(o.geometry) geos.add(o.geometry); for(const m of [].concat(o.material||[])) mats.add(m); });
  for(let i=reflexoCarro.length-1;i>=0;i--) if(mats.has(reflexoCarro[i])) reflexoCarro.splice(i,1);
  geos.forEach(g=>g.dispose());
  mats.forEach(m=>{ for(const k of ['map','normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap','aoMap']) if(m[k]) m[k].dispose(); m.dispose(); });
}
async function trocarModelo(id){
  if(trocando||id===modeloAtual||!MODELOS[id]||!carro3d.credito) return;
  trocando=true; botaoModelo.classList.add('carregando'); const cortina=$('troca');
  try{
    const [novo,tex]=await Promise.all([carregarR34(MODELOS[id].glb),new THREE.TextureLoader().loadAsync(MODELOS[id].sombra).catch(()=>null)]);
    sombraDeContato(novo,tex||gerarSombra(renderer,novo));
    prepararReflexo(novo); marcarPintura(novo.M.pintura); pintura.trocarMaterial(novo.M.pintura);
    await renderer.compileAsync(novo.raiz,camera,cena).catch(()=>{});
    cortina.classList.add('ativo'); await new Promise(r=>setTimeout(r,300));
    const velho=carro3d; cena.remove(velho.raiz); cena.add(novo.raiz); carro3d=novo; window.__carro3d=novo; descartarCarro(velho);
    modeloAtual=id; try{ localStorage.setItem(CHAVE_MODELO,id); }catch(e){}
    $('versao').textContent=MODELOS[id].titulo; if(!qs.has('limpo')) $('credito').innerHTML=MODELOS[id].credito;
    requestAnimationFrame(()=>requestAnimationFrame(()=>cortina.classList.remove('ativo')));
  }catch(e){ console.error('a versao nao trocou',e); cortina.classList.remove('ativo'); }
  trocando=false; botaoModelo.classList.remove('carregando'); marcarModelos();
}
// a lista abre logo abaixo do nome
const abrirModelos=v=>{ if(v) painelModelos.style.top=(botaoModelo.offsetTop+botaoModelo.offsetHeight+8)+'px';
  painelModelos.classList.toggle('aberto',v);
  botaoModelo.classList.toggle('aberto',v); botaoModelo.setAttribute('aria-expanded',v); };
function marcarModelos(){ for(const b of painelModelos.querySelectorAll('button')) b.classList.toggle('escolhida',b.dataset.modelo===modeloAtual); }
for(const [id,m] of Object.entries(MODELOS)){
  const b=document.createElement('button'); b.dataset.modelo=id; b.textContent=m.nome;
  b.addEventListener('click',e=>{ e.stopPropagation(); abrirModelos(false); b.blur(); trocarModelo(id); });
  painelModelos.appendChild(b); }
botaoModelo.addEventListener('click',e=>{ e.stopPropagation(); abrirModelos(!painelModelos.classList.contains('aberto')); botaoModelo.blur(); });
document.addEventListener('pointerdown',e=>{ if(!painelModelos.contains(e.target)&&!botaoModelo.contains(e.target)) abrirModelos(false); });
marcarModelos();
window.__trocarModelo=trocarModelo;

function redimensionar(){
  // Tela (js/tela.js): tamanho do app; com o celular deitado ele continua em pe
  const w=Tela.w, h=Tela.h; document.documentElement.classList.toggle('estreito',w<520); document.documentElement.classList.toggle('estreito2',w<370);
  renderer.setSize(w,h,false); composer.setSize(w,h); alvoCena.setSize(Math.round(w*PR),Math.round(h*PR)); camera.aspect=w/h;
  painel.definirModo(toqueTela&&w<700?'compacto':'cheio'); // celular em pe: so o conta-giros, entre o cambio e os pedais
  trat.uniforms.uAspecto.value=w/h; neve.uni.uPx.value=h*PR/900; atualizarFov(0);
}
let fovBase=30;
function atualizarFov(extra){
  const a=camera.aspect, hfov=a<1?31:40; fovBase=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(hfov/2))/a));
  camera.fov=fovBase*(1+extra); camera.updateProjectionMatrix();
}
addEventListener('resize',redimensionar); redimensionar();

// ---------- fisica + som ----------
const carro=new Carro(), ent={acel:0,freio:0}; window.carro=carro; window.ent=ent;
let tFis=performance.now(); const diag={q:0,f:0}; // relogio da fisica (ver fisica()) e contadores do ?diag
Object.assign(carro,{lenta:1160, amostraPartida:{pegou:RB26_PARTIDA.pegou,rpmPega:700}, estrondo:{pico:2400,subida:0.22,carga:1.0,tau:0.35,dur:1.3}, espRpmMin:5000, espAssovioMin:0.5, perfil:RB26}); // espirro so com o assovio da turbina soando (~5800 rpm pra cima)
const som=new Som(); try{ som.preparar(); }catch(e){ console.error(e); } // o som ja fica montado (pausado) antes do clique em Ligar o motor
function cambio(){ // cambio manual (setas). Em ponto morto o motor so gira solto: acelerar nao engata marcha.
  // Ajudas: parado sem acelerar, volta da 2a pra cima para a 1a; lembretes no corte de giro e (uma vez) acelerando parado em N
  if(!carro.ligado||carro.troca>0) return;
  if(carro.marcha===0){ noCorte=0; emN=ent.acel>0.5&&carro.v<0.5?emN+1:0;
    if(emN===120&&!lembrouN){ lembrouN=true; carro.aviso=toqueTela?'Engate a 1ª ▲':'Engate a 1ª →'; carro.avisoT=2.5; }
    return; }
  if(carro.marcha>1&&carro.v<0.5&&ent.acel<0.05) carro.trocar(1);
  noCorte=carro.rpm>carro.limite-450&&ent.acel>0.5&&carro.marcha<6?noCorte+1:0;   // segurando no corte: lembra de subir a marcha
  if(noCorte===50){ carro.aviso=toqueTela?'Suba a marcha ▲':'Suba a marcha →'; carro.avisoT=2; }
}
let noCorte=0, emN=0, lembrouN=false, marchaVista='', avisoVisto=null;
function trocarMarcha(d){ if(!carro.ligado||estado!=='ligado') return false;
  const antes=carro.marcha; fisica(); d>0?carro.subir():carro.reduzir(); const mudou=carro.marcha!==antes; fisica(); // troca soa na hora
  if(mudou&&navigator.vibrate) navigator.vibrate(8); return mudou; }

// ---------- entrada ----------
const teclas={KeyW:'acel',ArrowUp:'acel',Space:'acel',KeyS:'freio',ArrowDown:'freio'}, teclasMarcha={ArrowRight:1,KeyE:1,ArrowLeft:-1,KeyQ:-1};
addEventListener('keydown',e=>{
  if(teclasMarcha[e.code]){ e.preventDefault(); if(!e.repeat) trocarMarcha(teclasMarcha[e.code]); return; }
  if(estado==='espera'&&(teclas[e.code]||e.code==='Enter')){ e.preventDefault(); ligar(); return; }
  if(teclas[e.code]){ e.preventDefault(); if(estado!=='carregando'&&!ent[teclas[e.code]]){ ent[teclas[e.code]]=1; fisica(); } } }); // o som responde na hora da tecla
addEventListener('keyup',e=>{ if(teclas[e.code]&&ent[teclas[e.code]]){ ent[teclas[e.code]]=0; fisica(); } });
function segurar(id,campo){ const b=$(id);
  b.addEventListener('pointerdown',e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); ent[campo]=1; fisica(); b.classList.add('ativo'); });
  const solta=()=>{ if(ent[campo]){ ent[campo]=0; fisica(); } b.classList.remove('ativo'); };
  b.addEventListener('pointerup',solta); b.addEventListener('pointercancel',solta); b.addEventListener('lostpointercapture',solta); }
segurar('bAcel','acel'); segurar('bFreio','freio');
for(const [id,d] of [['bSobe',1],['bReduz',-1]]){ const b=$(id); // setas do cambio: um toque, uma marcha
  b.addEventListener('pointerdown',e=>{ e.preventDefault(); const ok=trocarMarcha(d); b.classList.remove('ativo','nega'); void b.offsetWidth; b.classList.add(ok?'ativo':'nega'); setTimeout(()=>b.classList.remove('ativo','nega'),160); }); }
$('somBtn').addEventListener('click',()=>{ $('somBtn').classList.toggle('mudo',som.alternarMudo()); });
document.addEventListener('visibilitychange',()=>som.pausar(document.hidden));

// arrastar gira a camera em volta do carro (360 graus); rodinha, pinca do trackpad ou dois dedos dao zoom.
// O giro volta sozinho para o enquadramento do Hero depois de um tempo parado; o zoom fica onde a pessoa deixou
const ZOOM_MIN=0.5, ZOOM_MAX=1.9, CENTRO_CARRO=new THREE.Vector3(0,0.7,0);
// altura maxima que as dunas podem ter num ponto (o mesmo desenho de altura() em ambiente.js, com o ruido no maximo)
const dunaMax=(x,z)=>{ const ss=THREE.MathUtils.smoothstep, lado=ss(Math.abs(x),3.5,16), longe=ss(Math.hypot(x,z),10,90);
  return lado*(3.18*(0.55+1.6*longe)-0.5)+(1-lado)*0.03; };
const orb={az:0,alt:0,azAlvo:0,altAlvo:0,zoom:1,zoomAlvo:1,arrastando:false,ultimo:0,px:0,py:0,dedos:new Map(),pinca:0,zoomPinca:1};
const fazZoom=f=>{ if(estado!=='ligado') return; orb.zoomAlvo=THREE.MathUtils.clamp(orb.zoomAlvo*f,ZOOM_MIN,ZOOM_MAX); orb.ultimo=performance.now(); };
const distDedos=()=>{ const [a,b]=[...orb.dedos.values()]; return Math.hypot(a.x-b.x,a.y-b.y); };
canvas.addEventListener('pointerdown',e=>{ if(estado==='espera'){ ligar(); return; }
  canvas.setPointerCapture(e.pointerId); const q=Tela.ponto(e.clientX,e.clientY); orb.dedos.set(e.pointerId,q);
  if(orb.dedos.size===2){ orb.arrastando=false; orb.pinca=distDedos(); orb.zoomPinca=orb.zoomAlvo; }
  else if(orb.dedos.size===1){ orb.arrastando=true; orb.px=q.x; orb.py=q.y; } });
canvas.addEventListener('pointermove',e=>{ if(!orb.dedos.has(e.pointerId)) return; const q=Tela.ponto(e.clientX,e.clientY); orb.dedos.set(e.pointerId,q);
  if(orb.dedos.size===2&&orb.pinca>0){ if(estado==='ligado') orb.zoomAlvo=THREE.MathUtils.clamp(orb.zoomPinca*orb.pinca/Math.max(20,distDedos()),ZOOM_MIN,ZOOM_MAX); orb.ultimo=performance.now(); return; }
  if(!orb.arrastando) return; const k=4/Tela.w;
  orb.azAlvo-=(q.x-orb.px)*k; orb.altAlvo=THREE.MathUtils.clamp(orb.altAlvo+(q.y-orb.py)*k*0.6,-0.12,0.5);
  orb.px=q.x; orb.py=q.y; orb.ultimo=performance.now(); });
const soltaOrb=e=>{ orb.dedos.delete(e.pointerId); orb.ultimo=performance.now();
  if(orb.dedos.size===1){ const [d]=[...orb.dedos.values()]; orb.arrastando=true; orb.px=d.x; orb.py=d.y; } else orb.arrastando=false;
  if(orb.dedos.size<2) orb.pinca=0; };
canvas.addEventListener('pointerup',soltaOrb); canvas.addEventListener('pointercancel',soltaOrb);
canvas.addEventListener('wheel',e=>{ e.preventDefault(); const px=e.deltaMode===1?e.deltaY*16:e.deltaMode===2?e.deltaY*Tela.h:e.deltaY;
  fazZoom(Math.exp(THREE.MathUtils.clamp(px,-120,120)*(e.ctrlKey?0.01:0.0015))); },{passive:false});
// Safari no Mac: a pinca do trackpad vem como "gesture" (no iPhone os dedos ja tratam acima)
let escalaGesto=1;
canvas.addEventListener('gesturestart',e=>{ e.preventDefault(); escalaGesto=1; });
canvas.addEventListener('gesturechange',e=>{ e.preventDefault(); if(orb.dedos.size>=2) return; fazZoom(escalaGesto/e.scale); escalaGesto=e.scale; });
document.addEventListener('gesturestart',e=>e.preventDefault());

// ---------- chegada ----------
let estado='carregando', tLigou=-1, tPegou=-1, farol=0, hudMostrado=false, topoMostrado=false, entradaSumindo=false;
function ligar(){ // tudo no mesmo instante: som, lanternas e o carro (antes as lanternas acendiam e o som esperava o audio acordar)
  if(estado!=='espera') return; estado='partida';
  try{ som.iniciar(); }catch(e){ console.error(e); }
  Lant.partida(); carro.ligar(); tLigou=relogio; som.enviar(carro); // o arranque sai na hora, sem esperar o proximo quadro
}
$('ligar').addEventListener('click',e=>{ e.stopPropagation(); ligar(); som.garantir(); });
$('entrada').addEventListener('click',()=>{ if(estado==='espera') ligar(); som.garantir(); }); // tocar em qualquer lugar tambem liga (click: no celular o som so libera com toque completo)
$('entrada').addEventListener('pointerdown',e=>{ if(e.pointerType==='mouse'&&e.button===0&&estado==='espera') ligar(); }); // com mouse liga ao apertar o botao, nao ao soltar

function nivelFarol(t){ // pisca ao acender e depois firma
  if(t<0) return 0;
  const seq=[[0,0.55],[0.09,0.05],[0.16,0.9],[0.24,0.25],[0.31,1]];
  let v=0; for(const [a,b] of seq) if(t>=a) v=b; return t<0.31?v:Math.min(1,0.8+0.2*(t-0.31)/0.5);
}

// ---------- laco ----------
let ventoX=0, relogio=0, antes=performance.now(), travel=0, vAnt=0, acelS=0, surto=0, tremor=0, angRoda=0;
const emissao={tras:0,frente:0,esc:0};
const tmpV=new THREE.Vector3(), tmpD=new THREE.Vector3(), q=new THREE.Quaternion(), Z=new THREE.Vector3(0,0,1);
const camAlvo=new THREE.Vector3();
const ease=x=>x<0?0:x>1?1:x*x*(3-2*x);
const easeIO=x=>x<=0?0:x>=1?1:x<0.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;

let somaDt=0, nDt=0, nQuadro=0;
function quadro(agora){
  diag.q++;
  const dt=Math.min(0.05,(agora-antes)/1000); antes=agora;
  somaDt+=dt; nDt++; if(somaDt>2.5){ // resolucao adaptativa: se o aparelho nao segura ~45 qps, desenha com menos pixels
    if(somaDt/nDt>1/42&&PR>0.7&&!document.hidden){ PR=Math.max(0.7,PR-0.2); renderer.setPixelRatio(PR); composer.setPixelRatio(PR); redimensionar(); }
    somaDt=0; nDt=0; }
  if(!window.__parado) atualizar(dt);
  const coberto=estado==='carregando'||estado==='espera'||estado==='partida'; // a entrada cobre a cena (ate o motor pegar): desenha so de vez em quando
  if(!coberto||nQuadro++%30===0) composer.render(dt);
  requestAnimationFrame(quadro);
}
// Fisica + som com relogio proprio, fora do desenho: andam a cada quadro, na hora de cada tecla/toque e por um timer
// (a cada ~10 ms se o quadro atrasar). Antes so andavam quando a tela terminava um quadro: num computador que desenha
// devagar (tela grande), cada tecla esperava o desenho para o som responder.
function fisica(dtFixo){ // dtFixo: so nos testes (__pular avanca o tempo em passos fixos)
  const agora=performance.now(), dt=dtFixo!=null?dtFixo:Math.min(0.05,(agora-tFis)/1000); tFis=agora;
  if(window.__parado&&dtFixo==null) return;
  cambio();
  const sub=Math.max(1,Math.ceil(dt*240)); for(let i=0;i<sub;i++) carro.passo(dt/sub,ent);
  som.quadro(carro,relogio); diag.f++;
}
setInterval(()=>{ if(performance.now()-tFis>8) fisica(); },5);
function atualizar(dt,fixo){
  relogio+=dt;
  fisica(fixo?dt:undefined);
  const v=carro.v; travel+=v*dt;
  const a=(v-vAnt)/Math.max(dt,1e-3); vAnt=v; acelS+=(a-acelS)*Math.min(1,dt*6);
  if(carro.ligado&&tPegou<0) tPegou=relogio;
  const tp=tPegou<0?-1:relogio-tPegou;
  if(carro.ligado&&estado==='partida') estado='ligado';

  // luzes. Lanternas: o mesmo brilho da entrada; caem com o motor de arranque (bateria) e sobem quando o motor pega
  const cranking=carro.partida>0;
  const tensao=estado==='partida'?0.4+0.28*Math.min(1,carro.rpm/230):(carro.ligado?1+0.45*Math.exp(-tp*4):1);
  if(estado!=='carregando'&&estado!=='espera') Lant.tensao(tensao);
  const nivelLant=Lant.ativa()?Lant.nivel():tensao;
  farol=nivelFarol(tp-0.75); // os farois acendem logo depois da tela preta sumir
  const freio=ent.freio>0&&carro.ligado?1:0;
  carro3d.luzes(farol*7.5+(cranking?0.25:0), 0.5*nivelLant+freio*3, 0.85*Math.min(nivelLant,1.12)*(1+freio*0.6), 0.05*nivelLant+freio*0.35);
  uniFarol.uLuz.value=farol;
  // luz vermelha na neve atras do carro: forte na abertura (a camera comeca atras), depois so no freio
  const abertura=tp<0?1:1-ease((tp-1.6)/2.5);
  luzCauda.intensity=freio*7+abertura*(camera.aspect<1?0.6:1.2)*nivelLant*(estado==='carregando'?0:1); // no celular em pe a camera ve muito chao
  luzCauda.distance=7-2.5*abertura*(1-freio); // na abertura a mancha vermelha fica mais curta, perto do carro
  if(tp>0.3&&!entradaSumindo){ entradaSumindo=true; Lant.sumir(1.1); }

  // carro: rodas, mergulho/agachada, surto para frente, tremor do motor
  angRoda-=v*dt/carro3d.raio; for(const r of carro3d.rodas) r.gira.rotation.z=angRoda;
  const pitch=THREE.MathUtils.clamp(acelS*0.0042,-0.03,0.026);
  carro3d.corpo.rotation.z+=(pitch-carro3d.corpo.rotation.z)*Math.min(1,dt*5);
  surto+=(THREE.MathUtils.clamp(acelS*0.05,-0.35,0.45)-surto)*Math.min(1,dt*2.5); carro3d.raiz.position.z=-surto;
  tremor=carro.ligado?(0.0016+0.004*carro.carga*(carro.marcha===0?1:0.4))*Math.min(1,carro.rpm/1000)*(1-0.85*Math.min(1,v/12)):0; // o tremor do motor aparece parado; andando, some
  carro3d.corpo.position.y=tremor*Math.sin(relogio*carro.rpm/60*Math.PI*2*0.5);
  carro3d.corpo.rotation.x=tremor*0.9*Math.sin(relogio*13.0+1.3);

  // farois na cena
  carro3d.raiz.updateMatrixWorld(true);
  carro3d.corpo.getWorldQuaternion(q);
  carro3d.farois.forEach((f,i)=>{
    tmpV.copy(f.pos); carro3d.corpo.localToWorld(tmpV); tmpD.copy(f.dir).applyQuaternion(q);
    spots[i].position.copy(tmpV).addScaledVector(tmpD,0.25); spots[i].target.position.copy(tmpV).addScaledVector(tmpD,20); spots[i].intensity=farol*60;
    feixes[i].mesh.position.copy(tmpV); feixes[i].mesh.quaternion.setFromUnitVectors(Z,tmpD);
    feixes[i].uni.uLuz.value=farol; feixes[i].uni.uTravel.value=travel; feixes[i].uni.uTempo.value=relogio;
    (i?uniFarol.uL1:uniFarol.uL0).value.copy(tmpV); (i?uniFarol.uD1:uniFarol.uD0).value.copy(tmpD);
  });
  tmpV.copy(carro3d.traseira); tmpV.x-=1.0-0.55*abertura*(1-freio); tmpV.y=0.55; carro3d.raiz.localToWorld(tmpV); luzCauda.position.copy(tmpV); tmpV.copy(carro3d.traseira); carro3d.raiz.localToWorld(tmpV); uniTraseira.value=tmpV.z;
  poeira.mat.uniforms.uCauda.value.copy(tmpV); poeira.mat.uniforms.uFreio.value=(carro.ligado?0.12:0)+freio;
  nevoa.mat.uniforms.uCauda.value.copy(tmpV); nevoa.mat.uniforms.uFreio.value=freio*0.6;

  // poeira de neve das rodas (mais forte na arrancada) e vapor do escape parado
  const giroRoda=carro.ligado&&carro.marcha===1&&ent.acel>0.5?THREE.MathUtils.clamp(1-v/14,0,1):0;
  emissao.tras+=dt*((v>0.6?6+v*0.9:0)+giroRoda*38);
  emissao.frente+=dt*(v>2?v*0.35:0);
  emissao.esc+=dt*(carro.ligado&&v<4?4+carro.carga*10:0);
  const emitirRoda=(lista,frac,forte)=>{ const p=lista[Math.floor(Math.random()*lista.length)]; tmpV.copy(p); carro3d.raiz.localToWorld(tmpV);
    const lado=Math.sign(tmpV.x)||1;
    poeira.emitir(tmpV,{x:lado*(0.3+Math.random()*1.2+forte*1.5),y:0.3+Math.random()*1.2+forte*0.5,z:v*(0.35+0.45*Math.random())+forte*(2+Math.random()*3)},
      0.3,(2.0+Math.random()*2.2)*frac+forte*1.2,(0.14+Math.random()*0.12)*(0.6+0.4*frac)*(1-0.45*forte),1.3+Math.random()*1.7+forte*0.8); };
  while(emissao.tras>=1){ emissao.tras--; emitirRoda(carro3d.contatoTraseiro,1,giroRoda); }
  while(emissao.frente>=1){ emissao.frente--; emitirRoda(carro3d.contatoDianteiro,0.55,0); }
  while(emissao.esc>=1){ emissao.esc--; tmpV.copy(carro3d.escapes[0]); carro3d.raiz.localToWorld(tmpV);
    poeira.emitir(tmpV,{x:(Math.random()-0.5)*0.2,y:0.25+Math.random()*0.3,z:0.6+v+Math.random()*0.4},0.1,0.7+Math.random()*0.6,0.07+carro.carga*0.05,1.4+Math.random()); }
  poeira.quadro(dt,v); nevoa.quadro(dt,v);

  // mundo andando
  chao.atualizar(travel,v);
  neve.uni.uTempo.value=relogio; neve.uni.uTravel.value=travel; neve.uni.uVel.value=Math.min(1,v/70); neve.uni.uRastro.value=Math.min(6,v*0.05);
  trat.uniforms.uTempo.value=relogio; pintura.passo(dt);

  // chegada: tudo escuro ate o motor pegar; os farois acendem e o ambiente vai aparecendo enquanto a camera da a volta
  const revela=tp<0?0:ease((tp-1.5)/4.2), amb=0.03+0.97*revela;
  cena.fog.color.copy(COR_NEVOA).multiplyScalar(amb); cena.fog.density=THREE.MathUtils.lerp(0.06,0.026,revela);
  hemi.intensity=0.7*amb; contraLuz.intensity=0.45*amb; lateral.intensity=0.25*amb; cena.environmentIntensity=0.9*(0.12+0.88*revela); brilhoReflexo(0.12+0.88*revela);
  nevoa.mat.uniforms.uAmb.value=0.34*amb; poeira.mat.uniforms.uAmb.value=0.46*amb;
  // vento de lado com rajadas lentas: empurra a neve que cai e a neve solta rente ao chao
  const raj=THREE.MathUtils.clamp(0.5+0.32*Math.sin(relogio*0.21)+0.22*Math.sin(relogio*0.53+1.3)+0.12*Math.sin(relogio*1.37+0.4),0,1);
  const vVento=2.2+6.5*raj; ventoX+=vVento*dt;
  const vr=ventoRas.uni; vr.uVento.value.set(ventoX,0); vr.uDir.value.set(vVento,v).normalize(); vr.uTravel.value=travel; vr.uTempo.value=relogio;
  vr.uRajada.value=0.45+0.55*raj; vr.uAmb.value=0.36*amb; neve.uni.uVentoX.value=ventoX;
  const cu=chao.uni; cu.uVento.value.set(ventoX,0); cu.uDir.value.copy(vr.uDir.value); cu.uRajada.value=vr.uRajada.value; cu.uTempo.value=relogio;
  // camera: comeca atras, olhando as lanternas (a mesma pose da entrada); recua subindo e da a volta pelo lado esquerdo
  // ate o enquadramento do Hero na frente. Arrastar gira; velocidade abre o angulo e treme
  const retrato=camera.aspect<1, P0=Lant.pose(camera.aspect);
  const k1=tp<0?0:easeIO((tp-0.8)/2.6), k2=tp<0?0:easeIO((tp-1.9)/4.6);
  const lerp=THREE.MathUtils.lerp;
  const R=lerp(lerp(P0.pos[2],retrato?13.5:10.5,k1),retrato?12:9.8,k2);
  const altura=lerp(lerp(P0.pos[1],1.8,k1),retrato?1.05:1.15,k2);
  { const volta=Math.round(orb.az/(2*Math.PI))*2*Math.PI; orb.az-=volta; orb.azAlvo-=volta; }   // sempre volta pelo caminho mais curto
  if(!orb.arrastando&&!orb.dedos.size&&performance.now()-orb.ultimo>4000){ orb.azAlvo*=1-Math.min(1,dt*0.8); orb.altAlvo*=1-Math.min(1,dt*0.8); }
  orb.az+=(orb.azAlvo-orb.az)*Math.min(1,dt*6); orb.alt+=(orb.altAlvo-orb.alt)*Math.min(1,dt*6); orb.zoom+=(orb.zoomAlvo-orb.zoom)*Math.min(1,dt*7);
  const vel=Math.min(1,v/75);
  const az=lerp(0,-2.28,k2)+orb.az+Math.sin(relogio*0.11)*0.035*k2;
  camAlvo.set(0,lerp(lerp(P0.alvo[1],0.75,k1),retrato?1.6:0.85,k2),lerp(lerp(P0.alvo[2],0.6,k1),retrato?-0.75:0.15,k2));
  camera.position.set(Math.sin(az)*R,altura+orb.alt*R*0.8,Math.cos(az)*R);
  camera.position.sub(camAlvo).multiplyScalar(orb.zoom).add(camAlvo);
  camera.position.y=Math.max(camera.position.y,dunaMax(camera.position.x,camera.position.z)+0.35);   // nunca entra nas dunas
  camAlvo.lerp(CENTRO_CARRO,(1-THREE.MathUtils.smoothstep(orb.zoom,ZOOM_MIN,1))*0.7);                       // de perto, mira o carro
  // balanco da camera em velocidade: lento e pequeno (antes era uma vibracao de ~5 por segundo que fazia o carro tremer na tela)
  const sh=vel*vel*0.011+(carro.ligado?0.0012*k1:0);
  camera.position.x+=(Math.sin(relogio*5.3)*0.65+Math.sin(relogio*8.9+0.7)*0.35)*sh;
  camera.position.y+=(Math.sin(relogio*4.1+1.1)*0.65+Math.sin(relogio*7.7+2.3)*0.35)*sh*0.7;
  camera.lookAt(camAlvo);
  atualizarFov(vel*0.22);
  ceu.position.copy(camera.position);

  // painel e topo aparecem no fim da volta
  if(carro.ligado&&tp>4.8&&!topoMostrado){ topoMostrado=true; document.querySelector('header').classList.remove('some'); $('credito').classList.remove('some'); }
  if(carro.ligado&&tp>5.6&&!hudMostrado){ hudMostrado=true; for(const id of ['base','dica']) $(id).classList.remove('some'); }
  if(hudMostrado){
    painel.atualizar(v*3.6,carro.rpm,carro.boost,carro.marcha,carro.ligado,carro.limite,dt);
    const g=carro.marcha===0?'N':String(carro.marcha), av=carro.aviso||'';
    if(marchaVista!==g) $('marchaToque').textContent=marchaVista=g;
    if(avisoVisto!==av) $('aviso').textContent=avisoVisto=av;
  }
}
// pronto: coloca a camera na pose da entrada, compila os shaders e desenha um quadro (sem engasgo na hora de ligar)
atualizar(0);
// compila os shaders para a imagem da cena (alvoCena), que e onde a cena e desenhada: compilar para a tela gera outra
// versao de cada shader (com tom e cor de saida), que nao seria usada, e a de verdade ainda teria de ser compilada no 1o quadro
// brilhos somados (feixes, neve, halos das lanternas) nao mexem no alfa da imagem da cena: o alfa marca a pintura (marcarPintura)
cena.traverse(o=>{ for(const m of [].concat(o.material||[])) if(m.blending===THREE.AdditiveBlending){
  m.blending=THREE.CustomBlending; m.blendSrc=THREE.SrcAlphaFactor; m.blendDst=THREE.OneFactor; m.blendSrcAlpha=THREE.ZeroFactor; m.blendDstAlpha=THREE.OneFactor; } });
try{ renderer.setRenderTarget(alvoCena); const compilando=renderer.compileAsync(cena,camera); renderer.setRenderTarget(null); await compilando; }catch(e){ console.warn(e); }
Lant.progresso(0.95); composer.render(0); Lant.progresso(1);
Lant.pronto.then(()=>{ if(estado==='carregando') estado='espera'; });
requestAnimationFrame(quadro);
window.__pular=(seg,passo=1/60)=>{ for(let t=0;t<seg;t+=passo) atualizar(passo,true); }; // testes: avanca o tempo sem desenhar
window.__camera=camera; window.__render=()=>composer.render(0); window.__carro3d=carro3d; window.__orb=orb; window.__THREE=THREE; window.__cena=cena; window.__partes={feixes,nevoa,poeira,neve,spots,ventoRas,chao}; window.__reflexoCarro=reflexoCarro; window.__renderer=renderer; window.__reflexo=c=>{ reflexoDoAmbiente({...REFLEXO,...c}); }; window.__pintura=pintura; window.__corTeste=(id,c)=>{ Object.assign(CORES[id],c); pintura.escolher(id,true); };
// ?diag no endereco: mostra quadros/s, atualizacoes de som/s e o atraso da saida de audio deste aparelho
if(/[?&]diag\b/.test(location.search)){ const d=document.createElement('div');
  d.style.cssText='position:fixed;left:8px;top:40%;z-index:9;font:11px/1.5 ui-monospace,Menlo,monospace;color:#bfe;background:rgba(0,0,0,.65);padding:6px 9px;white-space:pre;pointer-events:none';
  document.body.appendChild(d);
  setInterval(()=>{ const c=som.ctx, ms=x=>x==null||isNaN(x)?'?':Math.round(x*1000);
    d.textContent=`quadros/s ${diag.q}\nsom/s ${diag.f}\nsaida de audio ${c?ms(c.baseLatency)+' + '+ms(c.outputLatency)+' ms':'-'}\n${c?c.sampleRate+' Hz · '+c.state:''}\nresolucao ${PR.toFixed(2)}`; diag.q=0; diag.f=0; },1000); }
window.__estado=()=>({estado,tp:tPegou<0?-1:+(relogio-tPegou).toFixed(2),v:carro.v*3.6,rpm:carro.rpm,marcha:carro.marcha,farol,travel});
