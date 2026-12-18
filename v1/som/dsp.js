// Motor RB26 (Skyline R34, turbo unico, escape HKS) - sintetizador procedural.
// Funciona ao vivo (AudioWorklet no navegador) e offline. Veja ../README.md
function bqNew(){return {b0:1,b1:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0};}
function bqSet(f,type,freq,Q,sr){
  if(freq>sr*0.45)freq=sr*0.45; if(freq<10)freq=10;
  var w=2*Math.PI*freq/sr,cs=Math.cos(w),sn=Math.sin(w),al=sn/(2*Q),a0=1+al,b0,b1,b2;
  if(type===0){b0=(1-cs)/2;b1=1-cs;b2=b0;} else if(type===1){b0=al;b1=0;b2=-al;} else {b0=(1+cs)/2;b1=-(1+cs);b2=b0;}
  f.b0=b0/a0;f.b1=b1/a0;f.b2=b2/a0;f.a1=-2*cs/a0;f.a2=(1-al)/a0;
}
function bqPeak(f,freq,Q,g,sr){
  var A=Math.pow(10,g/40),w=2*Math.PI*Math.min(freq,sr*0.45)/sr,cs=Math.cos(w),al=Math.sin(w)/(2*Q),a0=1+al/A;
  f.b0=(1+al*A)/a0;f.b1=-2*cs/a0;f.b2=(1-al*A)/a0;f.a1=-2*cs/a0;f.a2=(1-al/A)/a0;
}
function bqRun(f,x){var y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y;}
class EngineDSP{
  constructor(sr,P){
    this.sr=sr;this.isr=1/sr;this.P=Object.assign({},P);
    this.P.d1=Math.round(P.pipes[0]*sr/1000);this.P.d2=Math.round(P.pipes[1]*sr/1000);
    this.cur={rpm:0,load:0,boost:0,speed:0,starter:0,crackle:0,master:1,ov:0};this.tgt=Object.assign({},this.cur);
    const k=s=>1-Math.exp(-1/(s*sr));
    this.k={rpm:k(.012),load:k(.018),boost:k(.05),speed:k(.1),starter:k(.03),crackle:k(.05),master:k(.05),ov:k(.03)};
    this.theta=0;this.M=8191;this.b1=new Float32Array(8192);this.b2=new Float32Array(8192);this.wi=0;this.l1=0;this.l2=0;
    this.cg=new Float32Array(16).fill(1);this.lph=new Float32Array(16).fill(1);
    this.dcx=0;this.dcy=0;this.dcR=1-2*Math.PI*25/sr;
    this.muf=bqNew();this.bsF=bqNew();this.dryF=bqNew();this.inF=bqNew();this.hsF=bqNew();this.hsF3=bqNew();this.hsF2=bqNew();this.bvF=bqNew();this.bvF2=bqNew();this.wdF=bqNew();
    this.pop=0;this.popA=0;this.popD=Math.exp(-1/(.006*sr));
    this.bv2=0;this.bvT=9;this.bvS=0;this.chPh=0;this.chPh2=0;this.chPh3=0;this.twPh=0;this.vPh=0;this.sdPh=0;this.sdPh2=0;this.sdG=1;this.sdKill=Math.exp(-1/(0.2*sr));this.vF=bqNew();if(P.vAmp)bqSet(this.vF,1,P.vFc||900,P.vQ||0.8,sr);this.twEnv=0;this.twK=k(.03);this.bvLo=bqNew();this.bvLo2=bqNew();this.bvLo3=bqNew();this.bvLo4=bqNew();this.bvHi=bqNew();this.bov=0;this.bovA=0;this.bovD=Math.exp(-1/(P.bovTau*sr));this.bovK=k(.015);
    this.eqF=(P.eq||[]).map(e=>{const f=bqNew();bqPeak(f,e[0],e[1],e[2],sr);return f;});this.hpF=bqNew();if(P.hpF)bqSet(this.hpF,2,P.hpF,0.7,sr);
    this.wh=0;this.wh2=0;this.st=0;this.road=0;this.road2=0;
    this.esp=P.esp&&P.esp.b64?EngineDSP.b64i16(P.esp.b64,P.esp.pico||1):null;this.espRate=P.esp?(P.esp.sr||48000)/sr:1;this.espPos=1e9;this.espG=0;this.espCut=-1;
    // partida (v26): arranque gravado (motor de partida + primeiras explosoes); o motor sintetizado entra logo depois que pega
    this.pt=P.partida&&P.partida.b64?EngineDSP.b64i16(P.partida.b64,P.partida.pico||1):null;this.ptRate=P.partida?(P.partida.sr||48000)/sr:1;this.ptPos=1e9;this.ptT=-1;this.ptCut=-1;
    this.asPh=0;this.asEnv=0;this.asF=0;this.asKa=k(P.asAtk||0.12);this.asKr=k(P.asRel||0.04);this.asKf=k(P.asTauF||0.12);this.asW1=Math.random();this.asW2=Math.random();this.asN=0;this.asNK=k(0.08);this.adT=9;this.adF=0;this.adA=0;this.adPh=0;this.adArm=0;this.adKa=k(0.06);this.asPk=0;this.asPkF=0;this.asPh2=Math.random();this.asPh3=0;this.adPh2=Math.random();this.adPh3=0;this.asPh4=Math.random();this.adPh4=Math.random();this.adCur=0;this.adFd=0;this.asBP=bqNew();this.asNc=0;this.asPkD=Math.exp(-1/(0.3*sr));this.adLow=0;this.adG=0;
    this.spH=bqNew();this.spH2=bqNew();this.spL=bqNew();this.spL2=bqNew();this.spP=bqNew();this.spEnv=0;this.spKa=k(P.spAtk||0.08);this.spKr=k(P.spRel||0.03);
    if(P.spAmp){bqSet(this.spH,2,P.spHP||1300,0.7,sr);bqSet(this.spH2,2,P.spHP||1300,0.7,sr);bqSet(this.spL,0,P.spLP||9000,0.7,sr);bqSet(this.spL2,0,P.spLP2||13000,0.7,sr);}
    this.tbF=bqNew();this.tbL=bqNew();this.tbN=0;this.tsH=bqNew();this.tsH2=bqNew();this.tsL=bqNew();if(P.tsAmp){bqSet(this.tsH,2,P.tsHP||3000,0.7,sr);bqSet(this.tsH2,2,P.tsHP||3000,0.7,sr);bqSet(this.tsL,0,P.tsLP||9000,0.7,sr);}if(P.tbAmp){bqSet(this.tbF,1,P.tbF0,P.tbQ,sr);bqSet(this.tbL,0,P.tbLP||3000,0.7,sr);}
  }
  set(v){Object.assign(this.tgt,v);}
  static b64i16(s,pico){ // base64 -> int16 little-endian -> Float32 (escala: pico)
    const T='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',L=new Uint8Array(128);for(let i=0;i<64;i++)L[T.charCodeAt(i)]=i;
    let n=s.length;while(n>0&&s[n-1]==='=')n--;const by=new Uint8Array((n*3)>>2);let j=0;
    for(let i=0;i<n;i+=4){const v=(L[s.charCodeAt(i)]<<18)|(L[s.charCodeAt(i+1)]<<12)|((i+2<n?L[s.charCodeAt(i+2)]:0)<<6)|(i+3<n?L[s.charCodeAt(i+3)]:0);
      if(j<by.length)by[j++]=(v>>16)&255;if(j<by.length)by[j++]=(v>>8)&255;if(j<by.length)by[j++]=v&255;}
    const o=new Float32Array(by.length>>1);for(let k=0;k<o.length;k++){let x=by[2*k]|(by[2*k+1]<<8);if(x>32767)x-=65536;o[k]=x/32767*pico;}return o;}
  arranque(){ if(this.pt){this.ptPos=0;this.ptT=0;this.ptCut=-1;} }      // girou a chave: toca a partida
  pararPartida(){ if(this.ptT>=0&&this.ptCut<0)this.ptCut=0; }         // desligou antes de pegar: some em 20 ms
  bovCut(){ if(this.esp&&this.espPos<this.esp.length&&this.espCut<0)this.espCut=0; } // acelerador voltou: a valvula fecha, espirro curto
  chVoz(fq,nz){ // voz do "tiu": fundamental + harmonicos, segunda voz desafinada e sub-oitava
    const P=this.P,TAU=2*Math.PI,isr=this.isr;
    this.chPh+=fq*(1+0.004*nz)*isr; if(this.chPh>=1)this.chPh-=1;
    this.chPh2+=fq*1.009*isr; if(this.chPh2>=1)this.chPh2-=1;
    this.chPh3+=fq*0.5*isr; if(this.chPh3>=1)this.chPh3-=1;
    const H2=P.chH2!=null?P.chH2:0.12, H3=P.chH3||0, a=TAU*this.chPh, b=TAU*this.chPh2;
    return Math.sin(a)+H2*Math.sin(2*a)+H3*Math.sin(3*a)+(P.chDet||0)*(Math.sin(b)+H2*Math.sin(2*b)+H3*Math.sin(3*b))+(P.chSub||0)*Math.sin(TAU*this.chPh3);
  }
  bovTrig(s){if(this.esp){this.espPos=0;this.espG=s*(this.P.espAmp||1);this.espCut=-1;}
    if(this.P.bovMode===2){this.bvS=s;this.bvT=-this.P.chDelay;this.sdG=1;
      // ecos: o mesmo espirro repetido mais baixo ("tsiu tsiu tsiu"); bovEco=[[atraso s, volume], ...]
      this.ecoQ=(this.P.bovEco||[]).map(e=>({t:e[0],s:s*e[1]}));this.ecoT=0;}
    else{this.bov=Math.max(this.bov,s);this.bovA=0;}}
  process(out,n){
    const P=this.P,c=this.cur,t=this.tgt,k=this.k,sr=this.sr,isr=this.isr,TAU=2*Math.PI;
    bqSet(this.dryF,0,P.dryF,0.7,sr);if(P.bass)bqSet(this.bsF,0,P.bassF||140,0.9,sr);const ovFb=P.ovLoad?c.ov*Math.min(1,Math.max(0,(c.rpm-(P.ovR0||1300))/((P.ovR1||2300)-(P.ovR0||1300)))):0;bqSet(this.muf,0,P.toneBase+P.toneLoad*Math.max(c.load,(P.ovLoad||0)*(P.ovTone!=null?P.ovTone:0.5)*ovFb)+P.toneRpm*c.rpm,.8,sr);
    bqSet(this.inF,1,300+c.rpm*.15,1.0,sr);
    const wf=P.whMin+c.boost*(P.whMax-P.whMin);
    bqSet(this.hsF,1,P.hissF,0.7,sr);bqSet(this.hsF3,1,P.hissF2,0.9,sr); bqSet(this.hsF2,1,P.raspF,1.2,sr);
    bqSet(this.bvF,1,P.bovF,P.bovQ,sr);bqSet(this.bvLo,1,P.bvLoF,1.1,sr);bqSet(this.bvLo2,0,P.bvLoF*1.5,0.7,sr);bqSet(this.bvLo3,2,P.bvLoHP,0.7,sr);bqSet(this.bvLo4,0,P.bvLoF*1.5,0.7,sr);bqSet(this.bvHi,1,P.bvHiF,1.0,sr); bqSet(this.bvF2,2,700,0.7,sr);
    bqSet(this.wdF,1,(P.windF0!=null?P.windF0:500)+c.speed*(P.windK!=null?P.windK:9),.6,sr);
    if(P.spAmp)bqPeak(this.spP,(P.spF0||3000)+((P.spF1||5000)-(P.spF0||3000))*c.boost,P.spQ||1.0,P.spPk||0,sr);
    const roadK=1-Math.exp(-TAU*(90+c.speed*5)/sr), rpmN=Math.min(1.2,c.rpm/P.redline);
    for(let i=0;i<n;i++){
      for(const key in k) c[key]+=(t[key]-c[key])*k[key];
      const rpm=c.rpm,load=c.load;
      const ovF=P.ovLoad?c.ov*Math.min(1,Math.max(0,(rpm-(P.ovR0||1300))/((P.ovR1||2300)-(P.ovR0||1300)))):0, ldS=Math.max(load,(P.ovLoad||0)*ovF);
      this.theta+=rpm*isr/120; if(this.theta>=1)this.theta-=1;
      let ex=0;
      for(let j=0;j<P.cyl;j++){
        let ph=this.theta-P.offsets[j]; if(ph<0)ph+=1;
        if(ph<this.lph[j]){
          this.cg[j]=P.amps[j]*(1+(P.alt||0)*(j%2?-1:1))*(1+P.jitter*(1.6-load)*(Math.random()*2-1));
          if(c.crackle>.02&&Math.random()<P.popProb*c.crackle){this.pop=1;this.popA=.4+Math.random()*.9;}
        }
        this.lph[j]=ph;
        if(ph<P.W){const x=ph/P.W,a=P.att||.08;ex+=(x<a?x/a:Math.exp((a-x)*P.pdec))*(1-x)*this.cg[j];}
      }
      const n1=Math.random()*2-1,n2=Math.random()*2-1,n3=Math.random()*2-1;
      let e=ex*(.2+.8*Math.pow(ldS,.7))*(1+P.rough*n1*(.35+.65*ldS));
      let popOut=0; if(this.pop>1e-4){popOut=n2*this.pop*this.popA;e+=popOut*1.6;this.pop*=this.popD;}
      e+=1e-9*n1;
      const dc=e-this.dcx+this.dcR*this.dcy;this.dcx=e;this.dcy=dc;
      const r1=this.b1[(this.wi-P.d1)&this.M],r2=this.b2[(this.wi-P.d2)&this.M];
      this.l1+=(r1-this.l1)*P.damp;this.l2+=(r2-this.l2)*P.damp;
      const y1=dc-P.fb*this.l1,y2=dc-P.fb*this.l2;
      this.b1[this.wi]=y1;this.b2[this.wi]=y2;this.wi=(this.wi+1)&this.M;
      let m=bqRun(this.muf,(y1*P.mix1+y2*(1-P.mix1))+bqRun(this.dryF,dc)*P.dry);
      if(P.bass)m+=bqRun(this.bsF,m)*P.bass;
      const drv=P.drive*(.55+.7*ldS);
      let s=Math.tanh(m*drv)*P.gain+popOut*.2;
      for(const f of this.eqF)s=bqRun(f,s); if(P.hpF)s=bqRun(this.hpF,s);
      // rasp: rpm-locked broadband (exhaust valve noise), modulated by pulses
      s+=bqRun(this.hsF2,n3)*P.rasp*ex*Math.pow(P.ovRasp?ldS:load,P.raspPow||1);
      s+=bqRun(this.inF,n1)*P.intake*3*Math.pow(load*rpmN,1.2)*(.55+.6*ex);
      // turbo
      const b=c.boost;
      this.wh+=wf*isr;if(this.wh>=1)this.wh-=1;
      s+=Math.sin(TAU*this.wh)*b*b*P.whAmp;
      s+=(bqRun(this.hsF,n2)*P.hiss+bqRun(this.hsF3,n3)*P.hiss2)*Math.pow(b,P.hissPow);
      if(P.twAmp){ // assobio da turbina (~11 kHz): so no fim da marcha, com turbo cheio; corta no espirro
        const sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x), xr=(rpm-P.twR0)/(P.twR1-P.twR0);
        const g=sm(xr)*sm((b-P.twB0)/(1-P.twB0))*Math.min(1,load*1.25)*(this.bvT<0.5?0:1);
        this.twEnv+=(g-this.twEnv)*this.twK;
        if(this.twEnv>1e-4){this.twPh+=(P.twF0+(P.twF1-P.twF0)*Math.min(1,Math.max(0,xr)))*(1+0.002*n2)*isr; if(this.twPh>=1)this.twPh-=1;
          s+=Math.sin(TAU*this.twPh)*this.twEnv*P.twAmp;}
      }
      if(P.spAmp){ // turbina enchendo: ar largo 1.3-12 kHz que cresce com giro e pressao perto da troca; some no espirro
        const sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
        const gTs=P.tssX!=null?sm(((rpm-(P.asR0||4000))/((P.asR1||7300)-(P.asR0||4000))-P.tssX)/(P.tssW||0.2)):1; // v28c: sem "tss" ate a metade da turbina enchendo
        const g=gTs*sm((rpm-P.spR0)/(P.spR1-P.spR0))*Math.pow(Math.max(0,b),P.spBp||2)*Math.min(1,load*1.25)*(this.bvT<(P.spCut||0.5)?0:1);
        this.spEnv+=(g-this.spEnv)*(g>this.spEnv?this.spKa:this.spKr);
        if(this.spEnv>1e-4){let v=bqRun(this.spH2,bqRun(this.spH,Math.random()*2-1)); v=bqRun(this.spP,bqRun(this.spL2,bqRun(this.spL,v))); s+=v*this.spEnv*P.spAmp;}
      }
      this.asLast=0;
      if(P.asAmp){ // v28 assovio da turbina enchendo: tom que sobe junto com o giro e a pressao (filme ~8.5->12.5 kHz no fim da marcha); some no espirro
        const sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x), xr=Math.min(1,Math.max(0,(rpm-P.asR0)/(P.asR1-P.asR0)));
        const vivo=this.bvT<(P.asCut||0.5)?0:1, gB=sm((b-(P.asB0!=null?P.asB0:0.3))/((P.asB1||0.9)-(P.asB0!=null?P.asB0:0.3)));
        const g=sm(Math.min(1,(rpm-P.asR0)/((P.asIn||0.2)*(P.asR1-P.asR0))))*Math.pow(10,-(P.asDb||12)*(1-xr)/20)*gB*Math.min(1,load*1.25)*vivo;
        this.asEnv+=(g-this.asEnv)*(g>this.asEnv?this.asKa:this.asKr);
        this.asF+=((P.asF0+(P.asF1-P.asF0)*xr)-this.asF)*this.asKf;
        // tremida lenta da rotacao da turbina (medida: ~70-140 Hz rms em volta da curva)
        this.asW1+=5.3*isr; if(this.asW1>=1)this.asW1-=1; this.asW2+=8.9*isr; if(this.asW2>=1)this.asW2-=1; this.asN+=(n1-this.asN)*this.asNK;
        const wob=1+(P.asWob!=null?P.asWob:0.006)*(0.5*Math.sin(TAU*this.asW1)+0.35*Math.sin(TAU*this.asW2)+2.5*this.asN);
        if(P.asDesc){ // turbina perdendo giro depois de soltar o pe: o assovio desce devagar (carro real: ~7 -> 2 kHz em ~3 s)
          if(this.asEnv>=this.asPk){this.asPk=this.asEnv;this.asPkF=this.asF;} else this.asPk*=this.asPkD;
          this.adLow=load<0.3?this.adLow+isr:0; // so quando solta o pe (na troca rapida a carga fica em .55)
          if(this.adLow>0.12&&this.asPk>0.25&&this.adArm===0){this.adArm=1;this.adT=0;this.adF=this.asPkF;this.adA=this.asPk;this.adG=0;}
          if(this.adArm&&this.asEnv>0.3)this.adArm=0;
        }
        // corpo (v28b): 2a voz desafinada (asDet %, asDetG), oitava abaixo (asSub) e ar em volta do tom (ruido em banda estreita, asNz)
        const dt=1+(P.asDet||0)/100, dG=P.asDetG||0, sb=P.asSub||0, dt2=1+(P.asDet2||0)/100, dG2=P.asDetG2||0;
        if(this.asEnv>1e-4){this.asPh+=this.asF*wob*isr; if(this.asPh>=1)this.asPh-=1; this.asPh2+=this.asF*dt*wob*isr; if(this.asPh2>=1)this.asPh2-=1; this.asPh3+=0.5*this.asF*wob*isr; if(this.asPh3>=1)this.asPh3-=1;
          this.asPh4+=this.asF*dt2*wob*isr; if(this.asPh4>=1)this.asPh4-=1;
          const av=(Math.sin(TAU*this.asPh)+dG*Math.sin(TAU*this.asPh2)+dG2*Math.sin(TAU*this.asPh4)+sb*Math.sin(TAU*this.asPh3))*this.asEnv*P.asAmp; s+=av; this.asLast+=av;}
        if(P.asDesc&&this.adT<P.asDescLen){ const fd=this.adF/(1+this.adT/(P.asDescT||1.1)); this.adG+=(1-this.adG)*this.adKa;
          const ad=this.adA*this.adG*Math.exp(-this.adT/(P.asDescTau||0.8))*(1-this.asEnv)*(this.adT>P.asDescLen-0.3?(P.asDescLen-this.adT)/0.3:1);
          this.adPh+=fd*wob*isr; if(this.adPh>=1)this.adPh-=1; this.adPh2+=fd*dt*wob*isr; if(this.adPh2>=1)this.adPh2-=1; this.adPh3+=0.5*fd*wob*isr; if(this.adPh3>=1)this.adPh3-=1;
          this.adPh4+=fd*dt2*wob*isr; if(this.adPh4>=1)this.adPh4-=1;
          const dv=(Math.sin(TAU*this.adPh)+dG*Math.sin(TAU*this.adPh2)+dG2*Math.sin(TAU*this.adPh4)+sb*Math.sin(TAU*this.adPh3))*ad*P.asAmp*P.asDesc; s+=dv; this.asLast+=dv; this.adT+=isr; this.adCur=ad*P.asDesc; this.adFd=fd; }
        else this.adCur=0;
        if(P.asNz){ const eN=this.asEnv*(P.tssX!=null?sm((xr-P.tssX)/(P.tssW||0.2)):1)+this.adCur; if(eN>1e-4){ if((this.asNc++&31)===0) bqSet(this.asBP,1,this.asEnv>=this.adCur?this.asF:this.adFd,P.asNQ||5,sr);
          const nv=bqRun(this.asBP,n2)*P.asNz*eN*P.asAmp; s+=nv; this.asLast+=nv; } }
      }
      if(this.bov>1e-4){this.bovA+=(1-this.bovA)*this.bovK;
        const fl=1+P.bovFlutter*Math.sin(TAU*this.theta*3);
        s+=bqRun(this.bvF2,bqRun(this.bvF,n2))*this.bov*this.bovA*P.bovAmp*fl;this.bov*=this.bovD;}
      if(this.ecoQ&&this.ecoQ.length){this.ecoT+=isr; if(this.ecoT>=this.ecoQ[0].t){const e=this.ecoQ.shift();this.bvS=e.s;this.bvT=-P.chDelay;}}
      if(P.bovMode===2&&this.bvT<(P.bovLen||1.5)){
        const T=this.bvT; this.bvT+=isr;
        const Th=T+P.chDelay;
        if(Th>=0){
        // 1) "tiu" principal (desliza de chHi para chLo, com a "quebra" no meio) + repeticoes mais baixas
        let vf=0,venv=0; // uma voz so: o principal tem prioridade se houver sobreposicao
        if(T>=0&&T<P.chLen){
          vf=P.chLo+(P.chHi-P.chLo)/(1+Math.exp((T-P.chMid)/(P.chW||0.008)));
          const rl=P.chRel||0.03; venv=Math.min(1,T/0.005)*(T<P.chLen-rl?1:0.5+0.5*Math.cos(Math.PI*(T-(P.chLen-rl))/rl));
          if(P.chDip){const d=(T-P.chDip[0])/P.chDip[1]; venv*=1-P.chDip[2]*Math.exp(-d*d);}
        } else if(P.chRep) for(const r of P.chRep){ // [inicio, ganho, duracao, fIni, fFim]
          const u=T-r[0]; if(u>=0&&u<r[2]){const x=u/r[2]; vf=r[3]+(r[4]-r[3])*x;
            venv=Math.min(1,u/0.004)*(x<0.6?1:0.5+0.5*Math.cos(Math.PI*(x-0.6)/0.4))*r[1]; break;}
        }
        const tone=venv>0?this.chVoz(vf,n3)*venv:0;
        s+=tone*this.bvS*P.chAmp;
        // 2) ar da turbina: ruido em faixa media que "desce" (gira mais devagar) e some
        const atk=Math.min(1,Th/(P.tbAtk||0.015));
        if(P.tbAmp){
          if((this.tbN++&15)===0){const fc=P.tbF1+(P.tbF0-P.tbF1)*Math.exp(-Th/P.tbFTau); bqSet(this.tbF,1,fc,P.tbQ,sr);}
          const dt=Th<P.tbHold?1:Math.exp(-(Th-P.tbHold)/P.tbTau);
          s+=bqRun(this.tbL,bqRun(this.tbF,n1))*dt*atk*P.tbAmp*this.bvS;
        }
        // 4) turbina desacelerando ("siuuu"): assobio que desce em curva (f0/(1+t/T)) e some; segunda turbina opcional
        if(P.sdAmp){
          if(c.load>0.6)this.sdG*=this.sdKill; // voltou a acelerar: a turbina enche de novo e o assobio some
          const u=Th, at=P.sdAtk||0.03, e1=Math.min(1,u/at)*(u<P.sdHold?1:Math.exp(-(u-P.sdHold)/P.sdFade))*this.sdG;
          if(e1>1e-4){this.sdPh+=P.sdF0/(1+u/P.sdT)*(1+0.0015*n1)*isr; if(this.sdPh>=1)this.sdPh-=1; s+=Math.sin(TAU*this.sdPh)*e1*P.sdAmp*this.bvS;}
          if(P.sd2Amp){const u2=u-P.sd2Delay; if(u2>=0){const e2=Math.min(1,u2/0.15)*(u2<P.sd2Hold?1:Math.exp(-(u2-P.sd2Hold)/P.sdFade))*this.sdG;
            if(e2>1e-4){this.sdPh2+=P.sd2F0/(1+u2/P.sd2T)*(1+0.0015*n2)*isr; if(this.sdPh2>=1)this.sdPh2-=1; s+=Math.sin(TAU*this.sdPh2)*e2*P.sd2Amp*this.bvS;}}}
        }
        // 2b) "V": sopro grave com zumbido que abre o espirro (vem antes do "s")
        if(P.vAmp&&Th<P.vLen+0.06){
          const e=Math.min(1,Th/(P.vAtk||0.005))*(Th<P.vLen?1:Math.exp(-(Th-P.vLen)/0.015));
          this.vPh+=P.vBuzz*isr; if(this.vPh>=1)this.vPh-=1;
          const bz=Math.max(0,Math.sin(TAU*this.vPh));
          s+=(bqRun(this.vF,n2)*(0.35+0.65*bz)+(bz-0.318)*(P.vVoice||0))*e*P.vAmp*this.bvS;
        }
        // 3) "ts": sopro agudo e curto que abre o "tiu" (entra um pouco antes do tom)
        if(P.tsAmp){
          const ta=P.tsAtk||0.004, env=u=>u<0?0:Math.min(1,u/ta)*(u<P.tsHold?1:Math.exp(-(u-P.tsHold)/P.tsTau));
          let e=env(Th-(P.tsStart||0));
          if(P.tsRep&&P.chRep) for(const r of P.chRep) e+=env(T-r[0]+0.015)*r[1]*P.tsRep; // "ts" tambem nos "tiu" baixinhos
          s+=bqRun(this.tsL,bqRun(this.tsH2,bqRun(this.tsH,n3)))*e*P.tsAmp*this.bvS;
        }
        const dl=Th<P.bvHold?1:Math.exp(-(Th-P.bvHold)/P.bvLoTau), dh=Math.exp(-Th/P.bvHiTau);
        s+=(bqRun(this.bvLo4,bqRun(this.bvLo3,bqRun(this.bvLo2,bqRun(this.bvLo,n2))))*dl*P.bvLoAmp+bqRun(this.bvHi,n3)*dh*P.bvHiAmp)*atk*this.bvS;
        }
      }
      if(c.starter>1e-3){this.st+=(rpm*.55+70)*isr;if(this.st>=1)this.st-=1;const comp=.5+.5*Math.cos(TAU*this.theta*P.cyl/2);
        s+=(Math.sin(TAU*this.st)+.45*Math.sin(2*TAU*this.st)+.25*Math.sin(3*TAU*this.st))*c.starter*.09*(.45+.55*comp);}
      this.road+=(n1-this.road)*roadK;this.road2+=(this.road-this.road2)*roadK;
      const sp=c.speed; s+=(this.road2*Math.min(1,sp/40)*1.1+bqRun(this.wdF,n2)*Math.min(1,(sp/70)*(sp/70))*(P.windAmp!=null?P.windAmp:.22))*P.roadAmp;
      let esv=0;
      if(this.esp&&this.espPos<this.esp.length-1){ // espirro guardado ("tiu" + "pshh"); corte rapido se o pe voltar
        const ip=this.espPos|0,fr=this.espPos-ip; esv=(this.esp[ip]+(this.esp[ip+1]-this.esp[ip])*fr)*this.espG; this.espPos+=this.espRate;
        if(this.espCut>=0){const fd=P.espFade||0.035; esv*=this.espCut>=fd?0:0.5*(1+Math.cos(Math.PI*this.espCut/fd)); this.espCut+=isr; if(this.espCut>=fd)this.espPos=1e9;}
      }
      let ptv=0,gS=1;
      if(this.ptT>=0){ const Q=P.partida, a=Q.pegou+Q.x0, b=Q.pegou+Q.x1;
        gS=this.ptT<a?0:(this.ptT<b?0.5-0.5*Math.cos(Math.PI*(this.ptT-a)/(b-a)):1);
        if(this.ptPos<this.pt.length-1){ const ip=this.ptPos|0,fr=this.ptPos-ip; ptv=this.pt[ip]+(this.pt[ip+1]-this.pt[ip])*fr; this.ptPos+=this.ptRate; }
        if(this.ptCut>=0){ ptv*=Math.max(0,1-this.ptCut/0.02); this.ptCut+=isr; if(this.ptCut>=0.02){this.ptT=-1;this.ptPos=1e9;} }
        else { this.ptT+=isr; if(this.ptT>=b&&this.ptPos>=this.pt.length-1)this.ptT=-1; } }
      out[i]=c.master*(Math.tanh(s*.9)+esv)*gS+ptv;
      if(P.asSolo) out[i]=c.master*0.9*this.asLast*gS; // so para medir o nivel do assovio
    }
  }
}
