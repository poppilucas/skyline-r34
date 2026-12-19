// Grava a autoria e o credito dentro de um .glb (campos asset.copyright e asset.extras do glTF), sem mexer no resto.
// uso: node ferramentas/assinar_glb.mjs entrada.glb saida.glb assinatura.json
import { readFileSync, writeFileSync } from 'node:fs';
const [ent, sai, arqAssinatura] = process.argv.slice(2);
const a = JSON.parse(readFileSync(arqAssinatura, 'utf8'));
const glb = readFileSync(ent);
if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error('nao e um .glb');
const lenJson = glb.readUInt32LE(12);
if (glb.readUInt32LE(16) !== 0x4e4f534a) throw new Error('o primeiro bloco nao e JSON');
const json = JSON.parse(glb.subarray(20, 20 + lenJson).toString('utf8'));
const resto = glb.subarray(20 + lenJson);              // o bloco binario fica como esta
json.asset.copyright = a.copyright;
json.asset.extras = { ...(json.asset.extras || {}), ...a.extras };
let txt = Buffer.from(JSON.stringify(json), 'utf8');
const pad = (4 - (txt.length % 4)) % 4; txt = Buffer.concat([txt, Buffer.alloc(pad, 0x20)]);
const cab = Buffer.alloc(20);
cab.writeUInt32LE(0x46546c67, 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(20 + txt.length + resto.length, 8);
cab.writeUInt32LE(txt.length, 12); cab.writeUInt32LE(0x4e4f534a, 16);
writeFileSync(sai, Buffer.concat([cab, txt, resto]));
console.log('assinado', sai, '-', a.copyright);
