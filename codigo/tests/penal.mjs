/** Penales de partido en ambas áreas, sin atajos en el vuelo del balón. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next) {
    if(url.endsWith('/cuerpo.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearCuerpo=()=>({raiz:new Group()}),animar=()=>{},elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const eventos=[],p=new Partido(new Scene(),{emitir:(tipo,d)=>eventos.push({tipo,d})});
const b=p.balon,dt=1/120;
const cuenta=tipo=>eventos.filter(e=>e.tipo===tipo).length;
function avanzar(n){for(let k=0;k<n;k++)p.paso(dt)}
function preparar(e,x=26,z=4) {
  p.reiniciar();p.estado='juego';eventos.length=0;
  const defensa=p.equipos[1-e][3], atacante=p.equipos[e][4], a=atacante.ataca;
  atacante.p.set(a*x,0,z);defensa.p.set(a*(x-.5),0,z);
  b.colocar(a*(x+.45),z);b.quieto=false;b.dueno=b.ultimo=atacante;
  p.sancionar(defensa,atacante);
}
for (const e of [0,1]) {
  const a=e?-1:1;
  p.reglasPro=true;
  for (const modo of ['manual','fijo','local','ia','auto']) {
    p.fijo=modo==='fijo'?6:0;
    p.dosLocal=modo==='local';
    p.autopiloto=modo==='auto';
    p.usuario=modo==='ia'||modo==='local'?1-e:e;
    preparar(e);
    const s=p.reanuda.sacador;
    assert.equal(p.reanuda.tipo,'penal');
    assert.equal(s.i,p.fijo||4);
    assert.deepEqual(eventos.filter(ev=>ev.tipo==='penal').map(ev=>ev.d.equipo),[e]);
    assert.equal(cuenta('tarjeta'),1);
    assert.ok(b.quieto && b.p.x===24*a && !b.p.z && !b.dueno);
    assert.equal(p.equipos[1-e][0].p.x,32*a);
    for(const j of p.todos)if(!j.arquero && j!==s)assert.ok(j.p.x*a<23);
    const posiciones=p.todos.map(j=>j.p.toArray());
    const ctl=p.usuario===e?p:p.control2, m=ctl.mando;
    m.pase=m.centro=m.filtrado=m.finta=m.cambiar=true;
    avanzar(48);
    const humano=!['ia','auto'].includes(modo);
    assert.equal(p.manejado(s),humano);
    if(humano){
      m.dir.set(0,0,-a);m.tiroMantiene=true;
      avanzar(65);
      assert.ok(ctl.carga>.58 && ctl.carga<.62);
      m.tiroMantiene=false;m.tiroSuelta=true;
      avanzar(18);
    } else avanzar(130);
    assert.deepEqual(p.todos.map(j=>j.p.toArray()),posiciones);
    assert.equal(p.reloj,0);assert.ok(b.quieto && s.accion?.clase==='tiro');
    assert.equal(cuenta('pase'),0);assert.equal(cuenta('tiro'),0);
    for(let k=0;k<25 && p.estado==='reanudar';k++)avanzar(1);
    assert.equal(p.estado,'juego');
    assert.equal(cuenta('tiro'),1);
    assert.ok(!b.quieto && b.ultimo===s && b.v.x*a>18);
    if(humano)assert.ok(b.v.z*a< -3);
    assert.equal(ctl.carga,null);
    avanzar(85);
    assert.ok(p.reloj>0 && p.marcador[e]<=1);
    assert.equal(cuenta('penal'),1);
  }
  p.usuario=e;p.fijo=0;p.dosLocal=p.autopiloto=false;
  preparar(e,23,12);assert.equal(p.reanuda.tipo,'penal');
  preparar(e,23,12.001);assert.equal(p.reanuda.tipo,'falta');
  preparar(e,22.99,0);assert.equal(p.reanuda.tipo,'falta');
  p.fijo=4;preparar(e,12,0);assert.equal(cuenta('falta'),1);
  p.reglasPro=false;preparar(e);assert.equal(cuenta('penal'),0);
  p.reglasPro=true;preparar(e);p.reiniciar();avanzar(150);
  assert.equal(p.estado,'juego');assert.equal(cuenta('tiro'),0);
}
console.log('Penal en ambos arcos · manual, fijo, 2.º jugador, IA, automático, contacto, área, tiro libre y reinicio OK');
