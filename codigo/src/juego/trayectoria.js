import * as THREE from 'three';
import { CANCHA7, BALON } from '../config.js';
import { Balon } from '../motor/fisica.js';


const dt=1/120, tau=2*Math.PI;
const limite=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const canonico=Object.freeze({distancia:25.8,lateral:5.2,kmh:99,efecto:9.5,top:2.5,z:2.95,y:2.12,barrera:true,rapido:false});
const base={...canonico,z:2.68,y:1.65};
export const casos=[base,canonico,{...base,rapido:true},{...base,barrera:false,z:0,y:.35},{...base,distancia:18,lateral:-1,z:2.72,y:.11,top:0,efecto:0},{...base,z:-2.72,efecto:-7}];
export const salto=t=>Math.max(0,.38-5*(t-.39)**2);

// Resolver sin postes para medir la llegada ideal. La jugada real sí incluye colisiones.
function resolver(c,campo){
 const L=campo.largo/2,b=new Balon(campo),v=c.kmh/3.6;
 b.chocarArco=()=>{};
 let a=Math.atan2(c.z-c.lateral,c.distancia)+c.efecto*.019, h=.31;
 const inicio=()=>{
   b.colocar(L-c.distancia,c.lateral);
   b.v.set(Math.cos(a)*Math.cos(h),Math.sin(h),Math.sin(a)*Math.cos(h)).multiplyScalar(v);
   b.w.set(0,c.efecto*tau,-c.top*tau);
 };
 if(c.y<=BALON.radio+.001){
   a=Math.atan2(c.z-c.lateral,c.distancia); h=0;
 } else for(let n=0;n<14;n++){
   inicio();
   for(let i=0;i<380 && b.p.x<L;i++) b.paso(dt);
   const f=(b.p.x-L)/Math.max(1,b.v.x);
   const dz=c.z-b.p.z+f*b.v.z,dy=c.y-b.p.y+f*b.v.y;
   if(Math.hypot(dz,dy)<.0001)break;
   a+=limite(dz/c.distancia,-.14,.14);
   h=limite(h+dy/c.distancia,.01,.72);
 }
 inicio();
 return b;
}

export function simularLibre(c,campo=CANCHA7){
 const L=campo.largo/2,A=campo.arco.ancho/2;
 // La mira es la referencia en seco. El viento y el césped pueden alterar el resultado.
 const pred=resolver(c,campo), b=new Balon(campo);
 b.humedad=c.humedad??0;
 b.viento=c.viento??0;
 b.colocar(L-c.distancia,c.lateral); b.v.copy(pred.v);b.w.copy(pred.w);
 const muro=b.p.clone().addScaledVector(new THREE.Vector3(c.distancia,0,-c.lateral).normalize(),9.15);
 const cuadros=[];
 let resultado='', instante=0, portero=0;
 const giro=new THREE.Quaternion(), eje=new THREE.Vector3();
 for(let i=0;i<=360;i++){
   const t=i*dt,p=b.p;
   if(i){
     const choques=b.paso(dt);
     giro.premultiply(new THREE.Quaternion().setFromAxisAngle(eje.copy(b.w).normalize(),b.w.length()*dt));
     const meta=limite(p.z+b.v.z*Math.max(0,(L-p.x)/Math.max(1,b.v.x)), -A,A);
     if(t>(c.rapido?.14:.52) && !resultado){
       const paso=dt*(c.rapido?5:2.15);
       portero+=limite(meta-portero,-paso,paso);
     }
     if(!resultado){
       const lado=Math.abs(p.z-muro.z);
       if(c.barrera && ((Math.abs(p.x-muro.x)<.27 && lado<1.18 && p.y<1.94+salto(t) && p.y>salto(t)-.11) ||
         (Math.abs(p.x-muro.x-.43)<.3 && lado<1 && p.y<.51))){
         resultado='Barrera'; b.v.x*=-.36; b.v.y*=.45;
       } else if(Math.abs(p.x-L+.74)<.37 && Math.abs(p.z-portero)<.97 && p.y<2.1){
         resultado='Atajada'; b.v.set(-4,2,3*Math.sign(p.z||1));
       } else if(choques.length) resultado='Poste';
       else if(p.x>L+BALON.radio)resultado=b.dentroArco?'¡Gol!':'Fuera';
       if(resultado) instante=i;
     }
   }
   cuadros.push({p:p.clone(),giro:giro.clone(),portero});
 }
 let maxY=0, alturaMuro=0, cerca=Infinity, curva=0;
 for (const {p} of cuadros.slice(0,instante||330)) {
   maxY=Math.max(maxY,p.y);
   if (Math.abs(p.x-muro.x)<cerca){cerca=Math.abs(p.x-muro.x);alturaMuro=p.y}
   const lineal=c.lateral+(p.x-L+c.distancia)*(c.z-c.lateral)/c.distancia;
   curva=Math.max(curva,Math.abs(p.z-lineal));
 }
 return {cuadros,muro,maxY,alturaMuro,curva,resultado:resultado||'Fuera',instante:instante||330};
}
