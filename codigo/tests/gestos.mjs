/** Poses de la malla real de los futbolistas. Ejecutar con node tests/gestos.mjs. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  }
});
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},strokeText(){},fillText(){}};
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const {crearCuerpo,animar}=await import('../src/mundo/cuerpo.js');
const {Vector3}=await import('three');
const local={camiseta:'#c31525',detalle:'#ffffff',short:'#ffffff',medias:'#c31525',botas:'#212121',local:true,numero:7};
let cuerpo=crearCuerpo({...local,semilla:4}); // talla de referencia, escala 1 en los tres ejes
function posar(e){
  animar(cuerpo,{dt:0,vel:0,fase:0,...e});
  cuerpo.raiz.updateMatrixWorld(true);
}
const pie=(lado,punta=0)=>new Vector3(0,-.07,punta).applyMatrix4(cuerpo['tobillo'+lado].matrixWorld);
let deriva=0,apoyo=0,suelo=0,pico=0;
for(const vel of [1.4,3,5.5,7.6]){
  const longitud=.69+.97*vel/7.6;
  let angulo;
  for(let i=0;i<=360;i++){
    const fase=i*Math.PI/180;
    posar({vel,fase,velocidad:{x:0,z:vel}});
    const r=cuerpo.rodillaD.rotation.x;
    if(i)pico=Math.max(pico,Math.abs(r-angulo));
    angulo=r;
    for(const lado of ['I','D']){
      const d=lado==='I'?fase-Math.PI:i<=180?fase:fase-2*Math.PI;
      const centro=pie(lado);
      suelo=Math.min(suelo,centro.y,pie(lado,.17).y,pie(lado,-.055).y);
      if(Math.abs(d)<.50){
        apoyo=Math.max(apoyo,Math.abs(centro.y));
        deriva=Math.max(deriva,Math.abs(centro.z+d*longitud/Math.PI));
      }
    }
  }
}
assert.ok(deriva<.005 && apoyo<.002 && suelo>-.002,'Control del apoyo y deslizamiento de las suelas');
assert.ok(pico<.07,'La rodilla se flexiona sin bloquearse en la extensión');
console.log('Apoyo en carrera, deriva máxima',(deriva*1000).toFixed(2),'mm. Flexión máxima por grado de zancada',pico.toFixed(3),'rad.');
cuerpo=crearCuerpo({...local,semilla:19,nombre:'MARK'});
posar({});
for (const lado of ['I','D'])assert.ok(Math.abs(pie(lado).y)<.002,'Reposo sobre el césped');
posar({vel:4,fase:.4,velocidad:{x:0,z:4}});
const avance=pie('D').z;
posar({vel:4,fase:.4,velocidad:{x:0,z:-4}});
assert.ok(avance<-.12 && pie('D').z>.12,'Retroceso sin girar al jugador');
posar({vel:4,fase:.6,velocidad:{x:4,z:0}});
assert.ok(pie('I').x>.18,'Paso lateral durante un cambio de rumbo');
for(const lado of [-1,1]){
  const activo=lado>0?'I':'D';
  posar({vel:0,conBalon:true,lado,finta:.17});
  assert.ok(pie(activo).x*lado>.2 && pie(activo).z>.21 && pie(activo).y>.07,'Amago por fuera');
  assert.ok(Math.abs(pie(lado>0?'D':'I').y)<.002,'Amago con apoyo del pie contrario');
}
let pase;
for (const [clase,fuerza,contacto] of [['pase',.3,.11],['tiro',.95,.17],['tiro',1,.4]]) {
  const remate=t=>{
    posar({accion:{tipo:'patada',clase,contacto,t,fuerza}});
    return pie('D',.12);
  };
  const antes=remate(contacto-.002), golpe=remate(contacto), apoyo=pie('I'), despues=remate(contacto+.002);
  const entrada=(golpe.z-antes.z)/.002,salida=(despues.z-golpe.z)/.002;
  assert.ok(Math.abs(apoyo.y)<.002,'El pie de apoyo toca el suelo');
  assert.ok(golpe.distanceTo(new Vector3(0,.11,.43))<.11,'El pie alcanza la superficie del balón');
  assert.ok(entrada>3 && salida>3 && Math.abs(entrada-salida)<1.4,'El golpe continúa sin detenerse');
  if(clase==='pase')pase=salida;
  else assert.ok(salida>pase*1.5,'Mayor recorrido del pie en el remate');
}
console.log('MARK 7 · apoyo, retroceso, paso lateral, ambas fintas, pase, remate y tiro libre OK');
