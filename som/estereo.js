// Motor RB26 - ambiencia estereo (versao 1). O ronco fica no centro (seco) e uma ambiencia curta, com reflexos diferentes
// na esquerda e na direita, abre o som. Somando os dois lados volta ao mono. Usado com um ConvolverNode. Veja ../README.md
function irEstereo(sr,op){
  const n=Math.round(op.dur*sr), L=new Float32Array(n), R=new Float32Array(n);
  let s=(op.semente||7)>>>0; const rnd=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};
  for(const [t,g] of op.esq) L[Math.round(t*sr)]+=g;
  for(const [t,g] of op.dir) R[Math.round(t*sr)]+=g;
  const i0=Math.round(op.caudaIni*sr), amp=op.cauda/Math.sqrt(sr*op.tau/2);   // cauda difusa com energia "cauda"
  for(let i=i0;i<n;i++){const t=(i-i0)/sr, env=amp*Math.exp(-t/op.tau)*Math.min(1,t/0.008); L[i]+=(rnd()*2-1)*env; R[i]+=(rnd()*2-1)*env;}
  const a=Math.exp(-2*Math.PI*op.corte/sr); let yl=0,yr=0;                     // absorcao: tira o agudo dos reflexos
  for(let i=0;i<n;i++){yl=(1-a)*L[i]+a*yl;L[i]=yl;yr=(1-a)*R[i]+a*yr;R[i]=yr;}
  const lc=op.graveMono?Math.exp(-2*Math.PI*op.graveMono/sr):0; if(lc){ let pl=0,ql=0,pr=0,qr=0; // grave fora da ambiencia (fica firme no centro)
    for(let i=0;i<n;i++){const xl=L[i],xr=R[i]; ql=lc*(ql+xl-pl); pl=xl; L[i]=ql; qr=lc*(qr+xr-pr); pr=xr; R[i]=qr;} }
  return [L,R];
}
const RB26_ESTEREO={
  natural:{dur:0.22,semente:7,esq:[[0.007,0.34],[0.013,-0.24],[0.021,0.19],[0.033,-0.14]],dir:[[0.009,0.32],[0.016,-0.26],[0.025,0.17],[0.038,-0.13]],
           caudaIni:0.02,tau:0.06,cauda:0.34,corte:5000,graveMono:180,seco:1.0,molhado:0.75},
  aberto:{dur:0.35,semente:7,esq:[[0.006,0.42],[0.012,-0.30],[0.019,0.24],[0.029,-0.18],[0.041,0.12]],dir:[[0.010,0.40],[0.017,-0.32],[0.026,0.22],[0.036,-0.17],[0.047,0.11]],
           caudaIni:0.02,tau:0.09,cauda:0.45,corte:6000,graveMono:150,seco:1.0,molhado:0.85}
};
