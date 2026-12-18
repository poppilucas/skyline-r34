// Perfil de timbre do RB26 (motor: v10, calibrado no video HKS Hi-Power; espirro e turbina: v20, recriados do filme; freio-motor: v22). Veja ../README.md
const RB26={cyl:6,
  offsets:[0,0.1667,0.3333,0.5,0.6667,0.8333],   // irregularidade que se repete a cada volta (coletor do turbo único)
  amps:[1,0.45,0.72,1,0.45,0.72],
  jitter:.06,rough:.12,W:0.13,pdec:8,pipes:[2.4,0.65],mix1:.7,fb:.5,damp:.55,dry:2.3,dryF:260,
  toneBase:200,toneLoad:1200,toneRpm:0.05,drive:1.9,gain:.75,rasp:1.0,raspF:750,intake:.08,
  popProb:0,roadAmp:.25,windAmp:.06,windF0:300,windK:4,redline:8000,   // vento baixo e grave: sem chiado ao tirar o pe
  whMin:7500,whMax:12200,whAmp:0,hissF:4500,hiss:0,hissF2:9000,hiss2:0,hissPow:3,
  bovF:1700,bovQ:.8,bovTau:.32,bovAmp:1.6,bovFlutter:0,
  // espirro (valvula de alivio), v20: som recriado do filme (motor/espirro_rb26.js), tocado inteiro (longo) ou cortado
  // quando o pe volta no acelerador (curto). espAmp: volume do espirro; espFade: corte de 35 ms.
  partida:(typeof RB26_PARTIDA!=='undefined'?RB26_PARTIDA:null), // v26: arranque gravado (motor/partida_rb26.js)
  esp:(typeof RB26_ESPIRRO!=='undefined'?RB26_ESPIRRO:null),espAmp:1.73,espFade:0.035,
  // espirro sintetizado antigo (v12): desligado (volumes 0), mantido so para referencia
  bovMode:2,chDelay:.03,chHi:810,chLo:590,chMid:.045,chW:.014,chLen:.13,chRel:.035,chDip:[.042,.012,.6],chAmp:0,
  chH2:0.3,chH3:0.12,chDet:0.5,chSub:0.35,chRep:[],bovEco:[],
  tbAmp:0,tbF0:2200,tbF1:1100,tbFTau:.2,tbQ:1.2,tbLP:3000,tbAtk:.02,tbHold:.12,tbTau:.12,
  tsAmp:0,sdAmp:0,vAmp:0,twAmp:0,   // sem o apito fino de 11 kHz
  // turbina enchendo (v19, suave): ar largo 1,3-12 kHz que cresce no fim da marcha (giro + pressao) e some no espirro
  spAmp:0.2679,spR0:4500,spR1:6500,spBp:2,spHP:1300,spLP:9000,spLP2:13000,spF0:3000,spF1:5000,spQ:1,spPk:3,spAtk:0.08,spRel:0.03,spCut:0.5,
  // assovio da turbina enchendo (v28, versao H): tom que sobe com o giro (3,15 -> 7,5 kHz entre 4000 e 7300 rpm) e fica mais alto ate a troca;
  // encorpado com 2 vozes desafinadas, uma oitava abaixo e um pouco de ar em volta; some no espirro e desce devagar quando solta o pe.
  // tssX/tssW: o "tss" (ar da turbina acima) so entra depois da metade da subida do assovio.
  asAmp:0.023,asF0:3150,asF1:7500,asR0:4000,asR1:7300,asDb:12,asIn:0.15,asB0:0.3,asB1:0.9,
  asDet:0.8,asDetG:0.9,asDet2:-0.7,asDetG2:0.8,asSub:0.75,asNz:2.5,asNQ:4,
  asDesc:0.5,asDescT:1.1,asDescTau:0.9,asDescLen:2.6,tssX:0.5,tssW:0.2,
  // freio-motor (v22): com o pe fora, o motor continua "berrando" enquanto o giro cai (uns 3 dB abaixo do acelerando).
  // ovLoad: carga minima do som com o pe fora; ovR0-ovR1: entra entre 1300 e 2300 rpm; ovTone: abre o abafador igual acelerando
  ovLoad:0.6,ovR0:1300,ovR1:2300,ovTone:1.0,
  bvLoF:1400,bvLoHP:950,bvHiF:4200,bvLoAmp:0,bvHiAmp:0,bvHold:0.07,bvLoTau:0.16,bvHiTau:.1,
  bass:0.2,bassF:140,alt:0.12,att:0.2,eq:[[270,0.8,-7],[560,2.2,6],[1150,0.8,4]],hpF:55,raspPow:3};
