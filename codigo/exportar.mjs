import { empaquetarRecursos } from './recursos.mjs';
// exportar.mjs — Empaqueta el laboratorio en UN solo archivo HTML que abre con doble clic,
// sin internet y sin servidor. Funciona igual en Windows, Mac y Linux. Solo necesita Node 18+.
//
//   node exportar.mjs
//
// Crea en dist/:
//   Leyenda7.html       todo adentro (Three.js + el motor + el juego)
//   Leyenda7.zip   el zip que pide itch.io (index.html en la raíz)
//
// Cómo empaqueta (sin librerías): cada módulo de src/ se envuelve en una función que devuelve
// lo que exporta, en el orden de sus dependencias; Three.js va en el import map como data: URL.

import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url));
const dist = join(raiz, 'dist');
const vozXTTS = readdirSync(join(raiz,'audio')).includes('LICENCIA-XTTS.txt');
mkdirSync(dist, { recursive: true });

const modulos = new Map();   // ruta → código convertido
const orden = [];

function cargar(ruta) {
  if (modulos.has(ruta)) return;
  modulos.set(ruta, null);
  let codigo = readFileSync(join(raiz, ruta), 'utf8');
  if(ruta==='src/juego/final.js') codigo=codigo.replace(/\.\/assets\/(anthony\.png|anuncio\.mp3|benchips\.mp3)/g,(_,file)=>
    'data:'+(file.endsWith('.png')?'image/png':'audio/mpeg')+';base64,'+readFileSync(join(raiz,'assets',file)).toString('base64'));
  if (ruta==='src/config.js' && ordenActual==='Leyenda7') codigo=empaquetarRecursos(raiz,codigo);
  codigo = codigo.replace(/^import \* as THREE from 'three';[ \t]*$/m, '');
  codigo = codigo.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?[ \t]*$/gm, (_, nombres, origen) => {
    const lista = nombres.replace(/\s+as\s+/g, ': ').replace(/\s+/g, ' ').trim();
    if (origen === 'three') return `const { ${lista} } = THREE;`;
    const dep = origen.startsWith('three/addons/')
      ? 'vendor/addons/' + origen.slice('three/addons/'.length)
      : posix.normalize(posix.join(posix.dirname(ruta), origen));
    cargar(dep);
    return `const { ${lista} } = __m[${JSON.stringify(dep)}];`;
  });
  const exportados = [];
  codigo = codigo.replace(/^export (async function|function|class|const|let) (\w+)/gm, (_, tipo, nombre) => { exportados.push(nombre); return `${tipo} ${nombre}`; });
  codigo = codigo.replace(/^export\s*\{([^}]*)\};?[ \t]*$/gm, (_, nombres) => { exportados.push(...nombres.split(',').map((n) => n.trim()).filter(Boolean)); return ''; });
  const resto = codigo.match(/^\s*(import|export)\b.*$/m);
  if (resto) throw new Error(`${ruta}: no sé empaquetar esta línea → ${resto[0].trim()}`);
  modulos.set(ruta, `// -- ${ruta}\n__m[${JSON.stringify(ruta)}] = (() => {\n${codigo}\nreturn { ${exportados.join(', ')} };\n})();\n`);
  orden.push(ruta);
}
let ordenActual;
for (const [nombre,entrada,pagina] of [['Leyenda7','src/main.js','index.html'],['EstudioEscenas','src/estudio.js','estudio.html']]) {
ordenActual=nombre;
modulos.clear(); orden.length=0; cargar(entrada);

const juego = `import * as THREE from 'three';\nconst __m = {};\n${orden.map((r) => modulos.get(r)).join('\n')}`.replace(/<\/script/gi, '<\\/script');
const three = readFileSync(join(raiz, 'vendor/three.module.min.js'));
const mapa = JSON.stringify({ imports: { three: 'data:text/javascript;base64,' + three.toString('base64') } });

let html = readFileSync(join(raiz, pagina), 'utf8');
html = html.replace(/<link rel="stylesheet" href="\.\/(src\/[\w./-]+\.css)">/g, (_,file)=>'<style>'+readFileSync(join(raiz,file),'utf8')+'</style>');
html = html.replace(/src="\.\/(assets\/[\w-]+\.webp)"/g, (_,file)=>'src="data:image/webp;base64,'+readFileSync(join(raiz,file)).toString('base64')+'"');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => `<script type="importmap">${mapa}</script>`);
html = html.replace(/<script type="module" src="[^"]+"><\/script>/, () => `<script type="module">\n${juego}\n</script>`);

