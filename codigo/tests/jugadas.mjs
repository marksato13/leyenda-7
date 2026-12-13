/** Recepción de pases elevados y cambio defensivo. Node 24, simulación a 120 Hz. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,context,next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,context);
  },
  load(url,context,next) {
    if (url.endsWith('/cuerpo.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=()=>{}, elegirDetalle=()=>{}"};
    if (url.endsWith('/balon3d.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,context);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const eventos=[];
const p=new Partido(new Scene(),{emitir:(tipo,datos)=>eventos.push({...datos,tipo,detalle:datos.tipo})});
const b=p.balon,m=p.mando,j=p.activo,r=p.equipos[0][4],dt=1/120;
function preparar(){
  p.reiniciar();
  p.estado='juego';
  // Aislar los dos jugadores de la jugada sin desconectar posesión, contactos ni físicas.
  p.todos.forEach((o,i)=>{o.p.set(-25+i*3,0,18);o.piensa=120;o.enfriar=120;});
  j.enfriar=r.enfriar=0;
  b.quieto=false;b.viento=0;
  eventos.length=0;
}
function pase(dist,angulo,vel,viento){
  preparar();
  j.p.set(-12,0,0);j.v.x=vel;
  r.p.set(j.p.x+Math.cos(angulo)*dist,0,Math.sin(angulo)*dist);
  b.colocar(-11.6+vel*.06,0);b.dueno=b.ultimo=j;b.viento=viento;
  p.pasar(j,r);
  for(let i=0;i<14;i++)p.paso(dt);
  assert.equal(eventos.length,1);
  assert.equal(eventos[0].tipo,'pase');
  assert.equal(p.activo,r);
  assert.ok(p.caidaPase && b.v.y>0 && b.p.y<.4,'Predecir sin adelantar la trayectoria real');
}
let n=0;
for(const vel of [0,6.8]) for(const dist of [28,30,32,34]) for(const angulo of [-.35,0,.35]) for(const viento of [-1,0,1]){
  pase(dist,angulo,vel,viento);
  for(let i=0;i<360&&!b.dueno;i++)p.paso(dt);
  assert.ok(b.dueno===r,'Control tras pase de '+JSON.stringify({vel,dist,angulo,viento}));
  assert.ok(b.p.y<.62 && b.p.y>=.11,'Control a la altura del pie');
  assert.equal(eventos.length,1,'Sin eventos de la simulación auxiliar');
  n++;
}
console.log(n,'recepciones altas en carrera y en reposo, con viento a ambos lados OK');
pase(32,0,0,0);
m.dir.z=1;p.paso(dt);
assert.ok(r.v.z>0,'El movimiento manual manda sobre la asistencia');
m.dir.z=0;m.cambiar=true;p.paso(dt);
assert.ok(p.activo!==r && !p.receptor && !p.caidaPase,'Se puede renunciar a recibir');

preparar();
const defensor=p.equipos[0][2],rival=p.equipos[1][5],destino=p.equipos[1][6];
j.p.set(0,0,.8);defensor.p.set(-7,0,.5);rival.p.set(.4,0,0);destino.p.set(-15,0,0);
b.colocar(0,0);b.dueno=b.ultimo=rival;
m.cambiar=true;p.controlUsuario(dt);m.cambiar=false;
assert.equal(p.activo,defensor);
b.dueno=null;p.asignarReceptor(destino);p.cambioAutomatico();
assert.equal(p.activo,defensor,'El pase rival no cambia de defensor');
p.t+=1.2;p.cambioAutomatico();
assert.equal(p.activo,j,'El cambio automático vuelve a estar disponible');
p.activo=defensor;m.dir.z=1;defensor.v.z=2;p.cambioAutomatico();
assert.ok(p.activo===defensor,'Se puede cubrir una línea sin que el juego cambie de defensor');
m.dir.z=0;p.cambioAutomatico();
assert.ok(p.activo===j,'Al soltar la dirección vuelve la ayuda de cambio');
m.cambiar=true;p.controlUsuario(dt);
assert.equal(p.receptor,destino,'Cambiar de defensor no cancela el plan del atacante rival');
console.log('Prioridad del mando en recepción y cambio defensivo durante el pase rival OK');

const avanzar=n=>{for(let k=0;k<n;k++)p.paso(dt)};
preparar();
j.p.set(0,0,0);b.colocar(.4,0);b.dueno=b.ultimo=j;
m.dir.z=-1;m.filtrado=true;
avanzar(15);
assert.ok(b.v.z < -9 && Math.abs(b.v.x)<.1 && !p.receptor,'Filtrado libre al carril vacío');
assert.equal(eventos[0].detalle,'filtrado');
for(const lado of [-1,1]){
  preparar();
  j.p.set(6,0,16*lado);r.p.set(20,0,0);b.colocar(6.4,16*lado);b.dueno=b.ultimo=j;
  p.pasar(j,r,'centro');avanzar(14);
  assert.ok(b.w.y*lado < -18 && b.v.y>4,'Giro hacia la portería desde ambas bandas');
  assert.ok(p.caidaPase && Math.abs(p.caidaPase.x-20)<1.5 && Math.abs(p.caidaPase.z)<1.5,'Centro compensado');
  for(let k=0;k<360&&!b.dueno;k++)p.paso(dt);
  assert.ok(b.dueno===r,'Recepción del centro con comba');
}
preparar();
const reglasPrevias=p.reglasPro;
p.reglasPro=true;
j.p.set(7,0,0);b.colocar(7.4,0);b.dueno=b.ultimo=j;
p.equipos[1].forEach(o=>o.p.set(10,0,-9));
p.equipos[0].forEach(o=>{if(o!==j)o.p.set(12,0,0)});
r.p.set(3,0,4);
assert.ok(p.mejorCompanero(j,m.dir)===r,'El pase neutro selecciona un compañero habilitado');
assert.ok(p.destinoEspecial(j,m.dir,'filtrado')===r,'El filtrado neutro también respeta la línea');
m.dir.x=1;
assert.ok(p.destinoEspecial(j,m.dir,'filtrado')!==r,'El usuario aún puede arriesgar el pase adelantado');
p.reglasPro=reglasPrevias;
console.log('Cambio de defensor, pase al espacio, centros cerrados y asistencia ante fuera de juego OK');
for(const tipo of ['centro','filtrado'])for(const d of [7,15,24]){
  preparar();
  j.p.set(-12,0,0);r.p.set(-12+d,0,-2);
  b.colocar(-11.6,0);b.dueno=b.ultimo=j;
  m[tipo]=true;m.dir.x=1;
  avanzar(2);m.dir.x=0;
  assert.equal(m[tipo],false);
  avanzar(13);
  assert.equal(eventos[0].tipo,'pase');
  assert.equal(eventos[0].detalle,tipo);
  assert.equal(eventos[0].a,r);
  assert.equal(eventos[0].de,j);
  if(tipo==='centro')assert.ok(b.v.y>4);
  else assert.ok(b.v.y<=0 && b.v.x>10);
  for(let i=0;i<360 && !b.dueno;i++)p.paso(dt);
  assert.ok(b.dueno===r);
  if(tipo==='filtrado')assert.ok(r.p.x> -12+d+1,'Desmarque al espacio');
}
preparar();
j.p.set(0,0,0);b.colocar(.4,0);b.dueno=b.ultimo=j;
m.finta=true;avanzar(1);
assert.equal(m.finta,false);
m.finta=true;avanzar(45);
assert.ok(j.p.z>.14 && j.energia<1 && b.dueno===j);
assert.equal(eventos.filter(e=>e.tipo==='finta').length,1);
console.log('Centros, pases al espacio y finta sin repetición automática OK');

preparar();
b.dueno=null;
j.sprint=true;j.quiere.set(8,0,0);
p.bono=.15;
for(let k=0;k<120;k++)p.mover(j,dt);
assert.ok(j.v.x>9 && j.energia<.92);
for(let k=0;k<1200;k++)p.mover(j,dt);
assert.ok(j.v.x<7.2 && j.energia===0);
j.sprint=false;j.quiere.set(0,0,0);
for(let k=0;k<1100;k++)p.mover(j,dt);
assert.equal(j.energia,1);
p.bonoRival=.1;rival.sprint=true;rival.quiere.set(-8,0,0);
for(let k=0;k<120;k++)p.mover(rival,dt);
assert.ok(Math.abs(rival.v.x+8.8)<.01);
p.bono=p.bonoRival=0;
const base=p.posicion(r,true).x;
p.mentalidad=1;assert.ok(p.posicion(r,true).x>base);
p.mentalidad=-1;assert.ok(p.posicion(r,true).x<base);
p.mentalidad=0;
for(const f of ['231','321','222']){
  p.formacion=f;
  for(let i=1;i<=6;i++){
    p.titular=i;p.reiniciar();
    assert.equal(p.activo.i,i);
    assert.equal(p.reanuda.sacador.i,i);
    assert.ok(p.activo.distA(0,0)<.5);
  }
}
console.log('Energía, recuperación, bonos de ambos equipos, tres formaciones y seis titulares OK');

p.fijo=4;p.titular=6;p.formacion='231';p.reiniciar();
assert.equal(p.reanuda.sacador.i,4);
p.estado='juego';b.quieto=false;b.dueno=j;b.ultimo=j;
j.p.set(4,0,0);b.colocar(4.4,0);
m.pase=true;p.controlUsuario(dt);
assert.ok(j.accion?.receptor===r,'Pide pase al jugador que tiene la pelota');
p.cambioAutomatico();assert.ok(p.activo===r);
b.dueno=rival;m.pase=false;m.cambiar=true;
p.controlUsuario(dt);p.cambioAutomatico();assert.ok(p.activo===r);
p.fijo=0;

for(const lado of [0,1]){
  preparar();
  const [,,,pasador,receptor]=p.equipos[lado], rival=p.equipos[1-lado];
  const a=pasador.ataca;
  for(const [i,o] of rival.entries())o.p.set(a*(i===0?30:15),0,11);
  pasador.p.set(a*10,0,0);b.colocar(a*10.4,0);
  receptor.p.set(a*18,0,0);
  p.reglasPro=false;p.evaluarLinea(pasador,receptor);
  assert.equal(p.adelantado,null);
  p.reglasPro=true;
  p.exento=pasador;p.evaluarLinea(pasador,receptor);
  assert.equal(p.adelantado,null);
  p.evaluarLinea(pasador,receptor);
  assert.ok(p.adelantado===receptor && !eventos.length);
  receptor.enfriar=0;receptor.p.x=a*13;b.colocar(a*13,0);b.dueno=null;
  p.posesion();
  assert.equal(eventos[0].tipo,'fueraJuego');
  assert.equal(p.reanuda.equipo,1-lado);
  assert.equal(p.reanuda.tipo,'fueraJuego');
  p.evaluarLinea(pasador,receptor);
  assert.equal(p.adelantado,null);
}
preparar();
p.reglasPro=true;
j.p.set(.7,0,0);rival.p.set(0,0,0);rival.yaw=-Math.PI/2;
p.sancionar(j,rival);
assert.equal(j.amarillas,1);
p.sancionar(j,rival);
assert.deepEqual(eventos.filter(e=>e.tipo==='tarjeta').map(e=>e.color),['amarilla','roja']);
assert.ok(j.expulsado && p.activo!==j);
p.saqueInicial(0);p.actualizarVisual(0);assert.equal(j.cuerpo.raiz.visible,false);
p.reiniciar();assert.ok(!j.expulsado && !j.amarillas && j.cuerpo.raiz.visible);
console.log('Jugador fijo, petición de pase, fuera de juego en ambos sentidos, tarjetas y reinicio OK');

p.dosLocal=true;p.reiniciar();
const segundo=p.segundo;
assert.ok(p.manejado(j) && p.manejado(p.activo2));
p.actualizarVisual(0);assert.equal(p.marca2.visible,true);
p.saqueInicial(1);eventos.length=0;segundo.pase=true;
avanzar(140);
assert.equal(eventos.filter(e=>e.tipo==='pase' && e.de.equipo===1).length,1);
assert.equal(p.activo2.i,eventos.find(e=>e.tipo==='pase').a.i);
preparar();
const j2=p.activo2;
j.p.set(-10,0,-4);j2.p.set(4,0,2);
j2.enfriar=0;b.colocar(j2.p.x-.4,2);b.dueno=b.ultimo=j2;
m.dir.z=-1;segundo.dir.x=-1;segundo.tiroMantiene=true;avanzar(24);
assert.ok(j.v.z<0 && j2.v.x<0 && p.carga2>.2 && p.carga===null);
segundo.tiroMantiene=false;segundo.tiroSuelta=true;avanzar(26);
assert.ok(b.v.x<0 && p.carga2===null);
assert.equal(eventos.filter(e=>e.tipo==='tiro'&& e.j===j2).length,1);
assert.ok(!segundo.tiroSuelta);
p.reiniciar();
assert.equal(segundo.dir.lengthSq(),0);
p.dosLocal=false;p.actualizarVisual(0);
assert.ok(!p.manejado(j2) && !p.marca2.visible);
console.log('Amistoso local con dos mandos, cambio, pase en cola y tiro del segundo jugador OK');

const { Balon, frenadoCesped, reboteCesped } = await import('../src/motor/fisica.js');
function probarPasto(humedad){
  const pelota=new Balon();
  pelota.humedad=humedad;pelota.v.set(8,0,0);
  for(let k=0;k<360;k++)pelota.paso(dt);
  const avance=pelota.p.x;
  pelota.colocar(0,0);
  pelota.p.y=.12;pelota.v.set(10,-3,0);pelota.paso(dt);
  return {avance,vel:pelota.v.x,bote:pelota.v.y};
}
const seco=probarPasto(0),lluvia=probarPasto(1);
assert.ok(frenadoCesped(1)<frenadoCesped(0) && reboteCesped(1)<reboteCesped(0));
assert.ok(lluvia.avance>seco.avance && lluvia.vel>seco.vel && lluvia.bote<seco.bote);
console.log('Pase raso a 8 m/s tras 3 s. Seco',seco.avance.toFixed(2),'m, lluvia',lluvia.avance.toFixed(2),'m. Menor bote en lluvia OK');
for(const modo of ['duelo','automático','empate','derrota','agónico']){
  p.duracion=60;p.dosLocal=modo==='duelo';p.autopiloto=modo==='automático';
  preparar();p.reloj=50-2*dt;p.marcador=[0,modo==='empate'?0:1];
  avanzar(1);assert.equal(p.remontadaRestante,0);
  if(modo==='agónico')p.reloj=59;
  avanzar(3);
  const cartas=()=>eventos.filter(e=>e.tipo==='remontada');
  if(modo==='derrota' || modo==='agónico'){
    assert.equal(cartas().length,1);
    assert.equal(cartas()[0].bono,.1);
    if(modo==='agónico'){
      assert.ok(p.remontadaRestante<1);
      avanzar(121);assert.equal(p.remontadaRestante,0);
      continue;
    }
    const restante=p.remontadaRestante;
    assert.ok(restante>7.9 && restante<=8);
    p.reanudar('banda',0,0,12);avanzar(24);
    assert.equal(p.remontadaRestante,restante);
    p.estado='juego';j.quiere.set(6.2,0,0);j.v.set(0,0,0);j.sprint=false;
    for(let k=0;k<100;k++)p.mover(j,dt);
    assert.ok(Math.abs(j.v.x-6.82)<.001);
    p.marcador=[1,1];avanzar(1);assert.equal(p.remontadaRestante,0);
    p.marcador=[1,2];avanzar(1);assert.equal(p.remontadaRestante,0);
    assert.equal(cartas().length,1);
  }else assert.equal(cartas().length,0);
}
console.log('Remontada una vez desde el minuto 75, bonus, pausa, empate, límite de 90 y exclusión a dos jugadores OK');
p.reiniciar();p.autopiloto=false;p.duracion=60;p.estado='juego';p.reloj=49;p.marcador=[0,1];
p.actualizarRemontada();assert.equal(p.remontadaRestante,0);
p.reloj=50;p.dosLocal=true;p.actualizarRemontada();assert.equal(p.remontadaRestante,0);
p.dosLocal=false;p.actualizarRemontada();assert.equal(p.remontadaRestante,8);
p.reloj+=2;assert.equal(p.remontadaRestante,6);
p.marcador=[1,1];p.actualizarRemontada();p.marcador=[1,2];p.actualizarRemontada();assert.equal(p.remontadaRestante,0);
assert.ok(frenadoCesped(1)<frenadoCesped(0)&&reboteCesped(1)<reboteCesped(0));
console.log('Lluvia con menos frenado y bote. Remontada desde el 75, una vez y solo frente a la IA OK');

// El balón queda al alcance del pie, con oscilación perceptible al correr.
preparar();
j.p.set(-16,0,0);b.colocar(-15.6,0);b.dueno=b.ultimo=j;
m.dir.x=1;m.sprint=true;
avanzar(100);
const distancias=[];
for(let i=0;i<90;i++){
  avanzar(1);assert.ok(b.dueno===j);
  distancias.push(j.distA(b.p.x,b.p.z));
}
assert.ok(Math.max(...distancias)<1 && Math.max(...distancias)-Math.min(...distancias)>.025);
const antes=j.yaw;
m.dir.x=-1;
avanzar(1);
assert.ok(j.v.x>0 && Math.abs(j.yaw-antes)<.11,'Sin invertir la marcha instantáneamente');
avanzar(95);
assert.ok(j.v.x<-3 && b.dueno===j && j.distA(b.p.x,b.p.z)<1);
const fuerza=[];
for(const velocidad of [-4,0,5]){
  preparar();j.p.set(11,0,0);j.v.x=velocidad;b.colocar(11.4,0);b.dueno=b.ultimo=j;
  p.tirar(j,0,.70);fuerza.push(j.accion.vel.length());
}
assert.ok(fuerza[0]<fuerza[1] && fuerza[1]<fuerza[2] && fuerza[2]-fuerza[0]<2.3);
for(const lado of [-1,1]){
  preparar();
  const arq=p.equipos[1][0];arq.enfriar=0;
  arq.p.set(30,0,0);b.colocar(29.6,lado*.35);
  b.v.set(26,0,0);b.ultimo=j;
  p.posesion();
  assert.ok(!b.dueno && b.ultimo===arq && b.v.x<0 && b.v.z*lado>0 && b.v.length()<13);
  assert.equal(eventos.length,1);
  assert.ok(eventos[0].tipo==='atajada'&&!eventos[0].atrapada);
}
console.log('Zancada, frenado con giro de 180°, inercia del remate y desvío del arquero por ambos palos OK');

for (const lado of [-1,1]) {
  preparar();
  j.p.set(14,0,16*lado);
  b.colocar(14.4,16*lado);b.dueno=b.ultimo=j;
  for(const otro of p.equipos[0])if(otro!==j)otro.expulsado=true;
  m.dir.set(0,0,-lado);m.centro=true;
  avanzar(15);
  assert.ok(b.v.z*lado < -6 && b.v.y>5 && b.w.y*lado < -15 && !p.receptor);
  assert.equal(eventos[0].detalle,'centro');
}
const consumo = [];
for (const eje of [.75,.9,1]) {
  preparar();
  j.p.set(0,0,0);b.colocar(.4,0);b.dueno=b.ultimo=j;
  j.energia=1;
  m.dir.set(eje,0,0);m.sprint=true;
  avanzar(120);
  consumo.push(1-j.energia);
}
assert.ok(consumo[0]===0 && consumo[1]>0 && consumo[1]<consumo[2] && Math.abs(consumo[2]-.105)<1e-5);
console.log('Centros sin receptor y resistencia según recorrido de la palanca OK');

function iniciarPared(sprint) {
  preparar();
  p.reglasPro=false;
  j.p.set(-5,0,0);j.energia=1;
  r.p.set(-4.9,0,6);
  b.colocar(-4.55,0);b.dueno=b.ultimo=j;
  m.dir.set(0,0,1);m.sprint=sprint;m.pase=true;
  avanzar(1);m.dir.set(0,0,0);m.sprint=false;
  avanzar(14);
  assert.ok(p.receptor===r && p.activo===r);
}
iniciarPared(false);
assert.equal(p.pared,null);
iniciarPared(true);
assert.ok(p.pared?.corredor===j && p.pared.apoyo===r);
avanzar(111);
assert.ok(j.p.x>-.5 && b.dueno===r && p.mejorCompanero(r,m.dir)===j,'El pasador debe picar al espacio');
const libre=p.equipos[0][2];libre.p.set(-10,0,6);
m.dir.set(-1,0,0);
assert.equal(p.mejorCompanero(r,m.dir),libre);
m.dir.set(0,0,0);m.pase=true;avanzar(16);
assert.ok(p.activo===j && p.receptor===j && !p.pared,'Devolución al corredor');
for(let i=0;i<200&&!b.dueno;i++)p.paso(dt);
assert.ok(b.dueno===j,'Control de la devolución');
iniciarPared(true);
p.reglasPro=true;
p.equipos[1].forEach((o,i)=>{o.p.set(i===0?24:2,0,-17+i*3)});
avanzar(156);
assert.ok(j.p.x < p.lineaDefensiva(j.equipo),'Evitar el fuera de juego al desmarcarse '+j.p.x+' / '+p.lineaDefensiva(j.equipo));
b.colocar(rival.p.x,rival.p.z);b.dueno=b.ultimo=rival;
avanzar(1);assert.equal(p.pared,null);
iniciarPared(true);avanzar(290);
assert.equal(p.pared,null);
console.log('Pared en carrera, devolución, dirección manual, límite defensivo, robo y caducidad OK');

for(const carta of ['sin','remate','sprint']){
  preparar();p.carta=carta;p.dosLocal=false;p.autopiloto=false;
  p.reloj=p.duracion*.85;p.marcador[1]=1;
  p.actualizarRemontada();
  assert.ok((p.remontadaRestante>0)===(carta!=='sin'));
  b.colocar(14,0);j.v.set(0,0,0);
  p.tirar(j,0,1);
  assert.ok(Math.abs(j.accion.vel.length()-(carta==='remate'?31.9:29))<1e-5);
}
for(const forma of ['433','442','222','433','321']){
  const once=['433','442'].includes(forma);
  p.alinear(forma);p.reiniciar();
  p.autopiloto=true;
  avanzar(800);
  assert.equal(p.todos.length,once?22:14);
  assert.ok(p.todos.every(o=>isFinite(o.p.x+o.p.z)&&o.cuerpo.raiz.visible));
  assert.equal(p.plantel.flat().filter(o=>o.cuerpo.raiz.visible).length,p.todos.length);
}
console.log('Cambio de once a siete y cartas de remate, velocidad y sin ayuda OK');
