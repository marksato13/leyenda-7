// El sol es ortográfico y no se desplaza durante una jugada. Solo el balón
// y los cuerpos cambian su sombra. Redibujar también su rectángulo ANTERIOR
// permite borrar la sombra vieja sin dejar rastros, incluso tras un corte.
export function crearRecorteSol(){
  const vacio=()=>({x0:1,y0:1,x1:0,y1:0});
  let viejo=vacio(),actual=vacio(),previo=null,mapa=null,matriz=null;
  let rx=0,ry=0;
  function incluir(x,y,z,radio){
    const px=matriz[0]*x+matriz[4]*y+matriz[8]*z+matriz[12];
    const py=matriz[1]*x+matriz[5]*y+matriz[9]*z+matriz[13];
    actual.x0=Math.min(actual.x0,px-rx*radio);actual.x1=Math.max(actual.x1,px+rx*radio);
    actual.y0=Math.min(actual.y0,py-ry*radio);actual.y1=Math.max(actual.y1,py+ry*radio);
  }
  return {
    invalidar(){previo=null},
    preparar(sombra,partido){
      mapa=sombra.map;
      if(!mapa){previo=null;return}
      matriz=sombra.matrix.elements;
      rx=Math.hypot(matriz[0],matriz[4],matriz[8]);
      ry=Math.hypot(matriz[1],matriz[5],matriz[9]);
      actual.x0=actual.y0=1;actual.x1=actual.y1=0;
      for(const j of partido.todos){
        const {raiz,mallas}=j.cuerpo;
        if(!raiz.visible||!(mallas[0].visible?mallas[0]:mallas[1]).castShadow)continue;
        incluir(raiz.position.x,1,raiz.position.z,2.6);
      }
      const p=partido.balon3d.position;
      incluir(p.x,p.y,p.z,.2);
      if(previo!==mapa)return;
      const w=mapa.width,h=mapa.height;
      const x=Math.max(0,Math.floor(w*Math.min(viejo.x0,actual.x0))-4);
      const y=Math.max(0,Math.floor(h*Math.min(viejo.y0,actual.y0))-4);
      const xmax=Math.min(w,Math.ceil(w*Math.max(viejo.x1,actual.x1))+4);
      const ymax=Math.min(h,Math.ceil(h*Math.max(viejo.y1,actual.y1))+4);
      if(xmax>x&&ymax>y&&(xmax-x)*(ymax-y)<w*h*.72){
        mapa.scissor.set(x,y,xmax-x,ymax-y);mapa.scissorTest=true;
      }
    },
    restaurar(actualizado){
      if(!mapa)return;
      mapa.scissorTest=false;mapa.scissor.set(0,0,mapa.width,mapa.height);
      if(actualizado){
        previo=mapa;
        const temporal=viejo;viejo=actual;actual=temporal;
      }
    }
  };
}
