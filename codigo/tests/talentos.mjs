/** Talentos sobre el mismo motor de física del partido. Node 24. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { crearTalentos } from '../src/juego/talentos.js';
import { crearEventos } from '../src/motor/eventos.js';

registerHooks({
  resolve(url,ctx,next){
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next){
    if(url.endsWith('/cuerpo.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=(c,e)=>c.pose=e, elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const { Partido }=await import('../src/juego/partido.js');
const { Scene }=await import('three');
const dt=1/120;
function perfil(forma,almacen){
  const eventos=crearEventos(),p=new Partido(new Scene(),eventos);
  const libre={activo:false},avisos=[];
  const api=crearTalentos({partido:p,eventos,libre,almacen,aviso:s=>avisos.push(s)});
  p.alinear(forma);p.reiniciar();
  const b=p.balon,[portero,,,,socio,,mark]=p.equipos[0],rival=p.equipos[1][4];
  function reiniciar(){
    p.reiniciar();p.estado='juego';p.saqueCentro=null;p.t=2;
    for(const j of p.todos){j.p.set(-20,0,-12+j.i*2);j.piensa=60;j.enfriar=45;j.v.set(0,0,0)}
    p.activo=mark;mark.enfriar=socio.enfriar=0;
    mark.p.set(0,0,0);mark.yaw=Math.PI/2;
    socio.p.set(7,0,0);socio.yaw=-Math.PI/2;
    b.quieto=false;b.dueno=mark;b.ultimo=mark;b.p.set(.45,.11,0);b.v.set(0,0,0);b.w.set(0,0,0);
  }
  function pasar(de,a){
    p.activo=de;
    b.dueno=b.ultimo=de;
    de.accion=a.accion=null;
    de.enfriar=a.enfriar=0;
    b.p.copy(de.p);b.p.x+=de.adelante.x*.45;b.p.y=.11;
    p.pasar(de,a);
    assert.ok(de.accion);
    p.acciones(de,.14);
    assert.ok(!b.dueno);
  }
  function recibir(a){
    b.p.copy(a.p);b.p.y=.11;b.v.set(5,0,0);p.posesion();
    assert.ok(b.dueno===a);p.activo=a;
  }
  reiniciar();
  return {p,eventos,b,api,avisos,libre,reiniciar,pasar,recibir,mark,socio,portero,rival};
}
for(const forma of ['231','433']){
  const almacen={getItem(){return this.s||null},setItem(_,s){this.s=s}};
  const {p,eventos,b,api,avisos,libre,reiniciar,pasar,recibir,mark:m,socio:s,rival:r}=perfil(forma,almacen);
  const xp=()=>api.progreso().xp;
  assert.equal(api.estado().nombre,'Pulmón de acero');
  assert.equal(api.estado().listo,true);
  assert.equal(api.equipar('tiro'),false);
  assert.equal(api.equipar('pase'),false);
  assert.equal(api.equipar('libre'),false);
  assert.equal(api.equipar('constructor'),false);
  m.energia=.19;
  assert.ok(api.activar());
  assert.equal(m.energia,1);
  assert.equal(api.activar(),false);
  m.energia=.2;
  p.mover(m,dt);
  assert.equal(m.energia,1);
  assert.equal(api.pulmon(r),false);
  eventos.emitir('finta',{j:r});assert.equal(xp().regate,0);
  p.mando.finta=true;p.controlUsuario(dt);
  assert.deepEqual(xp(),{tiro:0,pase:0,regate:1,libre:0});
  assert.equal(m.energia,1);
  p.t+=4.1;
  assert.equal(api.estado().activo,false);
  assert.equal(api.estado().restante,20);
  assert.equal(api.activar(),false);
  p.t+=20;
  assert.ok(api.estado().listo);
  libre.activo=true;
  assert.equal(api.activar(),false);
  assert.equal(api.pasoMira(),.1);
  eventos.emitir('tiro',{equipo:0});
  assert.equal(api.pasoMira(),.09);
  assert.equal(xp().tiro,0);
  libre.activo=false;

  reiniciar();
  m.apodo='MARK';s.apodo='Cano';
  pasar(m,s);recibir(s);
  assert.equal(xp().pase,1);
  assert.equal(api.progreso().socios[0].pases,1);
  pasar(s,m);recibir(m);
  assert.equal(api.equipar('pase'),true);
  assert.equal(api.activar(),true);
  assert.equal(api.precisionPase(),1);
  pasar(m,s);
  assert.equal(api.omitir(r),true);
  assert.equal(api.omitir(p.equipos[1][0]),false);
  assert.equal(api.omitir(s),false);
  r.p.set(1.5,0,0);r.enfriar=0;
  b.p.set(1.5,.11,0);b.v.set(9,0,0);p.posesion();
  assert.ok(!b.dueno);
  b.p.x=4.5;assert.equal(api.omitir(r),false);
  r.p.set(4.5,0,0);p.posesion();
  assert.ok(b.dueno===r);
  assert.equal(xp().pase,2);
  r.enfriar=20;
  pasar(s,m);recibir(m);pasar(m,s);recibir(s);
  assert.equal(api.progreso().socios[0].pases,4);
  assert.equal(api.progreso().socios[0].unidos,false);
  eventos.emitir('final');
  assert.ok(api.progreso().guardado);
  const siguiente=perfil(forma,almacen);
  assert.deepEqual(siguiente.api.progreso().xp,xp());
  assert.equal(siguiente.api.progreso().elegido,'pase');
  assert.equal(siguiente.api.progreso().socios[0].partidos,1);
  siguiente.p.cerrarTemporada=()=>{};
  assert.equal(siguiente.api.progreso().socios.length,0);
  reiniciar();pasar(m,s);recibir(s);
  assert.ok(api.progreso().socios[0].unidos);
  b.dentroArco=1;b.ultimo=s;b.p.x=p.campo.largo/2+1;
  p.reglas();
  assert.equal(api.dupla(s),true);assert.equal(api.dupla(m),true);
  assert.equal(api.dupla(r),false);
  p.actualizarVisual(dt);
  assert.ok(m.cuerpo.pose.dupla&&s.cuerpo.pose.dupla);
  assert.equal(avisos.some(v=>v.includes('Celebración')),true);

  reiniciar();
  for(let i=0;i<2;i++)eventos.emitir('tiro',{j:m});
  assert.equal(api.equipar('tiro'),true);
  assert.ok(api.activar());
  p.tirar(m,.48,.56);
  const velocidad=m.accion.vel.length(),giro=m.accion.giro.y;
  p.acciones(m,.23);
  assert.ok(Math.abs(b.v.length()-velocidad)<1e-8);
  assert.ok(b.w.y>giro+20);
  assert.equal(api.estado().activo,false);
  assert.equal(api.equipar('regate'),true);
  assert.equal(api.activar(),false);
  assert.deepEqual(xp(),{tiro:3,pase:5,regate:1,libre:1});

  for(const modo of ['dosLocal','autopiloto']){
    reiniciar();p[modo]=true;
    assert.equal(api.activar(),false);
    const antes=xp();
    eventos.emitir('finta',{j:m});eventos.emitir('tiro',{j:m});
    eventos.emitir('pase',{de:m,a:s});api.recibir(m,s);
    assert.deepEqual(xp(),antes);
    p[modo]=false;
  }
  console.log(forma,'· práctica por rama, talentos, recarga, tiro libre, pase protegido, duelo y festejo de dupla OK');
}
const sinPermiso=perfil('231',{getItem(){throw Error()},setItem(){throw Error()}});
sinPermiso.eventos.emitir('tiro',{j:sinPermiso.mark});
assert.equal(sinPermiso.api.progreso().guardado,false);
assert.equal(sinPermiso.api.progreso().xp.tiro,1);
for(const s of ['{','{"xp":{"pase":-1,"tiro":"42"},"pares":[null],"elegido":"pase"}']){
  const rota=perfil('231',{getItem(){return s},setItem(){}});
  assert.equal(rota.api.progreso().elegido,'regate');
  assert.equal(rota.api.progreso().xp.tiro,0);
}
console.log('Almacenamiento bloqueado, datos dañados y recuperación del perfil OK');
