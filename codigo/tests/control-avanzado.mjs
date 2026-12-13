/** Pruebas de jugabilidad a 120 Hz con el motor real, sin render. Node 24. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { crearBucle } from '../src/motor/bucle.js';
registerHooks({
  resolve(url, context, next) {
    if (url === 'three') return { url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true };
    return next(url, context);
  },
  load(url, context, next) {
    if (url.endsWith('/cuerpo.js')) return { format: 'module', shortCircuit: true,
      source: "import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=()=>{}, elegirDetalle=()=>{}" };
    if (url.endsWith('/balon3d.js')) return { format: 'module', shortCircuit: true,
      source: "import {Group} from 'three'; export const crearBalon3d=()=>new Group()" };
    return next(url, context);
  }
});

const { Partido } = await import('../src/juego/partido.js');
const { Scene } = await import('three');
const eventos = [];
const p = new Partido(new Scene(), { emitir: (nombre, datos) => eventos.push({ nombre, ...datos }) });
const b = p.balon, m = p.mando, j = p.activo, dt = 1 / 120;
const avanzar = n => { for (let i = 0; i < n; i++) p.paso(dt); };
function preparar() {
  p.reiniciar();
  p.estado = 'juego';
  p.todos.forEach((o, i) => o.p.set(-25 + i * 3, 0, 16));
  j.p.set(12, 0, 0);
  p.equipos[0][3].p.set(12, 0, -9);
  b.colocar(9.8, 0);
  b.quieto = false;
  b.v.set(10, 0, 0);
  b.ultimo = p.equipos[0][4];
  p.asignarReceptor(j);
  eventos.length = 0;
}

preparar();
m.dir.z = -1;
m.pase = true;
avanzar(1);
assert.equal(j.accion, null, 'El pase espera a que llegue el balón');
m.dir.z = 0;
avanzar(52);
const pases = eventos.filter(e => e.nombre === 'pase');
assert.equal(pases.length, 1);
assert.equal(pases[0].a?.i, 3, 'Conserva la banda al soltar el joystick');

for (const lado of [-1, 1]) {
  preparar();
  m.tiroMantiene = true;
  avanzar(8);
  m.tiroMantiene = false;
  m.dir.z = lado;
  m.tiroSuelta = true;
  avanzar(1);
  m.dir.z = 0;
  assert.equal(j.accion, null, 'No remata al aire');
  avanzar(45);
  const tiros = eventos.filter(e => e.nombre === 'tiro');
  assert.equal(tiros.length, 1);
  assert.ok(tiros[0].rapidez > 15.9 && b.v.z * lado > 1, 'Conserva potencia y dirección');
}
console.log('Pase y remate anticipados en ambas direcciones OK');

for (const causa of ['intercepción', 'desvío', 'espera', 'reinicio', 'cambio']) {
  preparar();
  m.pase = true;
  avanzar(1);
  assert.ok(p.primerToque);
  if (causa === 'intercepción') b.dueno = p.equipos[1][4];
  if (causa === 'desvío') b.ultimo = p.equipos[1][4];
  if (causa === 'espera') p.t += .31;
  if (causa === 'reinicio') p.reiniciar();
  if (causa === 'cambio') m.cambiar = true;
  p.controlUsuario(dt);
  assert.equal(p.primerToque, null, causa);
  assert.equal(j.accion, null, 'Sin acción involuntaria tras ' + causa);
}

preparar();
b.v.x = -10;
m.pase = true;
avanzar(1);
assert.equal(p.primerToque, null, 'El balón se aleja');
assert.equal(j.accion, null);
preparar();
m.dir.z = 1;
avanzar(3);
assert.ok(j.v.z > 0, 'La dirección explícita prevalece sobre la recepción asistida');
console.log('Cancelación de órdenes y movimiento manual OK');

preparar();
const [,, atras, delante] = p.equipos[0];
atras.p.set(9.5, 0, 0);
delante.p.set(12.4, 0, 0);
m.cambiar = true;
p.controlUsuario(dt);
assert.equal(p.activo, delante, 'Selecciona al defensor que puede llegar al punto de corte');
preparar();
j.yaw = 4 * Math.PI - .04;
j.mira = null;
j.v.set(0, 0, 3);
j.quiere.copy(j.v);
p.mover(j, dt);
assert.ok(Math.abs(j.yaw - Math.PI * 4) < 1e-6, 'Giro más corto incluso al completar varias vueltas');
console.log('Cambio defensivo y giro continuo OK');

function probarDePrimera(forma, equipo) {
  const avisos = [];
  const juego = new Partido(new Scene(), {emitir(tipo){ avisos.push(tipo); }});
  juego.alinear(forma);
  juego.dosLocal = equipo === 1;
  const ctl = equipo ? juego.control2 : juego;
  const j = ctl.activo, m = ctl.mando, a = j.ataca, b = juego.balon;
  const apoyo = juego.equipos[equipo][4];
  const pasos = n => { for(let i=0; i<n; i++) juego.paso(dt); };
  function preparar() {
    juego.reiniciar();
    juego.estado = 'juego';
    juego.saqueCentro = null;
    for(const o of juego.todos) {
      o.p.set(-23 + o.i*3,0,16-o.equipo*4);
      o.piensa = o.enfriar = 20;
    }
    j.enfriar = 0;
    j.p.set(0,0,0);
    apoyo.p.set(10*a,0,0);
    b.colocar(2.4*a,0);
    b.quieto = false;
    b.v.x = -10*a;
    b.ultimo = apoyo;
    juego.asignarReceptor(j);
    avisos.length = 0;
  }
  for(const lado of [-1,1]) {
    preparar();
    m.finta = true;
    m.dir.z = lado;
    pasos(1);
    m.dir.z = 0;
    assert.ok(ctl.primerToque?.finta);
    assert.equal(j.energia,1);
    assert.equal(j.fintaHasta,0);
    pasos(56);
    assert.equal(avisos.filter(t=>t==='finta').length,1);
    assert.ok(j.p.z*lado>.17,'Conserva la dirección aunque sueltes la palanca antes de recibir');
    assert.ok(b.dueno===j && j.energia<.95);
    assert.ok(!j.accion && !ctl.primerToque);
  }
  // Mismos 60 pasos de física. Incluir dos cuadros irregulares de 150 y
  // 200 ms que cruzan la recepción para detectar fintas dobles o perdidas.
  const salidas=[];
  for(const intervalos of [Array(60).fill(1/120),Array(15).fill(1/30),[.05,.15,.2,.1]]){
    preparar();
    m.dir.z=1;
    m.finta=true;
    const bucle=crearBucle({paso:(paso,reloj)=>juego.paso(paso,reloj)});
    for(const seg of intervalos)bucle.avanzar(seg);
    assert.equal(avisos.filter(t=>t==='finta').length,1,JSON.stringify([forma,equipo,intervalos.length,j.p,b.p,j.energia,j.otraFinta,b.dueno?.i,avisos]));
    assert.ok(b.dueno===j);
    salidas.push([j.p.x,j.p.z,b.p.x,b.p.z,j.energia]);
  }
  assert.deepEqual(salidas[0],salidas[1]);
  assert.deepEqual(salidas[0],salidas[2]);
  m.dir.z=0;
  for(const cancelar of ['cubrir','intercepción','agotamiento','recarga','cambio']) {
    preparar();
    m.finta = true;
    pasos(1);
    if(cancelar==='cubrir') m.proteger = true;
    if(cancelar==='intercepción') b.ultimo = juego.equipos[1-equipo][4];
    if(cancelar==='agotamiento') j.energia = .01;
    if(cancelar==='recarga') j.otraFinta = juego.t+1;
    if(cancelar==='cambio') m.cambiar = true;
    pasos(55);
    assert.ok(!avisos.includes('finta') && !avisos.includes('pase') && !avisos.includes('tiro'),cancelar);
    assert.equal(ctl.primerToque,null);
  }
  for(const tipo of ['tiro','pase']) {
    function medir(anticipar, atras) {
      preparar();
      if(atras) apoyo.p.x *= -1;
      function pedir() {
        if(tipo==='tiro') m.tiroSuelta = true;
        else { m.pase = true; m.destinatario = apoyo; }
      }
      if(anticipar) pedir();
      for(let i=0; i<30 && b.dueno!==j; i++) pasos(1);
      assert.ok(b.dueno===j && !j.accion);
      if(!anticipar) pedir();
      pasos(1);
      const contacto = j.accion.contacto;
      assert.ok(contacto>=.065 && b.dueno===j);
      pasos(25);
      assert.equal(avisos.filter(t=>t===tipo).length,1);
      return contacto;
    }
    const normal = medir(false,false), preparado = medir(true,false);
    assert.ok(normal-preparado>.03,'Una orden anticipada de frente acelera el contacto');
    if(tipo==='pase') assert.equal(medir(false,true),medir(true,true),'De espaldas se conserva el giro');
  }
  console.log(forma, 'mando', equipo+1, '· finta al recibir, cancelaciones y golpe de primera OK');
}
for(const forma of ['231','433']) for(const equipo of [0,1]) probarDePrimera(forma,equipo);
