/** Respuesta del jugador en ambos formatos y con el segundo mando. Node 24. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next){
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next){
    if(url.endsWith('/cuerpo.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=()=>{}, elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js'))return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const {JUGADOR}=await import('../src/config.js');
const dt=1/120;
const {velocidadAlPie}=await import('../src/motor/fisica.js');
function golpeos(forma,equipo){
  const sucesos=[];
  const p=new Partido(new Scene(),{emitir(tipo){sucesos.push(tipo)}});
  p.alinear(forma);p.dosLocal=equipo===1;
  const ctl=equipo?p.control2:p,b=p.balon;
  const j=ctl.activo,a=j.ataca,r=p.equipos[equipo][4];
  function listo(){
    p.reiniciar();p.estado='juego';p.saqueCentro=null;p.t=0;
    for(const o of p.todos){o.p.set(-22+o.i*3,0,15);o.enfriar=30;o.piensa=60}
    j.p.set(0,0,0);j.enfriar=r.enfriar=0;
    b.colocar(.4*a,0);b.quieto=false;b.dueno=b.ultimo=j;sucesos.length=0;
  }
  for(const d of [3,6,11,18,24])for(const humedad of [0,1]){
    listo();
    b.humedad=humedad;r.p.set((d+.4)*a,0,0);
    p.pasar(j,r);
    assert.equal(j.accion.vel.y,0);
    assert.ok(Math.abs(j.accion.vel.length()-velocidadAlPie(d,humedad))<1e-6);
    assert.ok(d>6||j.accion.contacto<.1);
    for(let i=0;i<20&&!sucesos.length;i++)p.acciones(j,dt);
    assert.deepEqual(sucesos,['pase']);
    for(let i=0;i<470 && a*b.p.x<d+.4;i++)b.paso(dt);
    assert.ok(Math.abs(b.v.length()-Math.min(9.1,4.8+.29*d))<(humedad?.4:.08));
  }
  for(const v of [-5,0,5]){
    listo();r.p.set(6*a,0,0);r.v.set(v*a,0,0);
    p.pasar(j,r);
    const x=a*j.accion.objetivo.gx;
    if(v<0)assert.ok(x>3.1 && x<6,'Evitar el pase detrás de quien viene a recibir');
    if(v>0)assert.ok(x>8 && x<10,'Anticipar la carrera del compañero');
    if(v===0)assert.equal(x,6);
  }
  let previo=0;
  for(const carga of [0,.5,1]){
    listo();b.humedad=0;
    p.tirar(j,.8,carga);
    assert.ok(j.accion.contacto>previo);previo=j.accion.contacto;
    assert.ok(carga===.5?Math.abs(j.accion.giro.y)>12:Math.abs(j.accion.giro.y)<6);
    for(let i=0;i<22;i++)p.acciones(j,dt);
    assert.deepEqual(sucesos,['tiro']);
    assert.ok(b.v.x*a>0 && b.v.z>0);
  }
}
for(const forma of ['231','433'])for(const equipo of [0,1])golpeos(forma,equipo);
console.log('Pase al pie en seco y lluvia, anticipación y contacto de tres tipos de remate OK');
function medir(forma,equipo){
  const sucesos=[];
  const p=new Partido(new Scene(),{emitir(tipo){sucesos.push(tipo)}});
  p.alinear(forma);p.dosLocal=equipo===1;
  const ctl=equipo?p.control2:p,m=ctl.mando,b=p.balon;
  const j=ctl.activo,a=j.ataca;
  function preparar(){
    p.reiniciar();p.estado='juego';p.saqueCentro=null;
    j.p.set(0,0,0);j.zancada=0;
    b.colocar(.4*a,0);b.quieto=false;b.dueno=b.ultimo=j;
    m.dir.set(a,0,0);m.sprint=true;sucesos.length=0;
  }
  const distancia=()=>j.distA(b.p.x,b.p.z);
  function pasos(n){
    for(let i=0;i<n;i++){
      p.t+=dt;p.controlUsuario(dt,ctl);p.mover(j,dt);p.acciones(j,dt);p.conducir();b.paso(dt);p.limpiarPulsos();
      assert.ok(b.dueno===j && b.enSuelo && distancia()<=1.05);
    }
  }
  const medirPasos=condicion=>{
    let n=0;
    while(!condicion()&&n<240){pasos(1);n++}
    assert.ok(n<240);
    return Math.round(1000*n*dt);
  };
  preparar();
  const arranque=medirPasos(()=>a*j.v.x>=4);
  assert.ok(arranque>=200 && arranque<=270,'Arranque gradual, hasta 270 ms para 4 m/s');
  pasos(70);
  const toques=[];
  for(let n=0;n<96;n++){pasos(1);toques.push(distancia())}
  const amplitud=Math.max(...toques)-Math.min(...toques);
  assert.ok(amplitud>.10 && amplitud<.2 && Math.max(...toques)<.95,'Toques alternos y dentro del alcance');
  assert.ok(Math.abs(a*j.v.x-JUGADOR.sprint*.9)<1e-6);
  const x=j.p.x;
  m.dir.set(0,0,0);
  const frenada=medirPasos(()=>j.v.length()<.1);
  const derrape=Math.abs(j.p.x-x);
  assert.ok(frenada>=280 && frenada<=350 && derrape>1 && derrape<1.25,'La frenada conserva inercia');
  pasos(72);assert.ok(distancia()>.36 && distancia()<.43,'Control en reposo');
  preparar();pasos(100);
  m.dir.set(0,0,1);
  const giro=medirPasos(()=>j.v.z>=j.v.x*a);
  assert.ok(giro>=190 && giro<=280,'Apoyo antes del cambio de carril');
  preparar();pasos(100);
  m.dir.set(-a,0,0);pasos(1);
  assert.ok(j.v.x*a>6.8);
  const vuelta=medirPasos(()=>j.v.x*a<=0)+Math.round(1000*dt);
  assert.ok(vuelta>giro && vuelta<=350);
  pasos(100);assert.ok(j.v.x*a<-6.8);
  for(const lado of [-1,1]){
    preparar();pasos(100);
    m.finta=true;m.dir.set(0,0,lado);pasos(10);
    assert.ok(j.p.z*lado<-.04,'Primero engaña hacia el lado opuesto');
    assert.ok(j.adelante.x*a>.97,'El pecho no da la espalda al rival al amagar');
    m.finta=true;pasos(31);
    assert.ok(j.p.z*lado>.45 && b.p.z*lado>.45,'Salida con balón hacia el lado elegido');
    assert.equal(sucesos.filter(t=>t==='finta').length,1);
    preparar();m.sprint=false;m.finta=true;m.dir.set(0,0,lado);pasos(1);
    m.dir.set(0,0,0);pasos(44);
    assert.ok(j.p.z*lado>.18,'Una pulsación desde el reposo también ejecuta el gesto');
  }
  preparar();m.finta=true;pasos(12);m.tiroSuelta=true;pasos(1);
  assert.equal(j.accion?.clase,'tiro','El remate puede interrumpir el regate');
  preparar();m.dir.set(a*.35,0,0);m.sprint=false;pasos(100);
  assert.ok(Math.abs(a*j.v.x-.35*.9*JUGADOR.velocidad)<1e-6);
  assert.equal(j.energia,1);
  console.log(forma,'mando',equipo+1,'· arranque, frenado, 45° de giro y reversa en ms',
    arranque,frenada,giro,vuelta,'· recorrido al frenar',derrape.toFixed(2),'m · toque',Math.round(amplitud*100),'cm');
}
for(const forma of ['231','433'])for(const equipo of [0,1])medir(forma,equipo);
