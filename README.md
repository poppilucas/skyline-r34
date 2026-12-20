# Skyline GT-R R34 · Névoa

Site interativo de fã do Nissan Skyline GT-R R34.

- **Entrada:** tela preta só com as 4 lanternas redondas. Enquanto a página carrega, os anéis das lanternas vão se fechando. Em 100% elas acendem e aparece **Ligar o motor**. Na partida a luz cai com o motor de arranque e volta forte quando o motor pega. Aí a tela preta se abre na cena 3D, com a câmera atrás do carro olhando as mesmas lanternas, e ela dá a volta até a frente enquanto os faróis cortam a névoa.
- **Hero:** o carro parado numa planície de neve com névoa. Quando você acelera, o mundo passa (chão, névoa, flocos de neve) e dá a sensação de velocidade.

**Site:** https://poppilucas.github.io/skyline-r34/ · versão anterior da entrada: [/v1/](https://poppilucas.github.io/skyline-r34/v1/)

## Como usar

- **Câmbio manual:** em ponto morto (N) o motor só gira solto; para andar, suba para a 1ª. Parado sem acelerar, volta sozinho da 2ª pra cima para a 1ª. Segurando no corte de giro, aparece o lembrete para subir a marcha.
- **Computador:** ↑ ou espaço acelera, ↓ freia, → / ← (ou E / Q) sobe e reduz marcha. Arraste para girar a câmera (volta inteira); rodinha do mouse ou pinça do trackpad para zoom.
- **Versão do carro:** o nome no topo, à esquerda, abre a lista: **R34 GT-R** (o modelo original) e **Nismo Z-Tune**. A troca é na hora, sem recarregar (a cor e o motor continuam), e o site lembra a escolha. `?ztune` ou `?gtr` no endereço escolhem sem guardar (`?ztune` abre em Z-Tune Silver).
- **Cor do carro:** o botão redondo com a amostra de cor, no topo à direita (ao lado do som). Abre os presets de pintura: **Bayside Blue** (o azul do R34 GT-R, padrão), **Z-Tune Silver** (o prata do Nismo Z-Tune) e **Preto**. A troca é na hora, com uma passagem suave, e o site lembra a última escolha. O site continua em preto e branco; só a pintura mostra a cor (como as lanternas mostram o vermelho).
- **Celular:** sempre na vertical; se o celular deitar, o site gira junto e continua em pé (`js/tela.js`, porque o Safari não deixa travar a orientação). Embaixo, como num cockpit: câmbio sequencial à esquerda (subir e reduzir, com a marcha no meio), o conta-giros no centro (com a velocidade em números e o turbo) e os pedais de alumínio furado à direita (freio e acelerador). Tudo fica abaixo do carro, sem cobrir a vista. Arraste com um dedo para girar a câmera, pinça com dois dedos para zoom.

## O que tem aqui

