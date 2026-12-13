/** Festejo con el esqueleto real, sin depender de WebGL ni del audio. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next) {
    if (url.endsWith('/balon3d.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
globalThis.document={createElement:()=>({getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){},strokeText(){},fillText(){}
})})};
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const eventos=[], p=new Partido(new Scene(),{emitir:n=>eventos.push(n)});
function pasar(n){for(let i=0;i<n;i++) p.paso(1/120)}
for(const equipo of [0,1]) for(const propio of [false,true]) {
  p.fijo=6;p.reiniciar();p.estado='juego';eventos.length=0;
  const s=equipo===0?1:-1;
  const figura=p.equipos[equipo][6],apoyo=p.equipos[equipo][5],rival=p.equipos[1-equipo][0];
  figura.p.set(22*s,0,0);apoyo.p.set(18*s,0,3);
  rival.p.set(31*s,0,0);
  rival.accion={tipo:'estirada',t:.1,vz:0,lado:1,ataja:true};
  const fuera=p.equipos[equipo][4];fuera.expulsado=true;
  const autor=propio?rival:figura;
  p.balon.colocar(32.4*s,0);p.balon.ultimo=autor;p.balon.dentroArco=s;
  p.reglas();
  assert.equal(p.festejo.figura,figura);
  assert.equal(p.festejo.autogol,propio);
  assert.equal(p.festejo.autor,autor);
  assert.equal(fuera.metaGol,null);
  const inicial=apoyo.distA(p.festejo.x,p.festejo.z);
  p.mando.pase=true;p.mando.tiroSuelta=true;
  pasar(204);p.actualizarVisual(1/60);
  assert.ok(figura.saltoGol>.43 && figura.saltoGol<.45);
  assert.ok(figura.cuerpo.pelvis.position.y>1.22);
  assert.ok(figura.cuerpo.hombroI.rotation.z>1.8 && apoyo.cuerpo.hombroI.rotation.z>1.65);
  assert.ok(rival.cuerpo.cabeza.rotation.x>0);
  assert.ok(apoyo.distA(p.festejo.x,p.festejo.z)<inicial-4);
  assert.equal(p.activo,p.equipos[0][6]);
  assert.equal(p.reloj,0);
  assert.equal(p.balon.dueno,null);
  assert.equal(p.marca.visible,false);
  assert.deepEqual(eventos,['gol']);
  pasar(174);p.actualizarVisual(1/60,true);
  assert.equal(figura.saltoGol,0);
  assert.ok(apoyo.distA(figura.p.x,figura.p.z)<2);
  pasar(34);
  assert.equal(p.estado,'reanudar');
  assert.equal(p.reanuda.equipo,1-equipo);
  assert.equal(p.festejo,null);
  assert.equal(p.marcador[equipo],1);
  assert.ok(p.todos.every(j=>!j.saltoGol&&!j.metaGol));
}
console.log('Festejo OK · carrera, salto, reunión, rival, autogol, reloj, arquero, expulsión y saque en ambos arcos');
