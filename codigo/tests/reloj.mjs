import assert from 'node:assert/strict';
import { crearBucle } from '../src/motor/bucle.js';

let cuadro, cambiar, pasos = 0, segundos=0;
globalThis.document = { hidden: false, addEventListener(evento, fn) {
  assert.equal(evento, 'visibilitychange'); cambiar = fn;
} };
globalThis.requestAnimationFrame = fn => { cuadro = fn; };
const b = crearBucle({ paso(dt,tiempo) { assert.equal(dt, 1 / 120); pasos++; segundos+=tiempo; }, cuadro(dt) {
  assert.ok(dt >= 0 && dt <= .2);
} });
b.iniciar();
cuadro(0);
for (let i=1;i<=100;i++) cuadro(150*i);
assert.ok(Math.abs(pasos-1800)<=1);
assert.equal(b.fps,7, 'FPS reales a 150 ms por cuadro');
const inicio=segundos, previos=pasos;
for(let i=1;i<=8;i++)cuadro(15000+500*i);
assert.equal(pasos-previos,8*24);
assert.ok(Math.abs(segundos-inicio-4)<1e-6,'A 2 FPS transcurren cuatro segundos en ocho cuadros');
const antes = pasos;
cuadro(24000);
assert.ok(pasos-antes <= 24, 'limitar la recuperación ante una congelación');
document.hidden=true; cambiar();
document.hidden=false; cambiar();
const alVolver=pasos;
cuadro(44000);
assert.equal(pasos, alVolver);
cuadro(44050);
assert.ok(Math.abs(pasos-alVolver-6)<=1);
b.pausa=true;
const pausado=pasos;
cuadro(44200);
assert.equal(pasos,pausado);
for(const hz of [60,75,90,120,144]){
  let pintados=0,reloj=0;
  const prueba=crearBucle({paso(dt,seg){reloj+=seg},cuadro(){pintados++}});
  prueba.limite=30;prueba.iniciar();cuadro(0);
  for(let i=1;i<=hz*10;i++)cuadro(i*1000/hz);
  assert.equal(pintados,300,'Diez segundos a 30 FPS en pantalla de '+hz+' Hz');
  assert.ok(Math.abs(reloj-10)<1e-6);
}
console.log('Reloj OK · 120 Hz, cuadros lentos, pausas, pestaña oculta y batería en cinco frecuencias');
