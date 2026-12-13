// Genera la caché de mallas de LEYENDA 7 con Node 18+, sin WebGL.
// Ejecutar «node hornear-jugadores.mjs» si cambia la escultura o la topología.
import * as THREE from './vendor/three.module.min.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const ruta = nombre => new URL('./src/mundo/'+nombre+'.js', import.meta.url);
function fuente(nombre) {
  return readFileSync(ruta(nombre),'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'');
}
// Cargar directamente la fuente local, con caché vacía incluso si no existe
// aún el módulo de datos. El juego no evalúa código de forma dinámica.
const crear = new Function('THREE','mallasHorneadas', fuente('anatomia')+'\n'+fuente('cuerpo')+'\nreturn plantilla;');
const tallar = crear(THREE,[]);

function empaquetar(r) {
  const bytes=[];
  const n=r.zona.length;
  assert(n<=65535);
  const u16=x=>{assert(x>=0 && x<=65535); bytes.push(x&255,x>>8);};
  // Coordenadas en pasos de 1/26000 m. Normales y oclusión en 8 bits.
  for(const v of r.pos) u16(Math.round((v+.5)*26000));
  for(const v of r.nor) bytes.push(Math.round(v*127)+127);
  for(const v of r.uv) u16(Math.round((v+.5)*26000));
  for(const v of r.zona) bytes.push(v);
  for(const v of r.ao) bytes.push(Math.round(v*255));
  // Registro corto para los vértices rígidos; el último peso se deduce.
  for(let i=0;i<4*n;i+=4){
    let m=4;
    while(m>1 && !r.sw[i+m-1]) m--;
    assert(r.si[i]<64);
    bytes.push(r.si[i]|((m-1)<<6));
    let suma=0;
    for(let j=1;j<m;j++){
      bytes.push(r.si[i+j]);
      suma+=r.sw[i+j-1];
      u16(Math.round(Math.min(1,suma)*65535));
    }
  }
  // Los índices consecutivos son próximos. Delta con signo y longitud variable.
  let previo=0;
  for(const indice of r.indice){
    const d=indice-previo;
    let valor=(d<<1)^(d>>31);
    while(valor>=128){bytes.push(128|(valor&127));valor>>>=7;}
    bytes.push(valor);
    previo=indice;
  }
  return {n,tri:r.indice.length/3,grupos:r.grupos,ojos:r.ojos,num:r.num,datos:Buffer.from(bytes).toString('base64')};
}

const original = [tallar(1,0),tallar(1,1)];
const datos=original.map(empaquetar);
const cargar=crear(THREE,datos);
for(const [nivel,base] of original.entries()){
  const reconstruida=cargar(1,nivel);
  for (const clave of ['indice','si','zona']) {
    const a=base[clave], b=reconstruida[clave];
    assert(a.length===b.length && a.every((v,i)=>v===b[i]),clave);
  }
  const errores={};
  for(const [clave,limite] of Object.entries({pos:.000020,nor:.004,uv:.000020,ao:.002,sw:.000016})){
    const err=base[clave].reduce((m,v,i)=>Math.max(m,Math.abs(v-reconstruida[clave][i])),0);
    assert(err<=limite,clave+' '+err);
    errores[clave]=err;
  }
  console.log({nivel,triangulos:datos[nivel].tri,errores});
}
const js='// Generado por hornear-jugadores.mjs a partir del modelo procedural local.\nexport const mallasHorneadas = '+JSON.stringify(datos)+';\n';
assert(Buffer.byteLength(js)<4000000);
writeFileSync(ruta('mallas-horneadas'),js);
console.log('Bytes del módulo',Buffer.byteLength(js));

