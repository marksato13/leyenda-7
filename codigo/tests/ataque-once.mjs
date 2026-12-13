/** Partido 4-3-3 contra 4-4-2, dos tiempos, reglamento completo. Node 24, sin GPU. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url, ctx, next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href, shortCircuit:true};
    return next(url,ctx);
  },
  load(url, ctx, next) {
    if (url.endsWith('/cuerpo.js')) return {format:'module', shortCircuit:true,
      source:"import {Group} from 'three'; export const crearCuerpo=()=>({raiz:new Group()}), animar=()=>{}, elegirDetalle=()=>{}"};
    if (url.endsWith('/balon3d.js')) return {format:'module', shortCircuit:true,
      source:"import {Group} from 'three'; export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const {sembrar}=await import('../src/motor/rng.js');
const dt=1/120;

function escenarios(equipo) {
  const p=new Partido(new Scene(), {emitir(){}});
  p.alinear('433');
  p.reiniciar();
  p.estado='juego';
  p.saqueCentro=null;
  p.autopiloto=true;
  const j=p.equipos[equipo][6], a=j.ataca;
  for(const o of p.todos) o.p.set(-a*40,0,28);
  const rival=p.equipos[1-equipo][2];
  const socio=p.equipos[equipo][3];
  j.p.set(0,0,0);
  socio.p.set(12*a,0,8);
  p.balon.dueno=p.balon.ultimo=j;
  p.balon.quieto=false;
  p.balon.p.set(.4*a,.11,0);
  p.decidir(j);
  p.seguirPlan(j,dt);
  assert.ok(j.sprint && !j.accion && j.quiere.x*a>7,'En campo abierto se acelera hacia el arco');
  rival.p.set(5*a,0,.7);
  p.decidir(j);
  p.seguirPlan(j,dt);
  assert.ok(j.quiere.z<-.5,'Evita al defensor por el carril libre');
  rival.p.set(1.4*a,0,0);
  p.decidir(j);
  assert.equal(j.accion?.receptor,socio,'Ante un cierre cercano sí descarga');
  j.accion=null;
  j.p.set((p.campo.largo/2-1)*a,0,14);
  p.balon.p.set(j.p.x,.11,14);
  rival.p.set(j.p.x,0,16.5);
  for(let i=0;i<8;i++) {
    p.decidir(j);
    assert.notEqual(j.accion?.clase,'tiro','Evita remates desde un ángulo cerrado');
  }
  p.dosLocal=true;
  p.autopiloto=false;
  if(equipo) p.activo2=j;
  else p.activo=j;
  j.quiere.set(-a,0,0);
  p.decidir(j);
  p.seguirPlan(j,dt);
  assert.equal(j.quiere.x,-a,'El humano conserva la dirección');
}

function simular(semilla,duracion=360) {
  let pases=0, continuidad=0, ultimo=null;
  const remates=[0,0], distancias=[];
  const p=new Partido(new Scene(), {emitir(tipo,e){
    if (tipo==='pase') {
      pases++;
      ultimo=e.de;
    }
    if (tipo==='tiro') {
      remates[e.j.equipo]++;
      distancias.push(e.j.distA(e.j.ataca*p.campo.largo/2,0));
    }
  }});
  p.alinear('433');
  p.dosTiempos=p.reglasPro=p.autopiloto=true;
  p.duracion=duracion;
  p.reiniciar();
  // El motor de partido tiene su propio generador. La opción inicial
  // conserva la secuencia de reiniciar(), independiente de Math.random.
  if(semilla!=='inicial') sembrar(semilla);
  let anterior=null, cerca=0;
  for(let i=0;i<duracion*180 && p.estado!=='final';i++) {
    p.paso(dt);
    if(!p.segundaParte && p.reloj>=p.duracion/2 && p.estado==='juego') {
      p.segundaParte=true;
      for(const j of p.todos) if(!j.expulsado) j.energia=Math.min(1,j.energia+.25);
      p.saqueInicial(1);
    }
    const j=p.balon.dueno;
    if (ultimo && j) {
      // Medir si el siguiente poseedor es un compañero del pasador.
      if (j!==ultimo && j.equipo===ultimo.equipo) continuidad++;
      ultimo=null;
    }
    if(j && j!==anterior) {
      if(j.p.x*j.ataca>p.campo.largo/2-25) cerca++;
    }
    anterior=j;
  }
  assert.equal(p.textoReloj,'90:00');
  assert.ok(distancias.every(d=>d<26));
  return {semilla,pases,continuidad,cerca,local:remates[0],visita:remates[1],
    tiros:distancias.length,menos18m:distancias.filter(d=>d<18).length,marcador:p.marcador.join('-')};
}
escenarios(0);
escenarios(1);
// Referencia antes de elegir carriles y anticipar el cierre del pase.
const antes=[
  {semilla:'inicial',pases:146,continuidad:69,cerca:15,tiros:5},
  {semilla:12345678,pases:162,continuidad:71,cerca:6,tiros:0},
  {semilla:23,pases:140,continuidad:50,cerca:14,tiros:7},
  {semilla:77,pases:142,continuidad:71,cerca:6,tiros:2},
];
const resultados=antes.map(r=>simular(r.semilla));
console.table(resultados.map((r,i)=>({...r,tirosAntes:antes[i].tiros,pasesAntes:antes[i].pases})));
const sumar=(lista,k)=>lista.reduce((s,r)=>s+r[k],0);
for(const equipo of ['local','visita']) assert.ok(sumar(resultados,equipo)>=8);
assert.ok(sumar(resultados,'tiros')>sumar(antes,'tiros')*2);
assert.ok(sumar(resultados,'cerca')>sumar(antes,'cerca'));
assert.ok(sumar(resultados,'menos18m')>sumar(resultados,'tiros')*.25);
assert.ok(sumar(resultados,'continuidad')/sumar(resultados,'pases')>
          sumar(antes,'continuidad')/sumar(antes,'pases'));
if(process.argv.includes('--largo')) console.table([simular('inicial',5400)]);
