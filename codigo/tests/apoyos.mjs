/** Aislar líneas de pase y apoyos desde ambos lados de la cancha. */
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
const p=new Partido(new Scene(),{emitir(){}}), dt=1/120;
for (const e of [0,1]) {
  const s=e? -1:1, ataque=p.equipos[e],defensa=p.equipos[1-e];
  const conductor=ataque[1],punta=ataque[6],medio=ataque[4];
  p.reiniciar();p.estado='juego';p.autopiloto=true;p.reglasPro=false;
  for(const j of p.todos) j.p.set(-25*s,0,18);
  p.balon.colocar(0,0);p.balon.dueno=p.balon.ultimo=conductor;
  conductor.p.set(-.4*s,0,0);punta.p.set(12*s,0,0);
  defensa[1].p.set(9*s,0,0);
  const centro=p.posicion(punta,true);
  assert.equal(p.bloqueo(p.balon.p,centro,1-e),1);
  p.decidir(punta);
  assert.equal(punta.plan.tipo,'apoyo');
  assert.equal(p.bloqueo(p.balon.p,punta.plan,1-e),0,'Ofrecer un pase libre');
  assert.ok(Math.abs(punta.plan.z)>2);
  medio.p.set(-3*s,0,2);p.decidir(medio);
  assert.ok(medio.plan.x*s<0 && medio.plan.z>1,'Descarga detrás y al costado del portador');
  p.reglasPro=true;
  defensa[0].p.set(31*s,0,0);defensa[1].p.set(8*s,0,0);
  p.decidir(punta);
  assert.ok(punta.plan.x*s<=7.2);
  defensa[1].p.x=6*s;punta.p.x=7*s;
  p.seguirPlan(punta,dt);
  assert.ok(punta.quiere.x*s<0,'Reaccionar al adelanto de la línea');

  p.reglasPro=false;
  const presion=defensa[6],primero=defensa[4],segundo=defensa[3];
  presion.p.set(2*s,0,0);primero.p.set(6*s,0,3);segundo.p.set(7*s,0,-4);
  defensa[1].p.set(23*s,0,11);medio.p.set(13*s,0,-8);punta.p.set(13*s,0,8);
  p.decidir(presion);p.decidir(primero);p.decidir(segundo);
  assert.equal(presion.plan.tipo,'balon');
  for (const [j,r] of [[primero,punta],[segundo,medio]]) {
    assert.equal(j.plan.tipo,'corte');
    assert.ok(j.plan.marca===r,'Coberturas distintas');
    assert.ok(Math.abs(j.plan.x*r.p.z-j.plan.z*r.p.x)<1e-6);
    assert.ok(j.plan.x*s>0 && j.plan.x*s<13);
  }
  punta.expulsado=true;p.decidir(primero);
  assert.equal(primero.plan.tipo,'cubrir');
  p.autopiloto=false;p.dosLocal=true;
  if(e===0)p.activo=medio;else p.activo2=medio;
  medio.quiere.set(-s,0,0);p.decidir(medio);p.seguirPlan(medio,dt);
  assert.equal(medio.quiere.x,-s,'Respetar el control manual');
}
console.log('Ambos equipos · desmarque, descarga, fuera de juego, presión, dos coberturas, expulsión y prioridad manual OK');
