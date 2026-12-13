// Mallas editables de arte/rostros.py. Los colores se ajustan al cuello del jugador.
import * as THREE from 'three';
import { plantel } from './plantel.js';

const atlas=new Map(), indices=[];
let material;
function cargar(id,nivel,piel,pelo){
  const perfil=plantel[nivel];
  const clave=[id,nivel,piel.getHex(),pelo.getHex()].join('/');
  if(atlas.has(clave))return atlas.get(clave);
  const raw=atob(perfil[id]),n=raw.length/9, g=new THREE.BufferGeometry();
  const pos=new Float32Array(n*3),col=new Float32Array(n*3),mov=new Float32Array(n*3);
  const pal=[piel,pelo,new THREE.Color(0xede1d6),new THREE.Color(0x100907),
    new THREE.Color(0x573922),new THREE.Color(0x351813),new THREE.Color(0xffffff),
    piel.clone().multiply(new THREE.Color(.86,.47,.54))];
  function coord(i){return ((raw.charCodeAt(i)|raw.charCodeAt(i+1)<<8)<<16>>16)/4000}
  for(let i=0;i<n;i++){
    const p=i*9;
    for(let j=0;j<3;j++)pos[3*i+j]=coord(p+j*2);
    const tono=pal[raw.charCodeAt(p+6)], luz=raw.charCodeAt(p+7)/150;
    col[3*i]=tono.r*luz;col[3*i+1]=tono.g*luz;col[3*i+2]=tono.b*luz;
    mov[3*i+1]=(raw.charCodeAt(p+8)<<24>>24)/5000;
  }
  if(!indices[nivel]){
    const a=atob(perfil.idx),arr=new Uint16Array(a.length/2);
    for(let i=0;i<arr.length;i++)arr[i]=a.charCodeAt(i*2)|(a.charCodeAt(i*2+1)<<8);
    indices[nivel]=new THREE.BufferAttribute(arr,1);
  }
  g.setIndex(indices[nivel]);
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  g.computeVertexNormals();
  if(!nivel){
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[new THREE.BufferAttribute(mov,3)];
  }
  g.computeBoundingSphere();
  atlas.set(clave,g);
  return g;
}

export function rostroBlender(sem,mark,piel,pelo,hueso){
  const id=mark?19:plantel[0][sem]?sem:1+3*(sem%11);
  material??=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68});
  const caras=[0,1].map(n=>{
    const obj=new THREE.Mesh(cargar(id,n,piel,pelo),material);
    obj.name='Blender '+id+' LOD'+n;obj.visible=!!n;obj.castShadow=true;
    hueso.add(obj);return obj;
  });
  return caras;
}
