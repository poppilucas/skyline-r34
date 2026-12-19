// Personalizacao: cor do carro. Cada preset e um jeito de pintura (cor, quanto a base brilha, verniz).
// O site continua em preto e branco; so a pintura mostra a cor (como as lanternas mostram o vermelho):
// a pintura marca seus pixels na imagem da cena e o tratamento final deixa a cor passar ali (ver marcarPintura).
import * as THREE from 'three';

export const CORES={
  bayside:{nome:'Bayside Blue', amostra:'#2a5fbd', cor:0x245cb8, metalness:0.2, roughness:0.38, specularIntensity:0.5, clearcoat:0.9, clearcoatRoughness:0.08, sat:1}, // o azul do R34 GT-R (TV2)
  prata:  {nome:'Z-Tune Silver', amostra:'#b4b8bc', cor:0x9ea3a8, metalness:0.45, roughness:0.34, specularIntensity:0.5, clearcoat:0.9, clearcoatRoughness:0.08, sat:0}, // o prata do Nismo Z-Tune
  preto:  {nome:'Preto',    amostra:'#0c0c0e', cor:0x040405, metalness:0,    roughness:0.45, specularIntensity:0.08, clearcoat:0.9, clearcoatRoughness:0.08, sat:0}, // o preto de antes, sem mudar nada
};
export const COR_PADRAO='bayside';
const CHAVE='r34.cor';
const NUM=['metalness','roughness','specularIntensity','clearcoat','clearcoatRoughness'];

export function criarPintura(material,uniSat,inicial){ // inicial: comeca nessa cor sem guardar (a previa ?ztune abre em prata)
  const guardada=(()=>{ try{ return localStorage.getItem(CHAVE); }catch(e){ return null; } })();
  let atual=CORES[inicial]?inicial:CORES[guardada]?guardada:COR_PADRAO, de=null, para=null, t=1;
  const corDe=new THREE.Color(), corPara=new THREE.Color();
  const foto=()=>{ const o={cor:material.color.clone(),sat:uniSat.value}; for(const k of NUM) o[k]=material[k]; return o; };
  const aplicar=p=>{ material.color.setHex(p.cor); for(const k of NUM) material[k]=p[k]; uniSat.value=p.sat; };
  aplicar(CORES[atual]);
  const api={
    get atual(){ return atual; },
    escolher(id,instantaneo=false){ if(!CORES[id]) return; atual=id; try{ localStorage.setItem(CHAVE,id); }catch(e){}
      if(instantaneo){ aplicar(CORES[id]); t=1; return; }
      de=foto(); para=CORES[id]; corDe.copy(de.cor); corPara.setHex(para.cor); t=0; },
    trocarMaterial(m){ material=m; aplicar(t<1&&para?para:CORES[atual]); t=1; }, // outra versao do carro: a mesma cor no material novo
    // troca suave (meio segundo), chamado a cada quadro
    passo(dt){ if(t>=1) return; t=Math.min(1,t+dt/0.55); const k=t*t*(3-2*t);
      material.color.copy(corDe).lerp(corPara,k); for(const n of NUM) material[n]=de[n]+(para[n]-de[n])*k; uniSat.value=de.sat+(para.sat-de.sat)*k; },
  };
  return api;
}

// Painel "Cor" no topo: o botao mostra a cor atual; abre a lista dos presets
export function painelCores(pintura){
  const botao=document.getElementById('corBtn'), painel=document.getElementById('cores'), amostra=document.getElementById('corAmostra');
  const marcar=()=>{ amostra.style.background=CORES[pintura.atual].amostra;
    for(const b of painel.querySelectorAll('button')) b.classList.toggle('escolhida',b.dataset.cor===pintura.atual); };
  for(const [id,p] of Object.entries(CORES)){
    const b=document.createElement('button'); b.dataset.cor=id; b.innerHTML=`<i style="background:${p.amostra}"></i>${p.nome}`;
    b.addEventListener('click',e=>{ e.stopPropagation(); pintura.escolher(id); marcar(); b.blur(); });
    painel.appendChild(b); }
  const abrir=v=>{ painel.classList.toggle('aberto',v); botao.classList.toggle('aberto',v); botao.setAttribute('aria-expanded',v); };
  botao.addEventListener('click',e=>{ e.stopPropagation(); abrir(!painel.classList.contains('aberto')); botao.blur(); });
  document.addEventListener('pointerdown',e=>{ if(!painel.contains(e.target)&&e.target!==botao&&!botao.contains(e.target)) abrir(false); });
  marcar();
}
