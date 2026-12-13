/** Tejido, estadio y poses sobre la malla real. Ejecutar con node tests/estilo.mjs */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  }
});
const ctx={
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},strokeText(){},fillText(){},
  clearRect(){},drawImage(){},fillRect(){},createRadialGradient:()=>({addColorStop(){}})
};
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.matchMedia=()=>({matches:false});
const T=await import('three');
const {crearCuerpo,animar}=await import('../src/mundo/cuerpo.js');
const {crearEstilo,sanearEstilo,pintarRed,crearTela}=await import('../src/mundo/estilo.js');
const {EQUIPOS,CANCHA11}=await import('../src/config.js');
const {crearEventos}=await import('../src/motor/eventos.js');
const defaults=sanearEstilo({});
const prueba=sanearEstilo({imagen:'https://www.ejemplo.com/logo.png',ritmo:300,sudor:-17,humo:'si',tela:'constructor',pasto:'falso'});
assert.deepEqual(prueba,{...defaults,ritmo:160});
const caso={...defaults,barro:100,sudor:90,tela:'metal',luz:'fria',red:'bicolor',pasto:'humedo',gradas:'oro',gol:'alas',finta:'hombro',humo:true};
let datos=JSON.stringify(caso);
globalThis.localStorage={getItem:()=>datos,setItem:(k,x)=>datos=x};
const usuario={equipo:0,cuerpo:crearCuerpo({...EQUIPOS[0],semilla:4,local:true,numero:7})};
const rival={equipo:1,cuerpo:crearCuerpo({...EQUIPOS[1],semilla:5,local:false,numero:4})};
const p={todos:[usuario,rival],usuario:0,reloj:0,duracion:360,balon:{humedad:0}};
const c=usuario.cuerpo;
const comun=rival.cuerpo.mallas[0].material[0];
assert.equal(c.mallas[0].material[0],comun);
const escena=new T.Scene(),eventos=crearEventos(),previa={club:null};
escena.userData.campo=CANCHA11;
const datosRed=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,2.4],3));
const red=new T.LineSegments(datosRed,new T.LineBasicMaterial());
pintarRed(red,'bicolor');
assert.equal(red.material.vertexColors,true);
assert.notEqual(datosRed.attributes.color.getY(0),datosRed.attributes.color.getY(1));
pintarRed(red,'blanca');
assert.equal(red.material.vertexColors,false);
const estilo=crearEstilo({partido:p,escena,eventos,previa,renderer:{cpu:false}});
estilo.actualizar(.01);
const tela=c.mallas[0].material[0];
assert.notEqual(tela,comun);
for(const m of c.mallas){assert.equal(m.material[0],tela);assert.equal(m.material,m.materialesOpacos)}
assert.equal(rival.cuerpo.mallas[1].material[0],comun);
assert.equal(comun.metalness,0);
assert.ok(tela.metalness>.5);
const shader={vertexShader:'#include <skinbase_vertex>\n#include <begin_vertex>',fragmentShader:'#include <color_fragment>',uniforms:{}};
tela.onBeforeCompile(shader);
assert.match(shader.vertexShader,/base7=position/);
assert.match(shader.fragmentShader,/sello7/);
assert.ok(shader.uniforms.sello7.value.isCanvasTexture);
const barro=shader.uniforms.barro7.value,aspereza=tela.roughness;
eventos.emitir('quite',{});p.reloj=240;
estilo.actualizar(.01);
assert.ok(shader.uniforms.barro7.value>barro);
assert.ok(tela.roughness<aspereza);
eventos.emitir('gol',{equipo:0});estilo.actualizar(.1);
assert.ok(escena.getObjectByName('humo-hinchada').visible);
estilo.actualizar(4);assert.ok(!escena.getObjectByName('humo-hinchada').visible);
for(let n=0;n<3;n++)eventos.emitir('final',{});
estilo.actualizar(.02);
assert.equal(estilo.nivel,1);
assert.equal(escena.userData.look7.nivel,1);
previa.club={modo:'manager',estadio:2};
estilo.actualizar(.02);
assert.equal(estilo.nivel,2);
console.log('Taller · materiales aislados, humedad, barro, estadio, red y festejo de la tribuna OK');

function posar(e){
  animar(c,{vel:0,fase:0,dt:0,...e});
  c.raiz.updateMatrixWorld(true);
  for(const h of ['torso','pelvis','caderaI','caderaD','tobilloI','tobilloD','hombroI','hombroD'])
    assert.ok(c[h].matrixWorld.elements.every(Number.isFinite));
}
for(const pieElegido of [-1,1]){
  const pierna=pieElegido===-1?'I':'D',otra=pierna==='I'?'D':'I';
  posar({pieElegido,accion:{tipo:'patada',clase:'pase',contacto:.16,t:.16,fuerza:.85}});
  assert.ok(c['cadera'+pierna].rotation.x<c['cadera'+otra].rotation.x);
  posar({pieElegido,conBalon:true,recepcion:.63});
  assert.ok(Math.abs(c['tobillo'+pierna].rotation.y)>.22);
  assert.equal(Math.abs(c['tobillo'+otra].rotation.y),0);
  posar({pieElegido,amagoPrevio:1});
  assert.ok(Math.abs(c.torso.rotation.y)>.2);
}
posar({celebra:2.05,figura:true,dorsal:7});
const brazo=c.hombroI.rotation.z;
posar({celebra:2.05,figura:true,dorsal:7,dupla:true});
assert.ok(Math.abs(c.hombroI.rotation.z-brazo)>.3);
for(const gol of ['alas','saludo','puno']){
  c.firma.gol=gol;
  for(let i=0;i<166;i++)posar({celebra:i*.02,figura:true,dorsal:7});
}
for(const finta of ['hombro','abrazo']){
  c.firma.finta=finta;
  for(let i=0;i<35;i++)posar({finta:i*.01,vel:3,lado:1,conBalon:true});
}
console.log('MARK · perfil y recepción con ambos pies, amago previo, firma de gol, dupla y finta OK');
