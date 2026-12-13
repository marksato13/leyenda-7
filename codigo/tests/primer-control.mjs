/** Control al pie, protección y opciones de ambos mandos. Node 24. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url, ctx, next) {
    if (url === 'three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href, shortCircuit:true};
    return next(url,ctx);
  },
  load(url, ctx, next) {
    if (url.endsWith('/cuerpo.js')) return {format:'module', shortCircuit:true,
      source:"import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=(c,e)=>c.ultima=e, elegirDetalle=()=>{}"};
    if (url.endsWith('/balon3d.js')) return {format:'module', shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido} = await import('../src/juego/partido.js');
const {Scene} = await import('three');
const dt = 1/120;

function probar(forma, equipo) {
  const p = new Partido(new Scene(), {emitir(){}});
  p.alinear(forma);
  p.dosLocal = equipo === 1;
  const ctl = equipo ? p.control2 : p, m = ctl.mando, b = p.balon;
  const j = ctl.activo, a = j.ataca, socio = p.equipos[equipo][4], rival = p.equipos[1-equipo][4];
  assert.deepEqual([p.asistenciaPase,p.cambioDefensa,p.tiempoCarga],['normal','auto',.9]);
  function preparar() {
    p.reiniciar();
    p.estado='juego';
    p.saqueCentro=null;
    p.t=2;
    for (const o of p.todos) {
      o.p.set(-a*18,0,-14+o.i*2);
      o.enfriar=20;
      o.piensa=60;
    }
    j.p.set(0,0,0);
    j.enfriar=socio.enfriar=rival.enfriar=0;
    b.colocar(a*.4,0);
    b.quieto=false;
    b.dueno=b.ultimo=j;
  }
  function avanzar(n) {
    for(let i=0;i<n;i++){
      p.t+=dt;
      p.controlUsuario(dt,ctl);
      p.mover(j,dt);
      p.conducir();
      b.paso(dt);
      p.posesion();
    }
    p.actualizarVisual(dt);
  }

  // Mismo pase a 12 m/s, con salida a ambos lados o sin tocar la palanca.
  for (const lado of [-1,0,1]) {
    preparar();
    b.dueno=null;
    b.ultimo=socio;
    b.v.x=-a*12;
    p.posesion();
    assert.equal(b.dueno,j);
    assert.ok(Math.abs(b.v.x+a*1.2)<1e-6,'El pie absorbe el 90 % de la velocidad relativa');
    m.dir.z=lado;
    avanzar(7);
    assert.ok(j.cuerpo.ultima.recepcion>.6 && j.cuerpo.ultima.recepcion<.8);
    const salida=b.p.z-j.p.z;
    if(lado) assert.ok(lado*salida>.07,'La salida ya responde antes de completar el giro');
    else assert.ok(Math.abs(salida)<1e-6,'Con la palanca centrada no hay desvío lateral');
    avanzar(16);
    assert.equal(j.cuerpo.ultima.recepcion,0);
    assert.equal(b.dueno,j);
    assert.ok(j.distA(b.p.x,b.p.z)<.65);
  }
  preparar();
  rival.p.set(a*1.3,0,0);
  m.proteger=m.sprint=true;
  avanzar(55);
  assert.equal(j.cuerpo.ultima.protegiendo,true);
  assert.ok(b.p.x*a<-.25 && b.p.x*a>-.4,'La pelota queda al lado opuesto del defensor');
  m.dir.z=1;
  avanzar(30);
  assert.ok(!j.sprint && j.v.length()>2 && j.v.length()<2.5);
  m.proteger=false;
  avanzar(24);
  assert.ok(!j.protegiendo && j.sprint && j.v.length()>4);
  m.proteger=true;
  avanzar(1);
  rival.p.set(b.p.x,0,b.p.z);
  p.posesion();
  p.actualizarVisual(dt);
  assert.equal(b.dueno,rival,'Sigue siendo posible robar el balón al jugador que lo cubre');
  assert.ok(!j.protegiendo && j.cuerpo.ultima.perdida===1);
  p.t+=.47;
  p.actualizarVisual(dt);
  assert.equal(j.cuerpo.ultima.perdida,0);

  preparar();
  m.dir.x=a;
  socio.p.set(3*a,0,9);
  assert.equal(p.mejorCompanero(j,m.dir),null);
  p.asistenciaPase='guiada';
  assert.equal(p.mejorCompanero(j,m.dir),socio,'La guía permite una salida oblicua');
  p.asistenciaPase='manual';
  socio.p.set(8*a,0,2);
  m.proteger=m.pase=true;
  p.controlUsuario(dt,ctl);
  assert.ok(!j.protegiendo && !j.accion.receptor && j.accion.vel.x*a>0 && j.accion.vel.z===0);
  j.accion=null;
  m.destinatario=socio;
  p.controlUsuario(dt,ctl);
  assert.equal(j.accion.receptor,socio,'Se respeta el destino explícito del mouse');
  j.accion=null;
  m.destinatario=null;
  m.pase=false;
  m.filtrado=true;
  p.controlUsuario(dt,ctl);
  assert.equal(j.accion.receptor,socio);
  assert.equal(j.accion.tipoPase,'filtrado');

  preparar();
  b.dueno=rival;
  rival.p.set(14*a,0,0);
  b.p.x=14*a;
  socio.p.set(12*a,0,0);
  p.cambioAutomatico(ctl);
  assert.equal(ctl.activo,socio);
  ctl.activo=j;
  p.cambioDefensa='manual';
  p.cambioAutomatico(ctl);
  assert.equal(ctl.activo,j);
  m.cambiar=true;
  p.controlUsuario(dt,ctl);
  assert.equal(ctl.activo,socio,'Se conserva la orden explícita de cambio');
  b.dueno=null;
  p.asignarReceptor(j);
  p.cambioAutomatico(ctl);
  assert.equal(ctl.activo,j,'El cambio defensivo manual no bloquea la recepción');

  for(const tiempo of [.65,.9,1.15]) for(const penal of [false,true]) {
    p.tiempoCarga=tiempo;
    preparar();
    if(penal) p.reanudar('penal',equipo,0,0,j);
    m.tiroMantiene=true;
    const pasos=Math.round(tiempo/dt);
    for(let i=1;i<=pasos+2;i++) {
      if(penal) p.pasoPenal(dt);
      else p.controlUsuario(dt,ctl);
      assert.ok(Math.abs(ctl.carga-Math.min(1,i/pasos))<1e-10);
    }
    assert.equal(ctl.carga,1);
  }
  assert.deepEqual([p.asistenciaPase,p.cambioDefensa,p.tiempoCarga],['manual','manual',1.15]);
  console.log(forma,'mando',equipo+1,'· recepción, protección, robo, asistencia, cambio y carga en juego y penales OK');
}
for(const forma of ['231','433']) for(const equipo of [0,1]) probar(forma,equipo);
