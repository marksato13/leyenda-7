/** node tests/narrador.mjs · Bus de eventos y orden del exportador, con salida de audio simulada. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { crearEventos } from '../src/motor/eventos.js';
import { EQUIPOS, NARRADOR, RELATOS } from '../src/config.js';

let reloj=0;
const fuentes=[],efectos=[];
const nodo=()=>({connect(destino){return destino},disconnect(){}});
const ctx={
  get currentTime(){return reloj/1000},
  createGain(){return {...nodo(),gain:{setValueAtTime(){},linearRampToValueAtTime(){},
    cancelScheduledValues(){},setTargetAtTime(){}}}},
  createBufferSource(){return {...nodo(),start(t){this.inicio=t;fuentes.push(this)},stop(t){this.fin=t}}}
};
globalThis.audioPrueba={ctx,efectos,esperas:new Map()};
globalThis.window={};
globalThis.document=new EventTarget();
globalThis.addEventListener=()=>{};
Object.defineProperty(globalThis,'performance',{value:{now:()=>reloj}});
registerHooks({
  load(url,ctx,next){
    if(url.endsWith('/src/audio/mezcla.js'))return {format:'module',shortCircuit:true,source:`
      export const activarAudio=()=>audioPrueba, estaMudo=()=>false, atenuar=()=>{},
        precargar=url=>audioPrueba.esperas.get(url)||url, efecto=clave=>audioPrueba.efectos.push(clave);
    `};
    return next(url,ctx);
  }
});
const {conectarNarrador,crearSelector}=await import('../src/juego/narrador.js');
function cargar(clave,n){
  const archivos=Array.from({length:n},(_,i)=>clave+(i?'-'+(i+1):'')+'.mp3');
  NARRADOR[clave]=archivos.sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));
}
for(const k of ['inicio','pase','tiro','atajada'])cargar(k,2);
cargar('gol',5);cargar('final',3);cargar('quite',1);
const peru=EQUIPOS[0],mark={equipo:0,apodo:'MARK',numero:7};
const segundo={equipo:0,apodo:'DIEGO',numero:8};
const rival={equipo:1,apodo:'MARK',numero:7};
let eventos=crearEventos();
conectarNarrador(eventos);
const disparar=async (clave,e={})=>{eventos.emitir(clave,e);await Promise.resolve()};
async function contar(clave,archivo,datos){
  const n=fuentes.length;
  await disparar(clave,datos);
  assert.equal(fuentes.length,n+Number(!!archivo),clave+' · '+archivo);
  if(archivo)assert.equal(fuentes.at(-1).buffer,archivo+'.mp3');
}
async function acabar(ms=2000){
  reloj+=ms;fuentes.at(-1).onended();await Promise.resolve();
}
const cortar=()=>document.dispatchEvent(new Event('cortarRelato'));
await contar('inicio','inicio');
await contar('inicio',null);
await acabar();
await contar('inicio',null,{trasGol:true});
await contar('pase',null);
reloj+=13000;
await contar('pase','pase');
await contar('tiro',null);
await acabar();
await contar('atajada',null);
reloj+=1400;
await contar('quite',null);
await contar('tiro','tiro');
await contar('atajada',null);
await acabar(600);
assert.equal(fuentes.at(-1).buffer,'atajada.mp3');
await acabar();
reloj+=2000;
await contar('tiro','tiro-2');
await contar('atajada',null);
await acabar(1800);
assert.equal(fuentes.at(-1).buffer,'tiro-2.mp3','Descartar una reacción tardía');
assert.equal(efectos.filter(c=>c==='atajada').length,3,'Conservar los sonidos físicos');
console.log('Apertura, saque, pausas entre jugadas y reacciones breves OK');

async function gol(archivo,equipo,autor,marcador){
  await contar('gol',archivo,{equipo,autor,marcador});
}
await gol('gol-5',0,mark,[1,0]);await acabar();
await gol('gol-4',1,rival,[1,1]);await acabar();
await gol('gol',0,mark,[1,1]);await acabar(); // ensayo sin puntos
await gol('gol-2',1,rival,[1,2]);await acabar();
await gol('gol-4',0,segundo,[2,2]);await acabar();
await gol('gol-3',0,segundo,[3,2]);await acabar();
await gol('gol',1,mark,[3,3]);await acabar(); // autogol
await gol('gol-3',0,{...mark,apodo:'JUAN'},[4,3]);await acabar();
await gol('gol-2',0,{...mark,numero:9},[5,3]);await acabar(); // no repetir especial
await gol('gol-5',0,mark,[6,3]);
const ultimo=fuentes.at(-1);
await contar('final',null,{marcador:[6,3]});
await contar('tiro',null);
assert.equal(ultimo.fin,undefined,'El final no interrumpe el grito');
await acabar(3200);
assert.equal(fuentes.at(-1).buffer,'final-3.mp3');
assert.ok(fuentes.at(-1).inicio>ctx.currentTime);
await acabar();
await contar('inicio','inicio-2');await acabar();
await contar('final','final-2',{marcador:[0,0]});await acabar();
await contar('final','final',{marcador:[1,2]});await acabar();
EQUIPOS[0]={nombre:'Club de Lima',corto:'LIM'};
await gol('gol',0,mark,[1,0]);await acabar();
await contar('final','final',{marcador:[1,0]});await acabar();
EQUIPOS[0]=peru;
console.log('Perú, visita, club, empate, dorsal, apodo, autogol, práctica y tres cierres OK');

let liberar;
const promesa=new Promise(res=>{liberar=res});
audioPrueba.esperas.set('gol-5.mp3',promesa);
const antes=fuentes.length;
await gol(null,0,mark,[2,0]);
await contar('final',null,{marcador:[2,0]});
cortar();liberar('gol-5.mp3');await Promise.resolve();
assert.equal(fuentes.length,antes,'El menú cancela la decodificación y la despedida pendiente');
cargar('gol',3);cargar('final',2);
eventos=crearEventos();conectarNarrador(eventos);
for(const nombre of ['gol-2','gol-3','gol']){
  await gol(nombre,1,rival,[1,2]);await acabar();
}
await contar('final','final-2',{marcador:[1,2]});await acabar();
await contar('final','final',{marcador:[1,2]});await acabar();
console.log('Cancelación durante decodificación y rotación del paquete anterior OK');

// Las referencias de escucha jamás deben narrar jugadas reales ni atribuir goles.
for(const k of ['poste','minuto','falta','lluvia'])cargar(k,1);
cargar('gol',5);cargar('final',3);
const soloMenu=['ramon','alturas','farfan','cubillas','nosganan','clasificar'];
const variantes=['area','animas','patria','chile','hora','nada','parada','palo','tiempo','parpadear','ajustado'];
for(const k of [...soloMenu,...variantes,'anuncio','benchips'])RELATOS[k]=k;
const elegir=crearSelector();
assert.equal(elegir('gol',{equipo:0,autor:mark,marcador:[1,0]}),'gol-5.mp3');
assert.equal(elegir('final',{marcador:[1,0]}),'chile');
assert.equal(elegir('final',{marcador:[0,1]}),'final.mp3');
assert.equal(elegir('final',{marcador:[2,2]}),'final-2.mp3');
assert.equal(elegir('minuto',{marcador:[2,3]}),'ajustado');
assert.equal(elegir('minuto',{marcador:[1,1]}),'parpadear');
assert.equal(elegir('minuto',{marcador:[0,3]}),'tiempo');
assert.equal(elegir('gol',{equipo:0,autor:segundo,marcador:[2,0],enArea:true}),'area');
assert.equal(elegir('gol',{equipo:1,autor:rival,marcador:[2,1],angulo:true}),'animas');
assert.equal(elegir('gol',{equipo:0,autor:segundo,marcador:[3,1]}),'patria');
assert.equal(elegir('atajada',{atrapada:true}),'nada');
assert.notEqual(elegir('atajada',{atrapada:false}),'nada');
assert.equal(elegir('poste'),'palo');
assert.equal(elegir('falta'),'parada');
const usados=new Set();
for(const marcador of [[0,0],[1,0],[0,1],[5,1],[1,1]]){
  for(let t=0;t<24;t++)for(const clave of Object.keys(NARRADOR)){
    const equipo=t%2,autor=equipo?rival:mark;
    const v=elegir(clave,{equipo,autor,marcador,atrapada:!!(t%3),enArea:t%4===0,angulo:t%5===0});
    usados.add(v);
    if(v==='chile')assert.ok(clave==='final'&&marcador[0]>marcador[1]);
    if(v==='patria')assert.ok(clave==='gol'&&equipo===0&&marcador[0]>0);
  }
}
for(const k of [...soloMenu,'anuncio','benchips'])assert.ok(!usados.has(k),k);
EQUIPOS[1]={nombre:'Argentina',corto:'ARG'};
assert.notEqual(crearSelector()('final',{marcador:[2,0]}),'chile');
console.log('Relato peruano, ubicación del gol, marcador y seis homenajes fuera del partido OK');
