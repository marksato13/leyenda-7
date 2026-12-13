/** Node 24. Ensayos sin GPU. Doble mínimo solo para mallas que necesitan Canvas. */
import { registerHooks } from 'node:module';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const three = new URL('../vendor/three.module.min.js',import.meta.url).href;
registerHooks({
  resolve(url,context,next) {
    if(url==='three')return {url:three,shortCircuit:true};
    if(url.startsWith('three/addons/'))return {url:new URL('../vendor/'+url.slice(6),import.meta.url).href,shortCircuit:true};
    return next(url,context);
  },
  load(url,context,next) {
    if(url.endsWith('/cuerpo.js'))return {format:'module',shortCircuit:true,source:"import {Group} from 'three'; export const crearCuerpo=o=>({raiz:new Group(),o}), animar=()=>{}, elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js'))return {format:'module',shortCircuit:true,source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    if(url.endsWith('/estadio.js'))return {format:'module',shortCircuit:true,source:readFileSync(new URL(url),'utf8')+'\nexport { arco };'};
    return next(url,context);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene,Vector3}=await import('three');
const {arco}=await import('../src/mundo/estadio.js');
const {sembrar}=await import('../src/motor/rng.js');
let eventos=[];
const p=new Partido(new Scene(),{emitir:(nombre,datos)=>eventos.push({nombre,datos})});
assert.equal(p.activo.cuerpo.o.nombre,'MARK');
function simular(){
  eventos=[];p.autopiloto=true;p.reiniciar();
  for(let i=0;i<120*600 && p.estado!=='final';i++) p.paso(1/120);
  assert.equal(p.textoReloj,'90:00');
  assert.equal(eventos.filter(e=>e.nombre==='gol').length,p.marcador[0]+p.marcador[1]);
  assert.equal(eventos.filter(e=>e.nombre==='falta').length,0);
  return [p.t,p.marcador,...p.todos.map(j=>j.p.toArray()),p.balon.p.toArray()];
}
const una=simular();assert.deepEqual(simular(),una);
console.log('Reinicio y 90:00 OK',una.slice(0,2));
p.reiniciar();p.autopiloto=false;p.estado='juego';
const j=p.equipos[1][3], b=p.balon;
p.activo.p.set(11,0,-2); j.p.set(12,0,-2);
b.dueno=p.activo;b.quieto=false;b.p.set(11.42,.11,-2);p.barrer(j);
sembrar(1000);
for(let i=0;i<100;i++)p.acciones(j,1/120);
assert.deepEqual(eventos.filter(e=>e.nombre==='falta'),[{nombre:'falta',datos:{distancia:21,lateral:-2}}]);
console.log('Falta OK');
b.dueno=null;b.p.set(11.75,1.3,-2);b.v.set(21,0,0);j.v.set(0,0,0);p.contactoCuerpo();
assert(b.v.x<0 && b.p.x<11.7);
console.log('Rebote torso OK');
for(const lado of [-1,1]){
 const anim={redes:[]},g=arco(lado,anim);
 const pos=g.children.at(-1).geometry.attributes.position.array, inicial=pos.slice();
 const pelota=new Vector3(lado*33.29,1,.6);
 for(let i=0;i<10;i++)anim.redes[0](pelota,1/120);
 assert.notDeepEqual(pos,inicial);
 const amplitud=pos.reduce((m,x,i)=>Math.max(m,Math.abs(x-inicial[i])),0);
 assert(amplitud>.05 && amplitud<1);
 for(let i=0;i<245;i++)anim.redes[0](pelota,1/120);
 assert.deepEqual(pos,inicial);console.log('Red OK',lado,amplitud);
}


