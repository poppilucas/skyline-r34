`r34.glb`: "Nissan Skyline R34 GT-R", de **Lexyc16** — https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c — licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Alterações feitas aqui (por `ferramentas/prepara_r34.mjs`): convertido para metros com a frente em +X, peças renomeadas pelo material, malha comprimida (meshopt) e texturas em WebP. Depois `ferramentas/ao_r34.mjs` gravou a sombra de ambiente (AO) de cada vértice no atributo `_AO`, e `ferramentas/texturas_r34.mjs` diminuiu as texturas dos pneus e de uma malha de detalhes para 512 px.

`sombra.png`: a sombra de contato do carro no chão (vista de baixo, borrada), feita a partir deste modelo. Para refazer, abra o site com `?gerarSombra`: ele calcula e baixa o arquivo. No site, a pintura, os vidros e as luzes são trocados por materiais próprios e as rodas são separadas para girar.
