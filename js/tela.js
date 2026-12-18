// Celular sempre em pe: se o telefone deitar, a pagina gira junto e continua na vertical (como um app travado em retrato).
// O Safari do iPhone nao deixa o site travar a orientacao, entao o #app e girado com CSS para ficar em pe em relacao ao aparelho.
// So em celular (tela de toque pequena); computador e tablet ficam como estao.
// Tela.w / Tela.h: tamanho do app (em pe). Tela.ponto(x,y): coordenadas de um toque (clientX/Y) no app.
(function(){
  const app=document.getElementById('app'), raiz=document.documentElement;
  const celular=matchMedia('(pointer: coarse)').matches&&Math.min(screen.width,screen.height)<600;
  const T=window.Tela={w:innerWidth,h:innerHeight,giro:0,
    ponto(x,y){ return T.giro===-90?{x:T.w-y,y:x}:T.giro===90?{x:y,y:T.h-x}:{x,y}; }};
  function angulo(){ // 90: celular deitado com o topo para a esquerda (girou no sentido anti-horario); 270: topo para a direita
    if(typeof window.orientation==='number') return (window.orientation+360)%360;
    return screen.orientation&&typeof screen.orientation.angle==='number'?screen.orientation.angle:90;
  }
  function atualizar(){
    const Wl=innerWidth, Hl=innerHeight, deitado=celular&&Wl>Hl, antes=T.w+'x'+T.h+':'+T.giro;
    if(deitado){
      T.giro=angulo()===270?90:-90; T.w=Hl; T.h=Wl;
      app.style.cssText=`position:fixed;left:0;top:0;width:${Hl}px;height:${Wl}px;transform-origin:0 0;`+
        (T.giro===-90?`transform:translate(0,${Hl}px) rotate(-90deg);`:`transform:translate(${Wl}px,0) rotate(90deg);`);
    } else { T.giro=0; T.w=Wl; T.h=Hl; app.style.cssText='position:fixed;inset:0;'; }
    raiz.classList.toggle('girado',T.giro!==0); raiz.classList.toggle('gira-esq',T.giro===-90); raiz.classList.toggle('gira-dir',T.giro===90);
    raiz.style.setProperty('--vw',T.w/100+'px');
    return antes!==T.w+'x'+T.h+':'+T.giro;
  }
  addEventListener('resize',atualizar); // registrado antes dos outros: quando eles medem, Tela ja esta certo
  const conferir=()=>{ if(atualizar()) dispatchEvent(new Event('resize')); };   // no iPhone o tamanho as vezes chega atrasado
  addEventListener('orientationchange',()=>{ setTimeout(conferir,120); setTimeout(conferir,500); });
  if(screen.orientation&&screen.orientation.addEventListener) screen.orientation.addEventListener('change',()=>setTimeout(conferir,120));
  atualizar();
})();
