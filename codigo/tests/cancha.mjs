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
const {CAMPO,ARCO,BALON}=await import('../src/config.js');
const {sembrar}=await import('../src/motor/rng.js');
const dt=1/120;
const events=[];
const p=new Partido(new Scene(),{emitir:(nombre,datos)=>events.push({nombre,...datos})});
const b=p.balon,m=p.mando;
function run(n){for(let k=0;k<n;k++)p.paso(dt)}
function reset(){
 p.autopiloto=false;p.reiniciar();events.length=0;
}
// Pase con y sin dirección desde el saque. Soltar la dirección tras el contacto.
for (const [dz,receptor] of [[0,4],[1,4],[-1,3]]) {
 reset();run(112);m.dir.z=dz;m.pase=true;run(18);m.dir.z=0;
 const pases=events.filter(e=>e.nombre==='pase');
 assert.equal(pases.length,1);
 assert.equal(pases[0].a.i,receptor);
 assert.equal(p.activo,pases[0].a);
 run(170);assert.equal(b.dueno,p.activo);assert.equal(p.activo.i,receptor);
}
reset();m.pase=true;run(135);
assert.equal(events.filter(e=>e.nombre==='pase').length,1,'Espacio al inicio no se pierde ni se duplica');
console.log('Saque, pase neutral y ambas bandas OK');

reset();run(112);
const nueve=p.activo;
m.dir.x=1;m.sprint=true;run(35);
assert.ok(nueve.v.x>3.5 && b.dueno===nueve,'Conducción con sprint');
b.dueno=p.equipos[1][6];b.p.set(0,.11,0);nueve.p.set(.1,0,.1);
m.cambiar=true;p.controlUsuario(dt);m.cambiar=false;
const elegido=p.activo;
assert.notEqual(elegido,nueve);
p.cambioAutomatico();assert.equal(p.activo,elegido,'Respetar cambio manual');
p.t+=1.2;p.cambioAutomatico();assert.equal(p.activo,nueve);
m.tiroMantiene=true;p.controlUsuario(dt);assert.equal(p.carga,null,'Sin cargar cuando posee el rival');
console.log('Conducción, cambio manual y control de posesión OK');

// Campo vacío para aislar si el tiro entra en el marco, con el mismo Balon que en juego.
for (const distancia of [7,13,20]) for(const lateral of [-1,0,1]) {
 reset();p.estado='juego';b.quieto=false;b.dueno=nueve;
 nueve.p.set(CAMPO.largo/2-distancia-.4,0,0);b.colocar(nueve.p.x+.4,0);
 p.carga=1;m.tiroSuelta=true;m.dir.z=lateral;p.controlUsuario(dt);
 for(let k=0;k<20;k++){p.mover(nueve,dt);p.acciones(nueve,dt);p.conducir();b.paso(dt)}
 assert.equal(events.length,0,'El tiro espera al pie');
 p.mover(nueve,dt);p.acciones(nueve,dt);
 assert.equal(events[0]?.nombre,'tiro');
 for(let k=0;k<200&&!b.dentroArco;k++)b.paso(dt);
 assert.equal(b.dentroArco,1,'Remate al marco '+distancia+' m, lateral '+lateral);
 if(lateral)assert.ok(b.p.z*lateral>1.4,'Apunta al lado elegido');
}
reset();run(112);m.tiroSuelta=true;run(22);
assert.equal(events.filter(e=>e.nombre==='tiro').length,1,'Toque rápido');
console.log('Contacto y nueve remates a portería OK');

reset();p.estado='juego';b.quieto=false;
const portero=p.equipos[0][0];
portero.p.set(-30,0,0);b.p.set(-22,1,.2);b.v.set(-19,1,0);
p.vigilarTiro(portero);assert.equal(portero.tiroVisto,true);
const decision=portero.falla;
for(let k=0;k<30;k++)p.vigilarTiro(portero);
assert.equal(portero.falla,decision,'No volver a sortear cada cuadro');
portero.falla=0;b.p.set(-29.75,1,.2);b.ultimo=p.equipos[1][6];p.posesion();
assert.equal(portero.sostiene,true);assert.equal(events[0].nombre,'atajada');
portero.conduce=.3;m.pase=true;m.dir.set(1,0,1);p.controlUsuario(dt);
assert.equal(b.dueno,null);assert.equal(portero.sostiene,false);
assert.ok(b.v.x>0 && b.v.z>0);
assert.equal(events[1].nombre,'pase');
console.log('Arquero, atajada y salida dirigida OK');

reset();p.estado='juego';b.quieto=false;
for(const j of p.todos)j.p.set(15,0,15);
const defensa=p.equipos[1][1];defensa.p.set(0,0,0);
b.p.set(-.25,.11,.5);b.v.set(23,0,0);p.posesion();
assert.equal(b.v.x,23,'No hay rebote a medio metro del jugador');
b.p.set(-.24,.11,0);p.posesion();assert.ok(b.v.x<0,'Rebote cercano');
defensa.enfriar=0;nueve.p.set(-.8,0,0);b.p.set(-.18,.11,0);b.dueno=nueve;b.v.set(4,0,0);
p.posesion();assert.equal(b.dueno,defensa,'Cortar regate que pasa por el cuerpo');
console.log('Contacto real en carrera y balón rápido OK');

