// Entrada do site: as 4 lanternas redondas do R34 numa tela preta. Enquanto a pagina carrega, os aneis das lanternas
// vao se fechando (e a porcentagem); em 100% elas acendem de vez e aparece o botao de ligar o motor. Na partida a luz
// cai com o motor de arranque e volta forte quando o motor pega; ai a tela passa para a cena 3D, com a camera exatamente
// onde estas lanternas desenhadas estao (main.js usa a mesma pose, por Lanternas.pose).
// Script classico (sem modulo) para aparecer antes do three.js e do modelo chegarem.
(function(){
  'use strict';
  // lanternas na cena 3D, medidas no modelo (metros; carro na origem, traseira para +z): x, altura, z da lente, raio
  const LANT=[{x:-0.632,y:0.841,z:2.22,r:0.091},{x:-0.434,y:0.815,z:2.249,r:0.072},{x:0.434,y:0.815,z:2.249,r:0.072},{x:0.632,y:0.841,z:2.22,r:0.091}];
  const ALT=0.83, ZREF=2.22, LARGURA=1.444;
  function pose(aspecto){ // camera da abertura: atras do carro, na altura das lanternas, olhando reto (mesmo campo de visao do main.js)
    const hfov=aspecto<1?31:40, t=Math.tan(hfov*Math.PI/360), frac=aspecto<1?0.84:Math.min(0.5,0.32*aspecto);
    const dist=LARGURA/(2*frac*t);
    return {hfov,t,dist,pos:[0,ALT,ZREF+dist],alvo:[0,ALT,ZREF]};
  }

  const caixa=document.getElementById('entrada'), cv=document.getElementById('lanternas'), ctx=cv.getContext('2d');
  const pct=document.getElementById('pct'), botao=document.getElementById('ligar');
  let W=1,H=1,DPR=1,L=[];
  function layout(){
    DPR=Math.min(2,devicePixelRatio||1); W=window.Tela?Tela.w:innerWidth; H=window.Tela?Tela.h:innerHeight; cv.width=Math.round(W*DPR); cv.height=Math.round(H*DPR);
    const p=pose(W/H), zc=p.pos[2];
    L=LANT.map(l=>{ const s=W/(2*(zc-l.z)*p.t); return {x:W/2+l.x*s, y:H/2-(l.y-ALT)*s, r:l.r*s}; });
    const baixo=Math.max(...L.map(l=>l.y+l.r)), folga=Math.max(54,L[0].r*2.6);
    pct.style.top=(baixo+folga)+'px'; botao.style.top=(baixo+folga-16)+'px';
  }
  addEventListener('resize',layout); layout();

  // estado
  let prog=0, alvo=0, fase='carregando', tf=0, tensao=1, nivel=0, miolo=0, flash=0, ativo=true, parado=false, avisar;
  const t0=performance.now(); let antes=t0;
  const pronto=new Promise(r=>avisar=r);
  function passo(dt){
    tf+=dt; const t=(performance.now()-t0)/1000;
    let resp=1;
    if(fase==='carregando'){
      alvo=Math.max(alvo,0.12*(1-Math.exp(-t/1.6))); // enquanto o 3D nao avisa nada, sobe devagar sozinho
      prog=Math.min(alvo,prog+dt*Math.min(2.2,Math.max(0.4,(alvo-prog)*6))); // acompanha o carregamento de verdade, sem segurar
      pct.textContent=Math.floor(prog*100)+'%';
      miolo=0.12*prog; flash=0;
      if(prog>=0.9999){ fase='acendendo'; tf=0; pct.textContent='100%'; }
    }else if(fase==='acendendo'){ // acende como neon: pisca, cai e firma
      const seq=[[0,0.85],[0.05,0.12],[0.1,1.0],[0.15,0.35],[0.2,1.0]]; let v=0; for(const [a,b] of seq) if(tf>=a) v=b;
      miolo=v; flash=tf>=0.2?0.45*Math.exp(-(tf-0.2)*4.5):0;
      if(tf>0.1) pct.classList.add('apaga');
      if(tf>0.4){ fase='pronto'; tf=0; botao.classList.remove('some'); avisar(); }
    }else{
      miolo=1; flash=fase==='pronto'?0:flash*Math.exp(-dt*6);
      if(fase==='pronto') resp=1+0.035*Math.sin(tf*1.9); // respira de leve esperando o toque
    }
    nivel=(fase==='partida'?tensao:1)*resp;
  }

  function circ(x,y,r){ ctx.beginPath(); ctx.arc(x,y,Math.max(0.1,r),0,Math.PI*2); }
  function lanterna(l,arco,h,m){
    const {x,y,r}=l;
    // aro escuro (aparece de leve mesmo apagada)
    ctx.globalCompositeOperation='source-over';
    ctx.lineWidth=r*0.08; ctx.strokeStyle=`rgba(74,66,66,${0.2+0.25*Math.min(1,m)})`; circ(x,y,r*1.03); ctx.stroke();
    ctx.lineWidth=Math.max(0.6,r*0.02); ctx.strokeStyle='rgba(255,235,230,0.07)'; ctx.beginPath(); ctx.arc(x,y,r*1.07,Math.PI*1.05,Math.PI*1.55); ctx.stroke();
    ctx.globalCompositeOperation='lighter';
    // lente acesa
    if(m>0.002){ const g=ctx.createRadialGradient(x,y-r*0.12,0,x,y,r*0.98);
      g.addColorStop(0,`rgba(255,70,45,${Math.min(1,0.5*m)})`); g.addColorStop(0.5,`rgba(225,18,8,${Math.min(1,0.4*m)})`); g.addColorStop(1,`rgba(130,0,0,${Math.min(1,0.32*m)})`);
      ctx.fillStyle=g; circ(x,y,r*0.98); ctx.fill(); }
    // desenho da lente (aneis concentricos)
    ctx.lineWidth=Math.max(0.6,r*0.018); ctx.strokeStyle=`rgba(255,80,60,${Math.min(1,0.05+0.24*m)})`;
    for(const k of [0.2,0.38,0.56]){ circ(x,y,r*k); ctx.stroke(); }
    ctx.fillStyle=`rgba(255,150,130,${Math.min(1,0.03+0.3*m)})`; circ(x,y,r*0.08); ctx.fill();
    // brilho em volta
    const b=h*arco*0.5+m*0.5;
    if(b>0.002){ const g=ctx.createRadialGradient(x,y,r*0.4,x,y,r*3.4); g.addColorStop(0,`rgba(255,22,10,${Math.min(1,0.2*b)})`); g.addColorStop(1,'rgba(255,22,10,0)'); ctx.fillStyle=g; circ(x,y,r*3.4); ctx.fill(); }
    // o anel (halo) que vai se fechando
    if(arco>0.002){
      const a0=-Math.PI/2, a1=a0+arco*Math.PI*2, ra=r*0.86; ctx.lineCap='round';
      for(const [w,cor,al] of [[0.62,'255,14,6',0.07],[0.27,'255,24,10',0.22],[0.1,'255,52,32',0.8],[0.036,'255,206,190',0.85]]){
        ctx.lineWidth=r*w; ctx.strokeStyle=`rgba(${cor},${Math.min(1,al*h)})`; ctx.beginPath(); ctx.arc(x,y,ra,a0,a1); ctx.stroke(); }
      if(arco<1){ const px=x+Math.cos(a1)*ra, py=y+Math.sin(a1)*ra, g=ctx.createRadialGradient(px,py,0,px,py,r*0.6);
        g.addColorStop(0,'rgba(255,242,234,0.95)'); g.addColorStop(0.16,'rgba(255,95,62,0.55)'); g.addColorStop(1,'rgba(255,20,10,0)');
        ctx.fillStyle=g; circ(px,py,r*0.6); ctx.fill(); }
    }
  }
  function desenhar(){
    ctx.setTransform(DPR,0,0,DPR,0,0);
    ctx.globalCompositeOperation='source-over'; ctx.fillStyle='#000'; ctx.fillRect(0,0,W,H);
    const arco=fase==='carregando'?prog:1, h=(fase==='carregando'?0.75:1)*nivel+flash, m=miolo*nivel+flash;
    // vermelho no ar em volta das quatro
    const cx=W/2, cy=(L[0].y+L[1].y)/2, larg=(L[3].x-L[0].x)+L[0].r*2, g0=h*arco*0.45+m*0.55;
    ctx.globalCompositeOperation='lighter';
    if(g0>0.002){ ctx.save(); ctx.translate(cx,cy); ctx.scale(1,0.5); const g=ctx.createRadialGradient(0,0,0,0,0,larg);
      g.addColorStop(0,`rgba(150,6,4,${Math.min(1,0.2*g0)})`); g.addColorStop(1,'rgba(150,6,4,0)'); ctx.fillStyle=g; ctx.fillRect(-larg,-larg,larg*2,larg*2); ctx.restore(); }
    for(const l of L) lanterna(l,arco,h,m);
    // risco horizontal de luz quando acendem (some devagar)
    const fl=flash*1.4+0.05*m;
    if(fl>0.01){ ctx.save(); ctx.translate(cx,cy); ctx.scale(1,0.018); const g=ctx.createRadialGradient(0,0,0,0,0,W*0.55);
      g.addColorStop(0,`rgba(255,60,40,${Math.min(1,0.45*fl)})`); g.addColorStop(1,'rgba(255,30,20,0)'); ctx.fillStyle=g; ctx.fillRect(-W,-W,W*2,W*2); ctx.restore(); }
  }
  function quadro(agora){
    const dt=Math.min(0.05,(agora-antes)/1000); antes=agora;
    if(!parado) passo(dt);
    desenhar();
    if(ativo) requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
  addEventListener('error',e=>{ if(fase==='carregando') pct.textContent='não carregou · recarregue a página'; });

  window.Lanternas={
    LANT, ALT, pose, pronto,
    progresso(f){ alvo=Math.max(alvo,Math.min(1,f)); },     // 0..1, so sobe
    partida(){ fase='partida'; tf=0; botao.classList.add('some'); },
    tensao(v){ tensao=v; },                                   // brilho na partida (cai no arranque, sobe quando pega)
    nivel(){ return nivel+flash; },                          // para o 3D acender igual
    ativa(){ return ativo; },
    sumir(seg){ caixa.style.transitionDuration=seg+'s'; caixa.classList.add('saindo'); setTimeout(()=>{ ativo=false; caixa.style.display='none'; },seg*1000+80); },
    __parar(p){ parado=p; }, __passo(dt){ passo(dt); desenhar(); }, __prog(p){ prog=p; alvo=Math.max(alvo,p); }, // testes
  };
})();
