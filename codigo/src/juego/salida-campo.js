import { EQUIPOS } from '../config.js';
import { animar, elegirDetalle } from '../mundo/cuerpo.js';
import { crearSprites } from '../motor/sprites.js';

// Dos hileras por selección cruzan la banda y se separan en un cuarto de
// círculo. La distancia recorrida determina tanto la orientación como el paso.
// Solo se mueven las representaciones, nunca las posiciones de simulación.
export function crearSalidaCampo(p,renderer,cam,duracion){
  const filas=[],vel=4.65/duracion, banda=-p.campo.ancho/2;
  const once=p.equipos[0].length===11;
  for(const equipo of p.equipos){
    const lider=equipo[equipo[0].equipo===p.usuario?p.titular:6];
    const grupo=[lider,...equipo.filter(j=>j!==lider)];
    grupo.forEach((j,i)=>{
      const lado=j.equipo?1:-1, exterior=i%2===1;
      const inicio=(grupo.length-1)*.8-1.15-Math.ceil(i/2)*1.6-(exterior?.72:0);
      const radio=exterior?2.6:4.05;
      const e=EQUIPOS[j.equipo],kit=j.arquero?e.arquero:e;
      const pose={cara:lado,camiseta:kit.camiseta,pantalon:kit.short,
        detalle:e.detalle,peru:!j.equipo&&!j.arquero,corre:vel/5};
      filas.push({j,lado,radio,inicio,pose});
    });
  }
  const sprite=renderer.cpu?crearSprites():null;
  function plano(){
    const lienzo=renderer.domElement,c=lienzo.getContext('2d');
    const w=lienzo.width,h=lienzo.height;
    const sx=Math.min(w/(once?22.8:17.4),h*.108),sy=Math.min(h*.061,1.8*sx);
    const frente=h*.406,alto=Math.min(sx*1.94,h*.135);
    c.save();c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#12233c';c.fillRect(0,0,w,h);
    const fila=h*.024;
    for(let i=0;i<5;i++){
      c.fillStyle=i%2?EQUIPOS[0].camiseta:'#fff3da';
      c.fillRect(0,h*.11+i*fila,w,fila);
    }
    c.fillStyle='#1e344d';c.fillRect(0,h*.23,w,h*.06);
    c.fillStyle='#08152c';c.fillRect(w/2-sx*4,h*.1,8*sx,h*.19);
    c.fillStyle='#e83e48';c.fillRect(w/2-sx*4,h*.1,8*sx,h*.01);
    const terreno=c.createLinearGradient(0,h*.29,0,h);
    terreno.addColorStop(0,'#0b6949');terreno.addColorStop(1,'#13a378');
    c.fillStyle=terreno;c.fillRect(0,h*.29,w,h*.71);
    c.fillStyle='#05272226';
    for(let x=w/2-Math.ceil(w/(16*sx))*8*sx;x<w;x+=8*sx)c.fillRect(x,h*.29,4*sx,h);
    c.fillStyle='#e3ffebde';
    const trazo=Math.max(1,sx*.07);
    c.fillRect(w/2-trazo/2,frente,trazo,h);c.fillRect(0,frente,w,trazo);
    filas.sort((a,b)=>a.z-b.z);
    c.fillStyle='#14294166';
    for(const f of filas){
      const x=w/2+f.x*sx,y=frente+f.z*sy;
      c.beginPath();c.ellipse(x,y,alto*.29,alto*.065,0,0,Math.PI*2);c.fill();
      sprite(c,f.j,x,y,alto,f.pose);
    }
    c.restore();
  }
  return (t,seg)=>{
    const u=Math.min(1,t/duracion);
    if(!renderer.cpu){
      const a=innerWidth/innerHeight;
      cam.aspect=a;cam.fov=a<1?40:29;cam.updateProjectionMatrix();
      const ancho=(once?8.9:6.4)+3*u;
      const distancia=Math.max(18,ancho/(a*Math.tan(cam.fov*Math.PI/360)));
      cam.position.set((u-.5)*3,5.1+2.2*u,banda+distancia+2);
      cam.lookAt(0,-.42,banda+1.8);
    }
    for(const f of filas){
      const {inicio,radio,lado,j}=f;
      const s=inicio+vel*t,a=Math.max(0,Math.min(s/radio,Math.PI/2));
      f.x=lado*(4.95-radio*Math.cos(a)+Math.max(0,s-radio*Math.PI/2));
      f.z=Math.min(s,0)+radio*Math.sin(a);
      const fase=j.zancada+t*vel*Math.PI/(.69+.97*vel/7.6);
      if(renderer.cpu)f.pose.paso=fase;
      else{
        const c=j.cuerpo;
        c.raiz.position.set(f.x,0,banda+f.z);c.raiz.rotation.set(0,lado*a,0);
        animar(c,{fase,vel,dt:seg,arquero:j.arquero});
        elegirDetalle(c,cam.position.distanceTo(c.raiz.position),true);
      }
    }
    if(renderer.cpu)plano();
  };
}
