// Som: o motor RB26 (v28, mesmo do app rb26-som-motor) num AudioWorklet + vento da nevoa.
// Os arquivos em som/ sao scripts classicos que deixam EngineDSP, RB26, Carro etc. no escopo global.
/* global bqNew, bqSet, bqPeak, bqRun, EngineDSP, RB26, irEstereo, RB26_ESTEREO */

function codigoWorklet(){
  const partes=[bqNew,bqSet,bqPeak,bqRun].map(f=>f.toString());
  partes.push(EngineDSP.toString(),'const RB26='+JSON.stringify(RB26)+';',`
  class RB26Proc extends AudioWorkletProcessor{
    constructor(){super();this.d=new EngineDSP(sampleRate,RB26);
      this.port.onmessage=e=>{const m=e.data;if(m.set)this.d.set(m.set);if(m.bov)this.d.bovTrig(m.bov);if(m.bovCut)this.d.bovCut();if(m.arranque)this.d.arranque();if(m.pararPartida)this.d.pararPartida();};}
    process(inp,out){const o=out[0][0];this.d.process(o,o.length);for(let c=1;c<out[0].length;c++)out[0][c].set(o);return true;}
  }
  registerProcessor('rb26',RB26Proc);`);
  return 'data:application/javascript;base64,'+btoa(unescape(encodeURIComponent(partes.join('\n'))));
}

export class Som{
  constructor(){ this.ctx=null; this.no=null; this.mudo=false; this.mestre=null; this.vento=null; this.ventoF=null; this.ventoLp=null; this.pronto=null; this.liberado=false; }
  // Monta tudo antes do clique, enquanto a pagina carrega, com o volume geral em zero. Se o navegador ja deixar o audio
  // rodar (no computador, em sites ja visitados), ele fica rodando em silencio: a saida de som ja esta acordada e o
  // clique so abre o volume. Antes isso tudo era feito no clique, e no computador o som da partida chegava atrasado.
  preparar(){
    if(this.pronto) return this.pronto;
    try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch(e){} // iPhone: toca mesmo no modo silencioso
    const ctx=this.ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    this.pronto=(async()=>{
      await ctx.audioWorklet.addModule(codigoWorklet());
      const no=new AudioWorkletNode(ctx,'rb26',{outputChannelCount:[2]});
      this.mestre=new GainNode(ctx,{gain:0}); // fechado ate o clique (abrir)
      const vol=new GainNode(ctx,{gain:0.7}), seco=new GainNode(ctx), molhado=new GainNode(ctx), conv=ctx.createConvolver(); conv.normalize=false;
      const op=RB26_ESTEREO.natural, [L,R]=irEstereo(ctx.sampleRate,op), b=ctx.createBuffer(2,L.length,ctx.sampleRate);
      b.getChannelData(0).set(L); b.getChannelData(1).set(R); conv.buffer=b; seco.gain.value=op.seco; molhado.gain.value=op.molhado;
      no.connect(seco).connect(vol); no.connect(conv).connect(molhado).connect(vol); vol.connect(this.mestre).connect(ctx.destination);
      this.criarVento(); this.no=no;
      if(this.liberado) this.abrir();
    })();
    this.pronto.catch(e=>console.error(e));
    return this.pronto;
  }
  // no clique, tudo na hora (sem esperar nada): da o play dentro do gesto (o iPhone exige) e abre o volume
  iniciar(){
    this.preparar(); this.liberado=true;
    this.ctx.resume().catch(e=>console.error(e));
    if(this.mestre) this.abrir();
  }
  garantir(){ // rede de seguranca: se o play nao pegou ao apertar o mouse, tenta de novo no clique (ao soltar)
    if(this.liberado&&this.ctx&&this.ctx.state!=='running') this.ctx.resume().catch(()=>{});
  }
  abrir(){ // abre o volume geral e o vento sobe devagar a partir de agora
    const t=this.ctx.currentTime;
    this.mestre.gain.cancelScheduledValues(t); this.mestre.gain.setValueAtTime(this.mudo?0:1,t);
    this.vento.gain.cancelScheduledValues(t); this.vento.gain.setValueAtTime(0,t); this.vento.gain.linearRampToValueAtTime(0.05,t+2.5);
  }
  criarVento(){ // vento: ruido rosa em estereo, grave e baixinho (antes chiava por cima da marcha lenta); sobe um pouco com a velocidade
    const ctx=this.ctx, n=ctx.sampleRate*6, buf=ctx.createBuffer(2,n,ctx.sampleRate);
    for(let c=0;c<2;c++){ const d=buf.getChannelData(c); let b0=0,b1=0,b2=0;
      for(let i=0;i<n;i++){ const w=Math.random()*2-1; b0=.997*b0+w*.029; b1=.985*b1+w*.032; b2=.95*b2+w*.048; d[i]=(b0+b1+b2)*.6; }
      const f=2048; for(let i=0;i<f;i++){ const a=i/f; d[i]=d[i]*a+d[n-f+i]*(1-a); } } // emenda sem estalo
    const src=new AudioBufferSourceNode(ctx,{buffer:buf,loop:true});
    this.ventoF=new BiquadFilterNode(ctx,{type:'bandpass',frequency:260,Q:0.7});
    const lp=this.ventoLp=new BiquadFilterNode(ctx,{type:'lowpass',frequency:750});
    this.vento=new GainNode(ctx,{gain:0});
    src.connect(this.ventoF).connect(lp).connect(this.vento).connect(this.mestre); src.start();
  }
  enviar(carro){ // estado do motor e eventos (partida, espirro) para o som; tambem chamado direto na partida, sem esperar o quadro
    if(!this.no||!this.liberado){ if(carro.eventos.length>20) carro.eventos.length=0; return; } // antes do clique o som esta pausado: nao acumula mensagens
    this.no.port.postMessage({set:carro.som()});
    while(carro.eventos.length) this.no.port.postMessage(carro.eventos.shift());
  }
  quadro(carro,tempo){ // chamado a cada quadro
    this.enviar(carro); if(!this.no||!this.liberado) return;
    if(this.ventoF){ const v=carro.v*3.6, t=this.ctx.currentTime; // o vento sobe com a velocidade e "respira"
      this.ventoF.frequency.setTargetAtTime(260+35*Math.sin(tempo*0.37)+25*Math.sin(tempo*0.91)+v*1.2,t,0.3);
      this.ventoLp.frequency.setTargetAtTime(750+v*1.6,t,0.3);
      this.vento.gain.setTargetAtTime(0.05+0.015*Math.sin(tempo*0.23)+Math.min(0.2,v/1000),t,0.4); }
  }
  alternarMudo(){ this.mudo=!this.mudo; if(this.mestre&&this.liberado) this.mestre.gain.setTargetAtTime(this.mudo?0:1,this.ctx.currentTime,0.05); return this.mudo; }
  pausar(p){ if(this.ctx) (p?this.ctx.suspend():this.ctx.resume()).catch(()=>{}); } // antes do clique o volume continua fechado
}