- `js/lanternas.js`: a entrada (as lanternas desenhadas num canvas 2D, a porcentagem e o botão). Roda antes do 3D chegar.
- `js/main.js`: cena, abertura (partida, passagem da tela preta para o 3D, volta da câmera), física, câmbio, câmera, painel. A física e o som têm relógio próprio, separado do desenho: andam a cada quadro, na hora de cada tecla ou toque e por um timer (a cada ~10 ms), então o som responde na hora mesmo se a tela desenhar devagar. Com `?diag` no endereço aparecem quadros/s, atualizações de som/s e o atraso da saída de áudio do aparelho.
- `js/ambiente.js`: chão infinito com dunas e ondinhas de vento, textura de neve gerada no código (grãos finos de perto, tufos e cavidades de longe, cristais de gelo que brilham no farol), neve solta correndo com o vento por cima do chão (em rajadas), névoa em camadas, feixes de luz volumétricos dos faróis, neve caindo (com rastros em velocidade), neve levantada pelas rodas, marcas de pneu e tratamento de imagem (quase preto e branco, granulado, vinheta).
- `js/painel.js`: o painel de instrumentos, uma releitura do quadro do R34 GT-R desenhada em SVG: conta-giros no centro até 10 mil, com a faixa vermelha a partir de 8 mil, pressão do turbo à esquerda e velocímetro à direita. No celular em pé aparece só o conta-giros, entre o câmbio e os pedais.
- `js/pintura.js`: personalização da cor. Os presets (`CORES`: cor, brilho da base, verniz) e o painel **Cor**. Para pôr uma cor nova, basta acrescentar um preset ali. A cor passa pelo tratamento preto e branco porque a pintura marca os pixels dela no alfa da imagem da cena (`marcarPintura` em `carro3d.js`), e o tratamento final deixa a cor passar só ali.
- `js/carro3d.js`: carrega o modelo 3D (`modelo/r34.glb`), troca pintura, vidros e luzes, põe o anel de luz (halo) nas lanternas e separa as rodas para girar. Realismo: a pintura tem verniz e reflete o próprio ambiente do site (névoa, horizonte e neve, fotografados uma vez de onde o carro está, em `main.js`); as luzes da cena fazem nela um brilho largo e suave, sem pontinhos estourados (`luzLarga`); a sombra de ambiente vem gravada nos vértices e a sombra de contato é feita do formato do carro visto de baixo. A imagem da cena tem MSAA, para as bordas do carro não serrilharem. Tem também um carro provisório feito com formas simples (`?provisorio` na URL), usado se o modelo não carregar.
- `ferramentas/construir.mjs`: junta e comprime `js/main.js` e tudo o que ele importa (inclusive o three.js) em `dist/main.js`, que é o que o `index.html` carrega. **Rode depois de mudar qualquer arquivo em `js/`** (precisa do pacote [esbuild](https://esbuild.github.io)). Também carimba no `index.html` a versão de cada script (`?v=`), para o navegador buscar o código novo logo depois de cada atualização (o GitHub Pages deixa os arquivos guardados por 10 minutos).
- `ferramentas/texturas_r34.mjs`: diminui as texturas do modelo que aparecem pequenas na tela (pneus e uma malha de detalhes: 1024 → 512).
- `ferramentas/ao_r34.mjs`: calcula a sombra de ambiente (AO) de cada vértice do modelo (o carro e o chão escondendo o céu) e grava no atributo `_AO`.
- `ferramentas/prepara_r34.mjs`: prepara o modelo para a web com [glTF-Transform](https://gltf-transform.dev) (metros, orientação, compressão). Com `--cru` sai sem comprimir, para abrir no Blender.
- `ferramentas/ztune_r34.py` (Blender) e `ferramentas/comprime_r34.mjs`: transformam o modelo no **Nismo Z-Tune** (capô com a tomada de ar de lâminas viradas para trás, para-lamas mais largos, dutos no para-choque, lábio na cor do carro, 25 mm mais baixo e rodas Nismo LM GT4 pretas, com o aro um pouco maior e o pneu mais baixo), em `modelo/nevoa_ztune.glb` (**R34 Z-Tune Névoa**, versão derivada assinada por poppilucas, com o crédito do Lexyc16 gravado no arquivo por `ferramentas/assinar_glb.mjs`). No site, é a versão **Nismo Z-Tune** na lista do topo. Passo a passo em `modelo/LEIA.md`.
- `js/som.js` + `som/`: o motor de som do RB26 (o mesmo do projeto [rb26-som-motor](https://github.com/poppilucas/rb26-som-motor), versão v28), mais o vento. Diferença do site: o espirro da válvula só acontece se o assovio da turbina já estava soando (`espAssovioMin` em `som/carro.js`, por volta de 5800 rpm com a turbina cheia). O áudio é montado enquanto a página carrega e fica pausado; o clique em "Ligar o motor" só dá o play (dentro do gesto, como o iPhone exige) e manda a partida na hora, sem esperar o próximo quadro.
- `vendor/three/`: [three.js](https://threejs.org) r187 (licença MIT, ver `vendor/three/LICENSE`).

Para rodar localmente, sirva a pasta com qualquer servidor estático (por exemplo `python3 -m http.server`) e abra `http://localhost:8000`. Depois de mudar o código em `js/`, rode `node ferramentas/construir.mjs` para atualizar `dist/main.js`.

Abertura rápida: o modelo e a sombra começam a baixar junto com o código (`<link rel="preload">`), o código vai num arquivo só e comprimido, a sombra de contato vem pronta em `modelo/sombra.png` (abra o site com `?gerarSombra` para refazê-la e baixar o arquivo) e os shaders são compilados uma vez só, já para a imagem onde a cena é desenhada.

## Créditos e aviso

- Projeto pessoal de fã, sem fins comerciais. Não tem nenhuma relação com a Nissan ou a Nismo. "Nissan", "Skyline", "GT-R" e "Nismo" são marcas dos seus donos.
- **Modelo 3D:** "Nissan Skyline R34 GT-R", de [Lexyc16](https://sketchfab.com/Lexyc16) ([Sketchfab](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c)), licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: convertido, otimizado e com pintura, vidros e luzes trocados (detalhes em `modelo/LEIA.md`). A versão Z-Tune (“R34 Z-Tune Névoa”, modificações de poppilucas, também CC BY 4.0) é derivada deste modelo.
- A partida do motor foi recriada a partir do espectro de "Car Starting/Ignition On and Off with Idle - Exhaust Mic", de EvanBoyerman ([Freesound 754779](https://freesound.org/s/754779/), CC BY 4.0). A onda é nova, com a fase reconstruída.
- three.js © autores do three.js, licença MIT.
