/** node tests/rostros.mjs · Validación del plantel de Blender con el motor real. */
import { registerHooks } from 'node:module';
import { statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  }
});
const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},strokeText(){},fillText(){}};
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const {crearCuerpo,animar,elegirDetalle}=await import('../src/mundo/cuerpo.js');
const dorsales=[1,2,4,3,8,9,7,5,6,10,11];
const kit={camiseta:'#cc0011',detalle:'#ffffff',short:'#ffffff',medias:'#cc0011',botas:'#212121'};
const unicos=[new Set(),new Set()],indices=[],caras=[],totales=[];
const inicio=performance.now();
const jugadores=Array.from({length:22},(_,i)=>{
  const local=i<11,semilla=1+3*(i%11)+7*(+!local);
  return crearCuerpo({...kit,semilla,numero:dorsales[i%11],local});
});
console.log('Construcción completa de 22 jugadores (ms)',Math.round(performance.now()-inicio));
for(const [i,c] of jugadores.entries()){
  for(const [nivel,cara] of c.caras.entries()){
    assert.equal(cara.parent,c.cabeza);
    const g=cara.geometry;
    const pos=g.attributes.position;
    assert.ok(g.index.array.every(v=>v<pos.count));
    for(const a of [pos,g.attributes.normal,g.attributes.color])assert.ok(a.array.every(Number.isFinite));
    unicos[nivel].add(createHash('sha256').update(pos.array).digest('hex'));
    assert.equal(g.index,indices[nivel]??=g.index);
    assert.equal(cara.material,jugadores[0].caras[0].material);
    const cuerpo=c.mallas[nivel].geometry;
    if(!i){
      caras[nivel]=g.index.count/3;
      totales[nivel]=caras[nivel]+cuerpo.index.count/3;
      assert.ok(totales[nivel]<[99718,23252][nivel]);
      assert.ok(cuerpo.index.array.every(k=>cuerpo.attributes.position.getY(k)<1.557),'sin mandíbula antigua');
      assert.equal(cuerpo.groups.reduce((s,x)=>s+x.count,0),cuerpo.index.count);
    }
    if(!nivel){
      const cierre=g.morphAttributes.position[0];
      assert.ok(g.morphTargetsRelative);
      for(const lado of [-1,1]){
        const xs=new Map();
        for(let k=0;k<pos.count;k++){
          const x=pos.getX(k),dy=cierre.getY(k);
          if(x*lado<0||!dy)continue;
          assert.ok(Math.abs(dy)<.007);
          const rango=xs.get(x)??[0,0];
          if(dy>rango[0])rango[0]=dy;
          if(dy<rango[1])rango[1]=dy;
          xs.set(x,rango);
        }
        assert.ok([...xs.values()].some(([a,b])=>a-b>.008),'ambos párpados se desplazan');
      }
    }
  }
  for(const [dist,fino,n] of [[0,true,0],[15.99,true,0],[16,true,1],[30,true,1],[2,false,1],[5,true,0]]){
    elegirDetalle(c,dist,fino);
    for(const par of [c.mallas,c.caras])assert.deepEqual(par.map(m=>m.visible),[n===0,n===1]);
  }
  let pico=0;
  for(let j=0;j<255;j++){
    animar(c,{dt:1/60,vel:5,conBalon:true,remate:j<20?j/20:0});
    c.raiz.updateMatrixWorld(true);
    assert.ok(c.caras[0].matrixWorld.elements.every(Number.isFinite));
    pico=Math.max(pico,c.caras[0].morphTargetInfluences[0]);
  }
  assert.ok(pico>.89&&pico<=1);
}
assert.deepEqual(unicos.map(s=>s.size),[22,22]);
assert.equal(crearCuerpo({...kit,local:true,numero:7,semilla:7}).caras[0].geometry,jugadores[6].caras[0].geometry);
const bytes=['plantel.js','mallas-horneadas.js'].reduce((s,x)=>s+statSync(new URL('../src/mundo/'+x,import.meta.url)).size,0);
assert.ok(bytes<4000000);
console.log('22 identidades en cada LOD, dos ojos, parpadeo en primer plano, 5610 poses, MARK en el penal y el partido.',{caras,totales,bytes});
