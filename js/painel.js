// Painel de instrumentos: uma releitura do quadro do R34 GT-R (conta-giros no centro ate 10 mil com a faixa vermelha
// a partir de 8 mil, pressao do turbo a esquerda, velocimetro a direita). Tudo em SVG, montado aqui.
// Dois jeitos: 'cheio' (os tres mostradores, computador e tablet deitado) e 'compacto' (so o conta-giros com a
// velocidade em numeros dentro, entre o cambio e os pedais no celular em pe)
const pol=(r,a)=>[100+r*Math.sin(a*Math.PI/180), 100-r*Math.cos(a*Math.PI/180)];
const f=n=>n.toFixed(2);
function arco(r,a0,a1){ const [x0,y0]=pol(r,a0), [x1,y1]=pol(r,a1); return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${f(x1)} ${f(y1)}`; }
const TXT='font-family="-apple-system,BlinkMacSystemFont,Helvetica Neue,Arial,sans-serif"', MONO='font-family="ui-monospace,SF Mono,Menlo,Consolas,monospace"';

// um mostrador desenhado num circulo de raio 100 em (100,100) e levado para (cx,cy) no raio R
function mostrador(o){
  const s=o.R/100, ang=v=>o.a0+(o.a1-o.a0)*(Math.min(o.max,Math.max(o.min,v))-o.min)/(o.max-o.min);
  let g=`<g transform="translate(${f(o.cx-100*s)} ${f(o.cy-100*s)}) scale(${f(s)})">`;
  g+=`<circle cx="100" cy="100" r="99.5" fill="url(#pnAro)"/><circle cx="100" cy="100" r="95" fill="url(#pnFundo)"/>`;
  g+=`<circle cx="100" cy="100" r="95" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="1.2"/>`;
  if(o.vermelho) g+=`<path class="pnZona" d="${arco(87,ang(o.vermelho[0]),ang(o.vermelho[1]))}" stroke="#a3312a" stroke-width="7" fill="none" opacity=".85"/>`;
  // tracos: maiores (com numero), do meio e menores
  const n=Math.round((o.max-o.min)/o.menor);
  for(let i=0;i<=n;i++){ const v=o.min+i*o.menor, a=ang(v), q=x=>Math.abs(x-Math.round(x))<1e-6;
    const maior=q((v-o.min)/o.maior), meio=!maior&&o.meio&&q((v-o.min)/o.meio);
    const L=maior?12:meio?8:5, w=maior?2.4:meio?1.6:1, ver=o.vermelho&&v>=o.vermelho[0]-1e-6;
    const [x0,y0]=pol(91,a), [x1,y1]=pol(91-L,a);
    g+=`<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" stroke="${ver?'#e0594d':maior||meio?'#e6e8ea':'#8b9095'}" stroke-width="${w}"/>`; }
  o.rotulos.forEach(v=>{ const [x,y]=pol(o.rRot||68,ang(v)), ver=o.vermelho&&v>=o.vermelho[0];
    g+=`<text x="${f(x)}" y="${f(y)}" ${TXT} font-size="${o.fonte||15}" font-weight="500" fill="${ver?'#e0594d':'#e6e8ea'}" text-anchor="middle" dominant-baseline="central">${o.fmt?o.fmt(v):v}</text>`; });
  if(o.titulo) g+=`<text x="100" y="${o.yTitulo||64}" ${TXT} font-size="${o.fTitulo||6.4}" letter-spacing=".6" fill="#7d8288" text-anchor="middle">${o.titulo}</text>`;
  g+=`<circle cx="100" cy="100" r="${o.rAnel||54}" fill="none" stroke="#e6e8ea" stroke-opacity=".07" stroke-width="1"/>`;   // anel fino por dentro dos numeros
  g+=o.dentro||'';
  // ponteiro (claro, ponta vermelha) e o eixo
  g+=`<g id="${o.id}" transform="rotate(${f(ang(o.min))} 100 100)"><path d="M101.9 106L100.75 ${o.ponta||17}L99.25 ${o.ponta||17}L98.1 106Z" fill="#000" fill-opacity=".35" transform="translate(1.2 1.6)"/>`
    +`<path d="M101.9 106L100.75 ${o.ponta||17}L99.25 ${o.ponta||17}L98.1 106Z" fill="#eceef0"/><path d="M99.25 ${o.ponta||17}L100.75 ${o.ponta||17}L101.1 ${(o.ponta||17)+15}L98.9 ${(o.ponta||17)+15}Z" fill="#d8453a"/></g>`;
  g+=`<circle cx="100" cy="100" r="8.5" fill="#17191c" stroke="#4d5258" stroke-width="1"/><circle cx="100" cy="100" r="2.6" fill="#9ca1a6"/>`;
  // brilho do vidro, bem leve
  g+=`<path d="M27 74A76 76 0 0 1 173 74A96 96 0 0 0 27 74Z" fill="#fff" fill-opacity=".035"/></g>`;
  return {svg:g, ang};
}

const DEFS=`<defs><linearGradient id="pnAro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6f75"/><stop offset=".45" stop-color="#2a2d31"/><stop offset=".8" stop-color="#16181a"/><stop offset="1" stop-color="#3b3f44"/></linearGradient>`
  +`<radialGradient id="pnFundo" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#1b1d20"/><stop offset="1" stop-color="#090a0b"/></radialGradient></defs>`;
