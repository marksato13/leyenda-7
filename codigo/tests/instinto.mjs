import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next){
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next){
    if(url.endsWith('/cuerpo.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearCuerpo=()=>({raiz:new Group()}), animar=(c,e)=>c.pose=e,elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {leerPases}=await import('../src/juego/instinto.js');
const {Scene}=await import('three');
for(const forma of ['231','433','442']){
  const p=new Partido(new Scene(),{emitir(){}});
  p.alinear(forma);p.reiniciar();p.estado='juego';p.saqueCentro=null;p.t=1;
  const j=p.activo,b=p.balon;
  j.p.set(0,0,0);j.yaw=Math.PI*.5;
  b.colocar(.4,0);b.dueno=b.ultimo=j;b.quieto=false;
  p.elegirPie(-1);p.conducir();
  assert.ok(b.v.z<0,'pelota por el lado izquierdo');
  p.elegirPie(1);p.conducir();
  assert.ok(b.v.z>0,'pelota por el lado derecho');
  p.tirar(j,0,.5);assert.ok(j.accion.giro.y>0);
  p.elegirPie(-1);assert.equal(p.pieDe(j),1,'no cambiar el pie en pleno remate');
  j.accion=null;p.tirar(j,0,.5);assert.ok(j.accion.giro.y<0);
  j.accion=null;p.elegirPie(-1);assert.equal(p.pie,0);
  const m=p.equipos[0][4];
  for(const o of p.equipos[0])if(o!==m&&o!==j)o.expulsado=true;
  for(const o of p.equipos[1])o.p.set(20,0,15);
  m.p.set(10,0,0);p.reglasPro=true;
  const base=leerPases(p,j)[0];
  assert.equal(base.m,m);assert.ok(leerPases(p,j,1)[0].prob>base.prob);
  p.equipos[1][3].p.set(5,0,0);
  assert.ok(leerPases(p,j)[0].prob<base.prob);
  m.p.x=24;assert.equal(leerPases(p,j).length,0);
  b.dueno=null;b.ultimo=m;b.p.set(2,0,0);
  p.elegirPie(1);p.t+=.16;p.actualizarVisual(0);
  assert.ok(j.cuerpo.pose.amagoPrevio>.99);
  console.log(forma,'lado de conducción, amago, remate, bloqueo, experiencia y fuera de juego OK');
}
