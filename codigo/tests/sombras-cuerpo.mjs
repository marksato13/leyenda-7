/** Comprueba la cobertura del mapa de sombras y la reutilización de atributos. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,context,next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    if (url.startsWith('three/addons/')) return {url:new URL('../vendor/'+url.slice(6),import.meta.url).href,shortCircuit:true};
    return next(url,context);
  }
});
const ctx = {
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){}, strokeText(){}, fillText(){}
};
globalThis.document = {createElement:()=>({getContext:()=>ctx})};
const {crearCuerpo} = await import('../src/mundo/cuerpo.js');
const equipo = {camiseta:'#c31525',detalle:'#ffffff',short:'#ffffff',medias:'#c31525',botas:'#212121'};
const a = crearCuerpo({...equipo,semilla:0,numero:7});
const b = crearCuerpo({...equipo,semilla:1,numero:8});
for (const [nivel,m] of a.mallas.entries()) {
  const g = m.geometry, otro = b.mallas[nivel].geometry;
  assert.notEqual(g.attributes.position,otro.attributes.position);
  assert.notEqual(g.attributes.color,otro.attributes.color);
  for (const k of ['normal','uv','skinIndex','skinWeight']) assert.equal(g.attributes[k],otro.attributes[k]);
  assert.equal(g.index,otro.index);
  const grupos = structuredClone(g.groups), rango = {...g.drawRange};
  const dibujos = [];
  for (const grupo of g.groups) {
    const args = [null,m,null,null,g,null,grupo];
    m.onBeforeShadow(...args);
    // WebGLRenderer.renderBufferDirect ignora los rangos sin intersección.
    const inicio = Math.max(g.drawRange.start,grupo.start);
    const fin = Math.min(g.drawRange.start+g.drawRange.count,grupo.start+grupo.count,g.index.count);
    if (fin >= inicio) dibujos.push([inicio,fin]);
    m.onAfterShadow(...args);
    assert.deepEqual(g.groups,grupos);
    assert.deepEqual(g.drawRange,rango);
  }
  assert.deepEqual(dibujos,[[0,g.index.count]]);
  console.log('Nivel',nivel,grupos.length,'grupos y',g.index.count/3,'triángulos en una pasada de sombra.');
}

// Ejecutar los pases reales de Alta con un renderer de prueba, sin WebGL.
const {crearCine} = await import('../src/motor/cine.js');
const {Scene,PerspectiveCamera} = await import('three');
const escena = new Scene(), camara = new PerspectiveCamera();
escena.add(a.raiz,b.raiz);
const partido = {todos:[{cuerpo:a},{cuerpo:b}]};
const originales = new Map([...a.mallas,...b.mallas].map(m=>[m,m.material]));
const pasadas = [];
let provocarError = false;
const renderer = {
  outputColorSpace:'srgb', toneMapping:0, toneMappingExposure:1,
  getPixelRatio:()=>1, getRenderTarget:()=>null, setRenderTarget(){},
  getClearColor(){}, getClearAlpha:()=>1, setClearColor(){}, setClearAlpha(){}, clear(){},
  render(objeto) {
    if (objeto!==escena) return;
    const normales = !!escena.overrideMaterial?.isMeshNormalMaterial;
    pasadas.push(normales ? 'normales' : 'color');
    for (const c of [a,b]) for (const m of c.mallas) {
      const material = originales.get(m);
      const agrupar = normales && c.raiz.visible && m.visible && m.materialesOpacos===material;
      assert.equal(m.material,agrupar ? material[0] : material);
      if(c.raiz.visible && m.visible){
        assert.equal(m.skeleton.poseFija,true);
        if(!m.skeleton.boneTexture)m.skeleton.computeBoneTexture();
        const antes=m.skeleton.boneTexture.version;
        m.skeleton.update();
        if(!normales)m.skeleton.update(); // el mismo jugador proyecta una sombra
        assert.equal(m.skeleton.boneTexture.version,antes+(normales?0:1));
      }
      assert.deepEqual(m.geometry.drawRange,{start:0,count:Infinity});
    }
    if (provocarError && normales) throw new Error('Fallo simulado de GPU');
  },
};
const cine = crearCine(renderer,escena,camara,partido);
function verificar() {
  pasadas.length = 0;
  if (provocarError) assert.throws(()=>cine.dibujar(camara,1/60),/Fallo simulado/);
  else cine.dibujar(camara,1/60);
  assert.deepEqual(pasadas,['color','normales']);
  assert.equal(escena.overrideMaterial,null);
  assert.equal(escena.matrixWorldAutoUpdate,true);
  for (const [m,material] of originales) {
    assert.equal(m.material,material);
    assert.equal(m.skeleton.poseFija,false);
    assert.equal(m.skeleton.poseCalculada,false);
  }
}
assert.ok([...originales].every(([m,material])=>m.materialesOpacos===material));
verificar();
a.mallas[0].visible = true;
a.mallas[1].visible = b.raiz.visible = false;
verificar();
provocarError = true;
verificar();
provocarError = false;
b.raiz.visible = true;
// Cambio externo de materiales en un solo jugador. Nunca agrupar ese cuerpo.
originales.set(b.mallas[1],b.mallas[1].material = b.mallas[1].material.slice());
verificar();
console.log('Alta: una llamada de normales por cuerpo visible, color y materiales restaurados.');