if(nombre==='Leyenda7' && vozXTTS) {
  const motor=readFileSync(join(raiz,'audio/LICENCIA-XTTS.txt'),'utf8').includes('OpenVoice V2')?'OpenVoice V2 y XTTS-v2':'XTTS-v2';
  const nota='<p>Voz de MARK clonada con '+motor+' para uso no comercial. Coqui Public Model License 1.0 en https://tts-hub.github.io/cpml/LICENSE.txt</p>';
  html=html.replace('<form method="dialog">',nota+'<form method="dialog">');
}
const unico = join(dist, nombre+'.html');
writeFileSync(unico, html);
if (nombre==='Leyenda7')writeFileSync(join(dist,'TiroLibre.html'),html); // ruta histórica de la entrega

const zip = crearZip([{ nombre: 'index.html', datos: Buffer.from(html) }]);
const archivoZip = join(dist, nombre+'.zip');
writeFileSync(archivoZip, zip);

console.log(`Módulos: ${orden.length}`);
console.log(`Listo:\n  ${unico}  (${kb(statSync(unico).size)})\n  ${archivoZip}  (${kb(zip.length)})`);
}

// Lista de archivos públicos. Los proyectos de voz, muestras y evidencias quedan fuera.
const entrega=[];
function incluir(ruta,nombre) {
  entrega.push({nombre,datos:readFileSync(join(raiz,ruta))});
}
incluir('dist/Leyenda7.html','index.html');
incluir('dist/EstudioEscenas.html','EstudioEscenas.html');
incluir('README.md','README.md');
if (vozXTTS) incluir('audio/LICENCIA-XTTS.txt','codigo/audio/LICENCIA-XTTS.txt');
for(const f of ['README.md','LICENSE','index.html','estudio.html','exportar.mjs','recursos.mjs','servidor.mjs','hornear-jugadores.mjs','h2-test.mjs','docs/ARQUITECTURA.svg','arte/copa.py','ACTUALIZAR.cmd','assets/mark.webp','vendor/three-LICENSE','audio/LEEME.txt','logos/LEEME.txt','YouTube.bat','YouTube.command','abrir_estudio.py'])incluir(f,'codigo/'+f);
function directorio(ruta,patron,recursivo=false){
  for(const item of readdirSync(join(raiz,ruta),{withFileTypes:true})){
    const f=ruta+'/'+item.name;
    if(recursivo && item.isDirectory())directorio(f,patron,true);
    if(item.isFile() && patron.test(item.name))incluir(f,'codigo/'+f);
  }
}
directorio('tests',/\.(py|mjs)$/i,true);
directorio('assets',/^(anthony\.png|anuncio\.mp3|benchips\.mp3)$/);
directorio('src',/\.(js|css)$/i,true);
directorio('vendor',/\.js$/i,true);
directorio('logos',/\.(png|jpe?g|webp)$/i);
directorio('audio',/^(inicio|gol|pase|tiro|atajada|poste|salida|final|falta|quite|lluvia|minuto)(-\d+)?\.(mp3|ogg|wav)$/i);
writeFileSync(join(dist,'Entrega-Git.zip'),crearZip(entrega));
function kb(n) { return n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB'; }

function crearZip(archivos) {
  const tabla = new Uint32Array(256).map((_, n) => {
    let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
  });
  const crc32 = (buf) => { let c = ~0; for (const b of buf) c = tabla[(c ^ b) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const locales = [], centrales = []; let offset = 0;
  for (const { nombre, datos } of archivos) {
    const n = Buffer.from(nombre), comp = deflateRawSync(datos, { level: 9 }), crc = crc32(datos);
    const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6);
    loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(datos.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(datos.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    locales.push(loc, n, comp); centrales.push(cen, n);
    offset += loc.length + n.length + comp.length;
  }
  const central = Buffer.concat(centrales);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, central, fin]);
}
