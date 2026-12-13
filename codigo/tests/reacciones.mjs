/** Verifica el esqueleto 3D sin abrir el navegador. Ejecutar con node tests/reacciones.mjs. */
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
const c=crearCuerpo({semilla:4,numero:7,local:true,nombre:'MARK',camiseta:'#cc0011',detalle:'#ffffff',
  short:'#ffffff',medias:'#cc0011',botas:'#212121'});
function posar(datos){
  animar(c,{dt:0,vel:0,fase:0,...datos});
  c.raiz.updateMatrixWorld(true);
}
const pie=(lado,z=0)=>new Vector3(0,-.07,z).applyMatrix4(c['tobillo'+lado].matrixWorld);
const pose=()=>c.mallas[0].skeleton.bones.flatMap(h=>h.matrixWorld.toArray());
const conBalon={conBalon:true};
posar(conBalon);
const base=pose();
for(const recepcion of [1,0]){
  posar({...conBalon,recepcion});
  assert.deepEqual(pose(),base,'La recepción empieza y termina en la pose de juego');
}
posar({...conBalon,recepcion:.61});
const alcance=pie('D').z;
assert.ok(alcance>.18 && pie('D').y>.04 && c.tobilloD.rotation.y<-.25,'Ofrece el interior');
assert.ok(pie('D',.17).distanceTo(new Vector3(0,.11,.35))<.17,'El borde de la bota alcanza el balón');
posar({...conBalon,recepcion:.3});
assert.ok(pie('D').z<alcance && pie('D').z>.07,'Recoge el pie tras el primer toque');

let minimo=0;
for(const vel of [0,1.4,4,7.6]){
  for(let i=0;i<72;i++){
    const fase=i*Math.PI/36;
    // En carrera el pie en recobro va al frente y el contrario sostiene el peso.
    const fijo=vel&&Math.cos(fase)-.36*Math.sin(fase)>0?'D':'I';
    for(const recepcion of [.94,.61,.22]){
      for(const protegiendo of [true,false]){
        posar({...conBalon,vel,fase,recepcion,protegiendo});
        assert.ok(c['tobillo'+fijo].rotation.y===0);
        if(!vel)assert.ok(Math.abs(pie(fijo).y)<.002);
        for(const lado of ['I','D']){
          minimo=Math.min(minimo,pie(lado,-.055).y,pie(lado).y,pie(lado,.17).y);
        }
      }
    }
  }
}
assert.ok(minimo>-.002,'Las botas se mantienen sobre el césped en toda la zancada');

function proteger(fps){
  posar(conBalon);
  const altura=c.pelvis.position.y;
  for(let i=0;i<fps/5;i++)posar({...conBalon,protegiendo:true,dt:1/fps});
  assert.ok(c.pelvis.position.y<altura-.05 && c.hombroI.rotation.z>.55,'Flexiona y protege con el brazo');
  const hombro=c.hombroI.rotation.z;
  posar({...conBalon,dt:1/fps});
  assert.ok(c.hombroI.rotation.z>0 && c.hombroI.rotation.z<hombro,'Retira el brazo gradualmente');
  return hombro;
}
assert.ok(Math.abs(proteger(30)-proteger(120))<1e-10,'Protección independiente de los FPS');

const pase={tipo:'patada',clase:'pase',contacto:.11,fuerza:.3,t:.11};
posar({...conBalon,accion:pase});
const contacto=pose();
posar({...conBalon,protegiendo:true,dt:1/30});
posar({...conBalon,accion:pase,recepcion:.6,perdida:.7,dt:0});
// El reloj solo afecta a la respiración, que la patada sustituye al contactar.
assert.deepEqual(pose(),contacto,'El control de primera no desplaza el golpeo');
posar({accion:{...pase,t:.25}});
const mirada=c.cabeza.rotation.x;
posar({accion:{...pase,t:.25,tipoPase:'centro'}});
assert.ok(c.cabeza.rotation.x<mirada-.1,'Sigue más alto el centro que el pase raso');
posar({});
const normal=pose();
posar({perdida:.72});
assert.ok(c.torso.rotation.x<0 && c.hombroI.rotation.z>.3,'Reacciona al quite');
posar({perdida:0});
assert.deepEqual(pose(),normal,'Recupera la postura tras la pérdida');
for(const accion of [{arquero:true},{celebra:.81},{lamento:1.4},{accion:{tipo:'barrida',t:.2}},
  {accion:{tipo:'estirada',lado:1,t:.21}}]){
  posar(accion);
  const esperada=pose();
  posar({...accion,perdida:.72});
  assert.deepEqual(pose(),esperada);
}
assert.deepEqual(c.raiz.position.toArray(),[0,0,0],'Ninguna reacción mueve la raíz de juego');
console.log('MARK 7 · recepción, protección, pase, pérdida y prioridad de gestos OK');
