// Creación, reutilización y recambio de la hoja de animación de Arcade.
import assert from 'node:assert/strict';
import {crearSprites} from '../src/motor/sprites.js';
let hojas=0,trazos=0,celda=-1;
const plano={
  save(){},restore(){},translate(){},scale(){},
  createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
  putImageData({data,width:w,height:h},x,y){
    assert.ok(x>=0&&y>=0&&x+w<=580&&y+h<=576&&w===58&&h===48);
    assert.ok(data.some(n=>n===255));
    trazos++;
  },
  drawImage(img,x,y,w,h){
    assert.ok(x>=0&&y>=0&&x+w<=img.width&&y+h<=img.height);
    celda=x/w+y/h*10;
  }
};
globalThis.document={createElement(tipo){
  assert.equal(tipo,'canvas');hojas++;
  return {getContext:()=>plano};
}};
const pintar=crearSprites();
const j={numero:7,i:6,equipo:0,arquero:false};
const e={peru:true,camiseta:'#ff133b',detalle:'#ffffff',pantalon:'#ffffff'};
function pose(gesto,fase,corre,paso,v){
  Object.assign(e,{gesto,fase,corre,paso,cara:v%2?-1:1,espalda:v>1});
  pintar(plano,j,300,200,44,e);
  return celda;
}
const carrera=new Set();
function correr(){
  for(let v=0;v<4;v++)for(const ritmo of [0,.5,1]){
    for(let i=0;i<(ritmo?8:1);i++)carrera.add(pose('normal',0,ritmo,i*Math.PI/4,v));
  }
}
correr();
assert.equal(carrera.size,68);
assert.equal(trazos,68);
for(const g of ['gol','tiro','estirada','barrida','finta','triste']){
  for(let i=0;i<6;i++)for(let v=0;v<4;v++)assert.ok(pose(g,i/5,0,0,v)>=68);
}
assert.ok(trazos>120);
const antes=trazos;
correr();
assert.equal(antes,trazos);
assert.equal(hojas,1);
j.numero=11;correr();
e.camiseta='#ffffff';correr();
assert.equal(hojas,3);
console.log('Arcade conserva 68 poses tras seis gestos y renueva la hoja al cambiar de número o camiseta.');
