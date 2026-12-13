// Node 24. Marcas sintéticas en memoria. No se escriben imágenes en logos.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if(url==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    if(url.startsWith('three/addons/'))return {url:new URL('../vendor/'+url.slice(6),import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next) {
    if(url.endsWith('/estadio.js'))return {format:'module',shortCircuit:true,
      source:readFileSync(new URL(url),'utf8')+'\nexport { medirLogo, dibujarLogo };'};
    return next(url,ctx);
  }
});
const {medirLogo,dibujarLogo}=await import('../src/mundo/estadio.js');
const pix=new Uint8ClampedArray(8*8*4);
assert.equal(medirLogo(pix,8,8,'#fff'),null);
for(let y=3;y<5;y++)for(let x=2;x<6;x++)pix.set([255,255,255,255],4*(8*y+x));
const encuadre=medirLogo(pix,8,8,'#fff');
assert.deepEqual(encuadre,{x:.25,y:.375,ancho:.5,alto:.25,fondo:'#14223a'});
for(let i=0;i<pix.length;i+=4)pix.fill(0,i,i+3);
assert.equal(medirLogo(pix,8,8,'#fff').fondo,'#fff');
assert.equal(medirLogo(pix,8,8,'#14223a').fondo,'#14223a');
pix.fill(255);
assert.deepEqual(medirLogo(pix,8,8,'#fff'),{x:0,y:0,ancho:1,alto:1,fondo:'#fff'});
for(const [w,m] of [[1024,7.92/.9],[600,4.6/.89]]){
  for(const proporcion of [.5,1,2,7,14]){
    const img={width:256*proporcion,height:256};
    const copias=[];
    const ctx={fillRect(){},drawImage(_,sx,sy,sw,sh,x,y,dx,dy){
      assert.equal(sx,img.width*.25);assert.equal(sy,96);
      assert.ok(x>=12-1e-8&&x+dx<=w-12+1e-8&&y>=6-1e-8&&y+dy<=110+1e-8);
      assert.ok(Math.abs((dx/w*m)/(dy/116)/(sw/sh)-1)<.004);
      copias.push(x);
    }};
    dibujarLogo(ctx,w,116,img,encuadre);
    assert.ok(copias.length>=1&&copias.length<=4);
    assert.equal(ctx.fillStyle,'#14223a');
  }
}
console.log('Vallas y banderas · márgenes, fondos, transparencia y proporciones verificados.');
