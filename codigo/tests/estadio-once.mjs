// Geometría real de Three sin GPU. Se simulan los lienzos, el entorno PMREM y el panel de captura.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(s,c,next){
    if(s==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    if(s.startsWith('three/addons/'))return {url:new URL('../vendor/'+s.slice(6),import.meta.url).href,shortCircuit:true};
    return next(s,c);
  },
  load(url,c,next){
    if(url.endsWith('/compartir.js'))return {format:'module',source:'export const conectarCompartir=()=>()=>{}',shortCircuit:true};
    return next(url,c);
  }
});
const THREE=await import('three');
const {CANCHA7,CANCHA11}=await import('../src/config.js');
const {crearEstadio,cambiarCampo,actualizarEstadio}=await import('../src/mundo/estadio.js');
const {crearClima}=await import('../src/mundo/clima.js');
let entornos=0;
THREE.PMREMGenerator.prototype._compileMaterial=()=>{};
THREE.PMREMGenerator.prototype.fromScene=()=>({texture:{id:++entornos}});
const ctx={
  fillRect(){},save(){},restore(){},translate(){},scale(){},fillText(){},rotate(){},
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){},createRadialGradient:()=>({addColorStop(){}})
};
globalThis.matchMedia=()=>({matches:false});
globalThis.window=globalThis;
globalThis.document={createElement:()=>({getContext:()=>ctx,setAttribute(){},querySelector:()=>({value:'Lluvia'})}),body:{append(){}}};
const escena=new THREE.Scene(),sol=new THREE.DirectionalLight();
sol.position.set(-42,30,-26);
escena.add(sol);
crearEstadio(escena,null,sol.position);
{
  const telas=escena.children.filter(m=>m.userData.panel&&m.geometry.type==='PlaneGeometry');
  assert.ok(telas.length>1);
  const objetivo=telas[0],v=objetivo.geometry.attributes.position;
  const cam=new THREE.OrthographicCamera(-4,4,4,-4,.1,20);
  const alcance=new THREE.Frustum();
  const enfocar=x=>{
    cam.position.copy(objetivo.position);
    cam.position.x+=x;cam.position.z+=10;cam.updateMatrixWorld();
    alcance.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  };
  const balon=new THREE.Vector3();
  enfocar(200);
  for(let i=0;i<9;i++)actualizarEstadio(escena,balon,.05,alcance);
  assert.ok(telas.every(m=>m.geometry.attributes.position.version===0));
  enfocar(0);
  actualizarEstadio(escena,balon,.05,alcance);
  assert.equal(v.version,1);
  assert.equal(telas.filter(m=>m.geometry.attributes.position.version>0).length,1);
  const punto=new THREE.Vector3();
  for(let i=0;i<v.count;i++){
    const u=(v.getX(i)+2.3)/4.6;
    const esperado=u*(.22*Math.sin(9*u-4*.5+.8)+.065*Math.sin(15*u-7*.5+v.getY(i)));
    assert.ok(Math.abs(esperado-v.getZ(i))<1e-6);
    assert.ok(objetivo.geometry.boundingSphere.containsPoint(punto.fromBufferAttribute(v,i)));
  }
  actualizarEstadio(escena,balon,.05);
  assert.ok(telas.every(m=>m.geometry.attributes.position.version>0));
}
escena.userData.sede(2);
const clima=crearClima({partido:{balon:{}},escena,renderer:{cpu:false},sol,eventos:{on(){}}});
let textura;
const cuentas=new Map();
for(const campo of [CANCHA7,CANCHA11,CANCHA7,CANCHA11,CANCHA7]){
  const previo=escena.getObjectByName('cesped');
  let retirado=false;
  previo.geometry.addEventListener('dispose',()=>retirado=true);
  assert.equal(cambiarCampo(escena,campo),retirado);
  assert.equal(cambiarCampo(escena,campo),false);
  clima.actualizarEscena();clima(.1);
  assert.equal(escena.userData.indiceSede,2);
  assert.equal(entornos,1);
  assert.equal(escena.children.filter(o=>o.name==='cesped').length,1);
  assert.equal(escena.children.filter(o=>o.name==='lluvia').length,1);
  const suelo=escena.getObjectByName('cesped'),lineas=escena.getObjectByName('lineas');
  if(campo===CANCHA7){textura??=suelo.material.map;assert.equal(suelo.material.map,textura)}
  assert.equal(suelo.material.map.image.width,(campo.largo+18)*24);
  assert.equal(suelo.material.map.image.height,(campo.ancho+18)*24);
  assert.equal(suelo.material.roughness,.34);
  const lluvia=escena.getObjectByName('lluvia');
  assert.ok(lluvia.visible);
  assert.equal(lluvia.geometry.attributes.position.count,2*Math.round(2100*(campo.largo+26)*(campo.ancho+24)/(90*64)));
  lineas.geometry.computeBoundingBox();
  const caja=lineas.geometry.boundingBox;
  assert.ok(Math.abs(caja.max.x-campo.largo/2-.06)<.001);
  assert.ok(Math.abs(caja.max.z-campo.ancho/2-.06)<.001);
  for(const s of [-1,1]){
    const red=escena.getObjectByName(s<0?'arco-izquierdo':'arco-derecho').children.find(c=>c.isLineSegments);
    red.geometry.computeBoundingBox();
    const extremo=red.geometry.boundingBox[s<0?'min':'max'];
    assert.ok(Math.abs(extremo.x*s-campo.largo/2-campo.arco.fondo)<.001);
    const pos=red.geometry.attributes.position;
    const inicio=pos.array.slice();
    const impacto=new THREE.Vector3(s*(campo.largo/2-1),1,0);
    actualizarEstadio(escena,impacto,.08);
    impacto.x=s*(campo.largo/2+campo.arco.fondo-.07);
    actualizarEstadio(escena,impacto,.08);
    assert.ok(pos.array.some((v,i)=>Math.abs(v-inicio[i])>.01));
    impacto.set(0,0,0);
    for(let i=0;i<25;i++)actualizarEstadio(escena,impacto,.1);
    assert.deepEqual(pos.array,inicio);
  }
  if(!cuentas.has(campo))cuentas.set(campo,escena.children.length);
  assert.equal(escena.children.length,cuentas.get(campo));
}
console.log('Estadio 7 y 11 · césped, líneas, arcos, deformación y reposo de red, lluvia, entorno y cambios repetidos OK');
