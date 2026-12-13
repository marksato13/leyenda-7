// El cuerpo se prepara una sola vez por resolución y tipo de guante. Los dedos,
// el calzado y los ribetes se dibujan en los mismos grupos que el resto de la piel.
import * as THREE from 'three';
import { BRAZO, suave } from './anatomia.js';
import { manos } from './manos.js';
import { botines } from './botines.js';
import { medias } from './medias.js';

const coloresFijos=new Map(),paletaFija=[];
function prepararZona(nombre,Z){
  if(Object.hasOwn(Z,nombre))return Z[nombre];
  if(!/^#[0-9a-f]{6}$/i.test(nombre))throw Error('Color de indumentaria desconocido '+nombre);
  if(!coloresFijos.has(nombre)){
    coloresFijos.set(nombre,32+paletaFija.length);
    paletaFija.push(new THREE.Color(nombre));
  }
  return coloresFijos.get(nombre);
}
export function coloresKit(colores,Z,sem){
  const acentos=['#9ff4df','#ff8859','#85dcff','#fff1a0','#cafa46','#ebfeff'];
  colores[Z.ACENTO]=new THREE.Color(acentos[Math.abs(sem)%acentos.length]);
  for(let i=0;i<paletaFija.length;i++)colores[32+i]=paletaFija[i];
}

const cache=new WeakMap();
export function indumentaria(original,nivel,guantes,IDX,Z){
  if(!cache.has(original.indice))cache.set(original.indice,[]);
  const par=cache.get(original.indice);
  if(par[+guantes])return par[+guantes];
  // Las partes descartadas del horneado (cabeza, manos y botas viejas)
  // tampoco ocupan memoria en los atributos que llegan a WebGL.
  const base={...original,pos:original.pos.slice(),zona:original.zona.slice(),ao:original.ao.slice()};
  const pos=[],uv=[],si=[],sw=[],zona=[],ao=[],polo=[];
  const grupos=[[],[],[],[]],lejos=nivel===1;
  let material=0;
  const b={base,lejos,guantes,zona:n=>prepararZona(n,Z),
    vert(x,y,z,color,luz,hueso,u=0,v=0){
      const id=zona.length;
      pos.push(x,y,z);uv.push(u,v);polo.push(0);zona.push(b.zona(color));ao.push(luz);
      if(typeof hueso==='string'){
        si.push(IDX[hueso],0,0,0);sw.push(1,0,0,0);
      }else{
        for(let j=0;j<4;j++){
          const h=hueso[j];
          si.push(h?IDX[h[0]]:0);sw.push(h?h[1]:0);
        }
      }
      return id;
    },
    tri(i,j,k){grupos[material].push(i,j,k)}
  };
  medias(b);
  const remap=new Int32Array(base.zona.length).fill(-1);
  const seno=Math.sin(BRAZO.abre),coseno=Math.cos(BRAZO.abre);
  for(let i=0;i<remap.length;i++){
    const j=3*i, x=base.pos[j],ax=Math.abs(x),y=base.pos[j+1],z=base.pos[j+2];
    const largo=(ax-BRAZO.hombro)*seno+(BRAZO.altoHombro-y)*coseno;
    if(y>1.556||y<.096||base.zona[i]===Z.BOTA||base.zona[i]===Z.SUELA||
      (ax>.20&&largo>BRAZO.humero+BRAZO.antebrazo))continue;
    let tono=base.zona[i],tejido=0,luz=base.ao[i];
    let px=x,py=y,pz=z;
    // Ampliar la tela unos mm sobre la piel permite trazar los bordes de
    // puño, escote y cintura por fragmento, sin depender del tamaño del triángulo.
    const manga=largo<.204;
    if(y>.948 && y<1.544 && (manga||ax<.186||tono===Z.CAM||tono===Z.DET)){
      tejido=1;tono=Z.CAM;
      if(y>1.502 || (ax>.185 && largo>.178))tono=Z.PIEL;
      if(y<.976)tono=Z.SHORT;
      if(y<1.42 && ax<.185){
        const frente=suave(.016,.064,z),lado=suave(.078,.147,ax);
        const faja=suave(.978,1.055,y)*(1-suave(1.15,1.34,y));
        const pliegue=1.2*Math.sin(97*y+22*x+1.8*Math.sin(17*x))+
          .75*Math.sin(158*y-19*x)+.65*Math.cos(65*x+17*y);
        const pliegues=faja*(.00165*pliegue+.0013*Math.sin(108*ax+12*y));
        const caida=.0022*Math.sin(86*x+6*y)*suave(.99,1.11,y)*(1-suave(1.21,1.39,y));
        const ajuste=-.012*suave(.96,1.068,y)*(1-suave(1.11,1.27,y));
        px+=Math.sign(x)*lado*(pliegues+ajuste);
        pz+=frente*(.003+pliegues+caida);
        luz*=1+faja*.045*pliegue-.08*lado;
      }
    }
    remap[i]=zona.length;
    pos.push(px,py,pz);uv.push(base.uv[2*i],base.uv[2*i+1]);
    zona.push(tono);ao.push(luz);polo.push(tejido);
    for(let a=4*i;a<4*i+4;a++){si.push(base.si[a]);sw.push(base.sw[a])}
  }
  for(const [inicio,largo,mat] of base.grupos)for(let i=inicio;i<inicio+largo;i+=3){
    const a=remap[base.indice[i]],d=remap[base.indice[i+1]],e=remap[base.indice[i+2]];
    if(a<0||d<0||e<0)continue;
    grupos[polo[a]+polo[d]+polo[e]>=2?0:mat].push(a,d,e);
  }
  const partes={};
  function anadir(nombre,grupo,fn){
    material=grupo;
    const desde=zona.length;
    fn(b);
    partes[nombre]=[desde,zona.length];
  }
  anadir('manos',guantes?3:1,manos);
  anadir('botines',3,botines);
  if(zona.length>65535)throw Error('El jugador excede el límite de índices de 16 bits');
  const g=new THREE.BufferGeometry();
  const idx=[],rangos=[];
  for(const [m,lista] of grupos.entries())if(lista.length){
    rangos.push([idx.length,lista.length,m]);
    for(const n of lista)idx.push(n);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(new THREE.Uint16BufferAttribute(idx,1));g.computeVertexNormals();
  const atributos={
    normal:g.attributes.normal,uv:new THREE.Float32BufferAttribute(uv,2),
    skinIndex:new THREE.Uint8BufferAttribute(si,4),skinWeight:new THREE.Float32BufferAttribute(sw,4),
    index:g.index,grupos:rangos
  };
  const modelo={atributos,pos:g.attributes.position.array,zona:Uint8Array.from(zona),
    ao:Float32Array.from(ao),polo:Uint8Array.from(polo),partes,posiciones:new Map()};
  par[+guantes]=modelo;
  return modelo;
}