const TACO={min:0,max:10,a0:-135,a1:135,maior:1,meio:0.5,menor:0.25,rotulos:[0,1,2,3,4,5,6,7,8,9,10],vermelho:[8,10],titulo:'×1000 r/min'};
const KMH='<text x="100" y="${Y}" '+TXT+' font-size="7.2" letter-spacing="1.2" fill="#7d8288" text-anchor="middle">km/h</text>';

export function criarPainel(el){
  let modo=null, P={}, boostS=0, ultimo={};
  function montar(m){ modo=m; let corpo='', vb;
    if(m==='compacto'){ vb='0 0 200 200';
      const t=mostrador({...TACO,id:'pnTaco',cx:100,cy:100,R:100,
        dentro:`<text id="pnVel" x="100" y="145" ${MONO} font-size="26" font-weight="300" fill="#eef0f2" text-anchor="middle">0</text>`+KMH.replace('${Y}','157.5')
          +`<path d="${arco(84,152,208)}" stroke="#2b2e32" stroke-width="3" fill="none" stroke-linecap="round"/>`
          +`<path id="pnTurbo" d="${arco(84,208,152).replace(/ 0 1 /,' 0 0 ')}" stroke="#c9cdd1" stroke-width="3" fill="none" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>`
          +`<text x="100" y="176.5" ${TXT} font-size="6.4" letter-spacing="1.3" fill="#7d8288" text-anchor="middle">TURBO</text>`});
      corpo=t.svg; P={aTaco:t.ang};
    } else { vb='0 0 520 232';
      const b=mostrador({id:'pnPress',cx:92,cy:132,R:74,min:-1,max:1,a0:-120,a1:120,maior:0.5,menor:0.1,rotulos:[-1,-0.5,0,0.5,1],
        fmt:v=>v===0?'0':(v>0?'+':'−')+String(Math.abs(v)).replace('0.','.'),fonte:15,rRot:66,titulo:'×100 kPa',yTitulo:147,fTitulo:9,rAnel:50,
        dentro:`<text x="100" y="163" ${TXT} font-size="9" letter-spacing="1.8" fill="#9a9fa4" text-anchor="middle">TURBO</text>`});
      const v=mostrador({id:'pnVelP',cx:428,cy:132,R:74,min:0,max:320,a0:-120,a1:120,maior:40,meio:20,menor:10,rotulos:[0,40,80,120,160,200,240,280,320],fonte:12,rRot:66,rAnel:50,
        dentro:`<text id="pnVel" x="100" y="147" ${MONO} font-size="23" font-weight="300" fill="#eef0f2" text-anchor="middle">0</text>`
          +`<text x="100" y="161" ${TXT} font-size="9" letter-spacing="1.4" fill="#7d8288" text-anchor="middle">km/h</text>`});
      const t=mostrador({...TACO,id:'pnTaco',cx:260,cy:116,R:114,
        dentro:`<rect x="86" y="126" width="28" height="23" rx="3.5" fill="#060708" stroke="#e6e8ea" stroke-opacity=".14"/>`
          +`<text id="pnMarcha" x="100" y="143.5" ${MONO} font-size="16" fill="#eef0f2" text-anchor="middle">N</text>`});
      corpo=b.svg+v.svg+t.svg; P={aTaco:t.ang, aPress:b.ang, aVel:v.ang};
    }
    el.setAttribute('viewBox',vb); el.dataset.modo=m; el.style.aspectRatio=vb.split(' ').slice(2).join('/'); el.innerHTML=DEFS+corpo;
    P.nTaco=el.querySelector('#pnTaco'); P.nPress=el.querySelector('#pnPress'); P.nVel=el.querySelector('#pnVelP');
    P.vel=el.querySelector('#pnVel'); P.marcha=el.querySelector('#pnMarcha'); P.turbo=el.querySelector('#pnTurbo'); P.zona=el.querySelector('.pnZona');
    ultimo={};
  }
  const rot=(n,a)=>n.setAttribute('transform',`rotate(${f(a)} 100 100)`);
  return {
    definirModo(m){ if(m!==modo) montar(m); },
    atualizar(kmh,rpm,boost,marcha,ligado,limite,dt){
      rot(P.nTaco,P.aTaco(rpm/1000));
      const k=Math.round(kmh); if(k!==ultimo.k){ ultimo.k=k; P.vel.textContent=k; }
      const g=marcha===0?'N':String(marcha); if(P.marcha&&g!==ultimo.g){ ultimo.g=g; P.marcha.textContent=g; }
      boostS+=(boost-boostS)*Math.min(1,(dt||0.016)*10);
      if(P.turbo) P.turbo.setAttribute('stroke-dasharray',`${f(boostS*100)} 100`);
      if(P.nPress) rot(P.nPress,P.aPress(ligado?-0.62+1.55*boostS:0));    // em lenta o coletor fica em vacuo
      if(P.nVel) rot(P.nVel,P.aVel(kmh));
      const corte=rpm>limite-350; if(corte!==ultimo.c){ ultimo.c=corte; P.zona.setAttribute('opacity',corte?'1':'.85'); P.zona.setAttribute('stroke',corte?'#d8453a':'#a3312a'); }
    },
  };
}
