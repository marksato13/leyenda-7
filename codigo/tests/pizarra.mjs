/** Node 24 · rutas, ciclo de una pared y carreras falsas con la física real. */
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next){
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next){
    if(url.endsWith('/cuerpo.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearCuerpo=()=>({raiz:new Group()}),animar=()=>{},elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {crearPizarra}=await import('../src/juego/pizarra.js');
const {Scene}=await import('three');
const datos=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:key=>datos.get(key)??null,setItem:(k,v)=>datos.set(k,v)
},configurable:true});

const dt=1/120;
for(const forma of ['231','433','442']){
  datos.clear();
  const pases=[],mensajes=[];
  const p=new Partido(new Scene(),{emitir(tipo,d){if(tipo==='pase')pases.push([d.de.numero,d.a?.numero])}});
  p.alinear(forma);
  const q=crearPizarra(p,{avisar:t=>mensajes.push(t)});
  const equipo=p.equipos[0],j=equipo[6],r=equipo[4],b=p.balon;
  const avanzar=(n=1)=>{for(let i=0;i<n;i++)p.paso(dt)};
  function iniciar(){
    p.reiniciar();mensajes.length=pases.length=0;
    p.estado='juego';p.saqueCentro=null;
    for(const o of p.todos){
      o.p.set(o.equipo?26:-26,0,(o.i-5)*2.5);
      o.piensa=120;o.plan={tipo:'quieto'};o.v.set(0,0,0);o.quiere.set(0,0,0);
    }
    j.p.set(0,0,0);r.p.set(4,0,5);
    b.colocar(.42,0);b.quieto=false;b.dueno=b.ultimo=j;p.activo=j;
  }
  iniciar();
  const lista=[1,2,3].map((i,k)=>{
    const z0=-12+k*7;
    equipo[i].p.set(-11,0,z0);
    return {i,ruta:[{x:-5,z:z0},{x:-3,z:z0+4}]};
  });
  assert.equal(q.ordenar([...lista,{i:4,ruta:[{x:15,z:6}]}]),false);
  assert.equal(q.ordenar([{i:6,ruta:[{x:1,z:1}]}]),false);
  assert.equal(q.ordenar([{i:4,ruta:[{x:NaN,z:3}]}]),false);
  assert.ok(q.ordenar(lista));
  assert.equal(q.cantidad,3);
  avanzar(92);
  for(const {i,ruta} of lista){
    assert.ok(equipo[i].p.x>-10&&equipo[i].p.x<-4,'primera curva');
    assert.ok(Math.abs(equipo[i].p.z-ruta[0].z)<.6);
  }
  avanzar(190);
  for(const {i,ruta} of lista)assert.ok(equipo[i].distA(ruta[1].x,ruta[1].z)<1.5);
  assert.equal(q.cantidad,0);
  iniciar();
  assert.ok(q.guardar([4,0]));
  for(const invalido of [[0],[4,4],[99],[2,3,2,3,2],null])assert.equal(q.guardar(invalido),false);
  assert.deepEqual(q.secuencia,[4,0]);
  assert.ok(q.combo());avanzar(285);
  assert.deepEqual(pases,[[7,8],[8,7]]);
  assert.equal(q.enCombo,false);
  assert.ok(mensajes.includes('Combinación completa'),mensajes.join(' / '));
  iniciar();
  assert.ok(q.combo());avanzar(22);
  b.dueno=b.ultimo=p.equipos[1][4];avanzar();
  assert.equal(q.enCombo,false);
  assert.deepEqual(pases,[[7,8]],'La intercepción corta la combinación');
  iniciar();
  assert.ok(q.combo());p.mando.finta=true;avanzar();
  assert.equal(q.enCombo,false);
  assert.equal(pases.length,0);
  iniciar();
  p.equipos[1][1].p.set(6,0,6);
  assert.ok(q.engano());assert.equal(q.enEngano,true);
  assert.equal(q.engano(),false);
  avanzar(30);
  assert.ok(r.v.length()>0);
  assert.ok(p.equipos[1][1].v.length()>0,'El defensor cambia su marca');
  assert.equal(b.dueno,j);assert.equal(pases.length,0);
  p.reanudar('falta',0,0,0,j);
  assert.equal(q.cantidad,0);
  assert.ok(q.ordenar([{i:3,ruta:[{x:7,z:7}]}]));
  assert.equal(q.cantidad,1);
  p.saqueInicial(1);
  assert.equal(q.cantidad,0);
  assert.equal(q.combo(),false);
  assert.ok(q.guardar([4,3,0],7));assert.ok(q.guardar([10,4,0],11));
  const nuevo=crearPizarra(p);
  assert.deepEqual(nuevo.secuencia,equipo.length===7?[4,3,0]:[10,4,0]);
  console.log(forma,'· tres carreras, devolución al primer toque, intercepción, control manual, engaño, falta y memoria OK');
}
