// Fisica basica do R34 para testes do som: motor, embreagem automatica, cambio de 6 marchas, freio.
// Sem dependencias: pode ser usada no navegador e em testes.
class Carro{
  constructor(){
    this.marchas=[3.827,2.360,1.685,1.312,1.000,0.793]; this.dif=3.545; this.raio=0.325; this.massa=1560;
    this.Ieng=0.45; this.ef=0.85; this.limite=7900; this.lenta=1000;
    this.ligado=false; this.partida=0; this.rpm=0; this.v=0; this.marcha=0; this.boost=0;
    this.troca=0; this.trocaDur=0.32; this.sinc=0; this.corte=false; this.thrEf=0; this.carga=0;
    this.embreagem='aberta'; this.eventos=[]; this.aviso=''; this.acelAnt=0; this.bovEspera=0;
    this.cargaTroca=0.55; this.quedaTroca=0.05; // som durante a troca com o pe no fundo: o ronco continua (como no filme)
    // espirro curto x longo: se o pe volta enquanto o espirro toca (troca rapida), a valvula fecha e o espirro e cortado
    this.reducao=false; this.blip=0.35; this.blipAtivo=0; this.pedal=0; // reducao: acelerada rapida durante a troca para casar o giro ("vrum")
    // partida (v26, versao 1): o arranque vem de uma amostra (motor de partida + primeiras explosoes); quando pega, o motor sobe
    // rapido com carga (o "estrondo") e assenta na lenta. null nos dois = partida antiga (versao 2).
    this.amostraPartida=null; // {pegou: s ate pegar, rpmPega: giro na hora que pega}
    this.estrondo=null;       // {pico: rpm, subida: s, carga, tau: s da descida, dur: s ate a lenta assumir}
    this.angPartida=0; this.pegada=null; this.cargaPegada=0; this.rpm0=0;
    this.espT=-1; this.espCortado=false; this.espMin=0.15; this.espDur=0.5; this.espCorteAntes=0.04;
    // espirro so depois do assovio da turbina (site): nivel do assovio calculado igual ao do sintetizador (perfil asR0..asB1);
    // espAssovioMin: nivel minimo (0..1) que o assovio precisa ter alcancado para a valvula espirrar (0 = desligado)
    this.perfil=null; this.assovio=0; this.assovioPico=0; this.espAssovioMin=0;
  }
  torque(rpm){ // curva do RB26 (Nm) sem turbo; o turbo multiplica
    const p=[[0,150],[1000,250],[2000,320],[3000,370],[4500,420],[6000,400],[7000,370],[8000,320]];
    for(let i=1;i<p.length;i++) if(rpm<=p[i][0]){const a=p[i-1],b=p[i];return a[1]+(b[1]-a[1])*(rpm-a[0])/(b[0]-a[0]);}
    return 320;
  }
  atrito(rpm){return 40+0.02*rpm;}                   // perdas com o pe fora (freio-motor)
  relacao(m){return this.marchas[m-1]*this.dif;}
  rpmRoda(m){return m>0? this.v/this.raio*this.relacao(m)*60/(2*Math.PI) : 0;}
  ligar(){ if(!this.ligado&&this.partida<=0){ const A=this.amostraPartida; this.partida=A?A.pegou:1.0; this.angPartida=0; if(A) this.eventos.push({arranque:1}); } }
  desligar(){ if(this.partida>0&&this.amostraPartida){ this.eventos.push({pararPartida:1}); this.rpm=0; } this.ligado=false; this.partida=0; this.pegada=null; }
  subir(){ if(this.marcha<6) this.trocar(this.marcha+1); }
  reduzir(){
    if(this.marcha>1){
      const r=this.v/this.raio*this.relacao(this.marcha-1)*60/(2*Math.PI);
      if(r>this.limite){this.aviso='Giro alto para reduzir'; this.avisoT=2; return;}
      this.trocar(this.marcha-1);
    } else if(this.marcha===1) this.trocar(0);
  }
  neutro(){ this.trocar(0); }
  trocar(m){
    if(m===this.marcha) return;
    if(this.marcha>0) this.espirro(); // espirro na troca de marcha (curto se o pe estiver no fundo)
    this.reducao=m>0&&m<this.marcha&&this.v>2;
    this.marcha=m; this.troca=m>0?this.trocaDur:0; this.embreagem='aberta'; this.aviso='';
  }
  espirro(){ // valvula de alivio: so com turbo cheio, e no maximo um por vez. curto: pe no fundo (troca rapida; usado na versao 2)
    if(this.boost>0.3 && this.rpm>=(this.espRpmMin||0) && this.bovEspera<=0 // espRpmMin (v28): sem espirro em giro baixo
       && (!this.espAssovioMin || this.assovioPico>=this.espAssovioMin)){ // sem assovio da turbina, sem espirro
      this.eventos.push({bov:Math.min(1.2,this.boost*1.2), curto:(this.pedal||0)>0.5?1:0}); this.bovEspera=0.6; this.espT=0; this.espCortado=false; }
  }
  passo(dt,ent){ // ent: {acel:0..1, freio:0..1}
    const acel=ent.acel||0, freio=ent.freio||0, w2rpm=60/(2*Math.PI);
    this.pedal=acel;
    if(this.bovEspera>0) this.bovEspera-=dt;
    if(this.espT>=0){ this.espT+=dt;
      if(this.espT>this.espDur) this.espT=-1;
      else if(!this.espCortado && acel>0.5 && this.espT>=this.espMin && this.troca<=this.espCorteAntes){ this.eventos.push({bovCut:1}); this.espCortado=true; } }
    // tirou o pe do acelerador com turbo cheio (em marcha): tambem da o "tiu"
    if(this.acelAnt>0.5 && acel<0.2 && this.marcha>0 && this.troca<=0) this.espirro();
    this.acelAnt=acel;
    if(this.avisoT>0){this.avisoT-=dt; if(this.avisoT<=0)this.aviso='';}
    // partida
    if(this.partida>0){ this.partida-=dt; const A=this.amostraPartida;
      if(A){ this.angPartida+=Math.max(30,this.rpm)/60*dt; // arranque a ~230 rpm, que cai um pouco a cada compressao (3 por volta)
        this.rpm=230*Math.min(1,(A.pegou-this.partida)/0.12)*(1-0.3*Math.pow(Math.max(0,Math.sin(Math.PI*3*this.angPartida)),4)); }
      else this.rpm=220+30*Math.sin(performance.now()/25);
      if(this.partida<=0){ this.ligado=true;
        if(this.estrondo){ this.pegada=0; this.rpm0=Math.max(this.rpm,(A&&A.rpmPega)||0); } else this.rpm=1700; } }
    // acelerador efetivo: corte na troca, corte de giro, controle de marcha lenta
    if(this.rpm>this.limite) this.corte=true; else if(this.rpm<this.limite-200) this.corte=false;
    let thr=this.ligado&&this.troca<=0&&!this.corte? acel:0;
    if(this.blip&&this.ligado&&this.troca>0&&this.reducao&&!this.corte){ // reducao: acelera sozinho ate o giro da marcha de baixo
      const alvo=this.rpmRoda(this.marcha); if(this.rpm<alvo-80){ thr=Math.max(thr,Math.min(1,this.blip+(alvo-this.rpm)/2500)); this.blipAtivo=0.06; } }
    if(this.blipAtivo>0) this.blipAtivo-=dt;
    const lentaCtl=this.ligado? Math.max(0,Math.min(0.35,(this.lenta-this.rpm)/300)):0;
    thr=Math.max(thr,lentaCtl);
    this.thrEf=thr;
    const Tm=this.ligado? this.torque(this.rpm)*(1+0.9*this.boost):0;
    const Tmotor=Tm*thr-this.atrito(this.rpm)*(1-thr);
    // forcas no carro
    const vv=this.v, arrasto=0.5*1.2*0.75*vv*vv, rol=vv>0.05?0.015*this.massa*9.81:0, fr=freio*this.massa*9.0*(vv>0.05?1:0);
    const m=this.marcha, rr=m>0?this.rpmRoda(m):0;
    if(this.troca>0){ this.troca-=dt;
      if(this.troca<=0&&m>0&&rr>=1000){ this.embreagem='fechada'; this.sinc=0.15; } } // engata casando o giro
    let Froda=0;
    if(m===0||this.troca>0){ this.embreagem='aberta'; }
    else if(this.embreagem!=='fechada'){
      // embreagem automatica na saida: patina enquanto acelera e fecha quando o giro bate com a roda
      this.embreagem=acel>0.05?'patinando':'aberta';
      if(this.embreagem==='patinando'&&rr>=this.rpm-60){ this.embreagem='fechada'; this.sinc=0.12; }
      if(this.embreagem==='aberta'&&rr>=1100&&rr>=this.rpm-60){ this.embreagem='fechada'; this.sinc=0.15; }
    } else if(rr<900&&acel<0.05){ this.embreagem='aberta'; }  // evita morrer o motor
    if(this.embreagem==='fechada'){
      const G=this.relacao(m)/this.raio, mEf=this.massa+0.3*G*G;
      Froda=Math.min(Tmotor*G*this.ef, this.massa*9.81*1.05);
      const a=(Froda-arrasto-rol-fr)/mEf; this.v=Math.max(0,this.v+a*dt);
      const alvo=this.rpmRoda(m);
      if(this.sinc>0){ this.sinc-=dt; this.rpm+=(alvo-this.rpm)*Math.min(1,dt/0.05); } else this.rpm=alvo;
    } else {
      let Tcarga=0;
      if(this.embreagem==='patinando'){ // embreagem passa torque ao carro enquanto o motor segura o giro
        // na saida o motor sobe para ~3800 rpm (pe no fundo) e a embreagem patina segurando esse giro
        const G=this.relacao(m)/this.raio, alvoSaida=2300+1600*acel;
        const Tcl=Math.max(0,Math.min(650,(this.rpm-alvoSaida+800)*0.5));
        Froda=Math.min(Tcl*G*this.ef, this.massa*9.81*1.05); Tcarga=Tcl;
      }
      const a=(Froda-arrasto-rol-fr)/this.massa; this.v=Math.max(0,this.v+a*dt);
      if(this.partida<=0){ const dw=(Tmotor-Tcarga)/this.Ieng*dt; this.rpm=Math.max(0,this.rpm+dw*w2rpm); }
    }
    if(!this.ligado&&this.partida<=0) this.rpm=Math.max(0,this.rpm-this.rpm*3*dt-200*dt);
    if(this.pegada!==null){ // "pegou": sobe rapido com carga (estrondo) e assenta na lenta; o acelerador assume se for pisado
      const E=this.estrondo; this.pegada+=dt; const t=this.pegada;
      if(!this.ligado||acel>0.05||(m>0&&this.embreagem!=='aberta')) this.pegada=null;
      else { if(t<E.subida){ const u=t/E.subida; this.rpm=this.rpm0+(E.pico-this.rpm0)*(1-(1-u)*(1-u)); this.cargaPegada=E.carga; }
             else { const v=t-E.subida, w=Math.min(1,Math.max(0,(E.dur-t)/(E.dur-E.subida-0.25))); // no fim a fisica da lenta assume aos poucos
                    this.rpm=w*(this.lenta+(E.pico-this.lenta)*Math.exp(-v/E.tau))+(1-w)*this.rpm; this.cargaPegada=0.18+(E.carga-0.18)*Math.exp(-v/0.07); }
             if(t>=E.dur) this.pegada=null; } }
    // turbo: so enche com carga de verdade (em marcha)
    const comCarga=this.embreagem!=='aberta'?1:0.15;
    const alvoB=thr*comCarga*Math.max(0,Math.min(1,(this.rpm-2200)/2600));
    this.boost+=(alvoB-this.boost)*Math.min(1,dt/(alvoB>this.boost?0.5:0.12));
    // carga que vai para o som
    this.carga=this.corte?0:(this.ligado? Math.max(thr, (acel<0.05&&this.rpm<1300)?0.18:0) : 0.03);
    if(this.pegada!==null) this.carga=Math.max(this.carga,this.cargaPegada);
    if(this.blipAtivo>0&&this.ligado) this.carga=Math.max(this.carga,this.blipSom||1); // o "vrum" da reducao soa com forca total
    // troca com o pe no fundo: o motor nao fica mudo; so uma queda curta no instante do "tsiu"
    if(this.ligado&&this.troca>0&&m>0&&acel>0.5) this.carga=(this.trocaDur-this.troca)<this.quedaTroca?0.05:this.cargaTroca;
    // assovio da turbina (mesma conta do sintetizador): sobe com o giro e a pressao, so com carga
    { const P=this.perfil||{}, sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x), r0=P.asR0||4000, r1=P.asR1||7300, xr=Math.min(1,Math.max(0,(this.rpm-r0)/(r1-r0)));
      const b0=P.asB0!=null?P.asB0:0.3, b1=P.asB1||0.9;
      const g=sm(Math.min(1,(this.rpm-r0)/((P.asIn||0.2)*(r1-r0))))*Math.pow(10,-(P.asDb||12)*(1-xr)/20)*sm((this.boost-b0)/(b1-b0))*Math.min(1,this.carga*1.25);
      this.assovio+=(g-this.assovio)*(1-Math.exp(-dt/(g>this.assovio?(P.asAtk||0.12):(P.asRel||0.04))));
      this.assovioPico=Math.max(this.assovio,this.assovioPico*Math.exp(-dt/0.35)); }
  }
  som(){ return {rpm:this.rpm, load:this.carga, boost:this.boost, speed:this.v*3.6, starter:(this.partida>0&&!this.amostraPartida)?1:0, master:(this.amostraPartida&&this.partida>0)?0:((this.ligado||this.partida>0||this.rpm>150)?1:0), ov:this.freioMotor()?1:0}; }
  // freio-motor: pe fora com o carro engatado (ou reduzindo) -> o motor "berra" enquanto o giro cai.
  // Em ponto morto e na troca para cima com o pe fora o motor gira solto, como na v20.
  freioMotor(){ return this.ligado&&(this.pedal||0)<0.2&&this.marcha>0&&(this.embreagem==='fechada'||(this.reducao&&this.troca>0)); }
}
if(typeof module!=='undefined') module.exports=Carro;
