import * as THREE from 'three';

// Suelo del estadio y proyección inversa de las dos vistas planas. El apuntado
// es independiente del vector de carrera, también durante una carga de tiro.
export function puntoCancha(x,y,w,h,plano,camara,destino){
  if(plano){
    if(!(plano.kx>0&&plano.ky>0))return false;
    const a=(x-plano.ox)/plano.kx,b=(y-plano.oy)/plano.ky;
    destino.set(plano.vertical?-b:a,0,plano.vertical?a:b);
  }else{
    if(!camara||!(w>0&&h>0))return false;
    const origen=camara.position;
    destino.set(x*2/w-1,1-y*2/h,.5).unproject(camara).sub(origen);
    if(destino.y>=-1e-6)return false;
    destino.multiplyScalar(-origen.y/destino.y).add(origen);
    destino.y=0;
  }
  return Number.isFinite(destino.x+destino.z);
}

export function conectarRaton({partido:p,director,renderer,disponible}){
  const juego=document.getElementById('juego');
  const marca=document.createElement('div');
  marca.id='puntero7';marca.hidden=true;marca.setAttribute('aria-hidden','true');
  juego.append(marca);
  const sitio=new THREE.Vector3(),direccion=new THREE.Vector3(),pos=new THREE.Vector3();
  let x=0,y=0,vence=0,derecho=false,soltar=false,pase=null,activo=false;
  function proyectar(j,w,h,plano,cam){
    if(plano){
      const u=plano.vertical?j.p.z:j.p.x,v=plano.vertical?-j.p.x:j.p.z;
      pos.set(plano.ox+u*plano.kx,plano.oy+v*plano.ky,0);
    }else{
      pos.copy(j.p);pos.y=.8;pos.project(cam);
      pos.x=(1+pos.x)*w/2;pos.y=(1-pos.y)*h/2;
    }
  }
  function objetivo(tiro,soloReceptor=false){
    const b=p.balon.dueno;
    const j=b?.sostiene && b.equipo===p.usuario?b:p.activo;
    if(!j||!j.p)return;
    const plano=renderer.cpu?p.planoPantalla:null;
    if(renderer.cpu&&!plano)return;
    const cam=director.camaraActiva,w=innerWidth,h=innerHeight;
    if(!puntoCancha(x,y,w,h,plano,cam,sitio))return;
    if(tiro){
      // Apuntar al costado del arco incluso si la cámara no abarca la portería.
      const ancho=p.campo.arco.ancho/2-.4;
      const cerca=Math.abs(sitio.x-j.ataca*p.campo.largo/2)<5;
      const lateral=cerca?sitio.z/ancho:(sitio.z-j.p.z)/Math.max(3,Math.abs(sitio.x-j.p.x)*.34);
      return {lateral:Math.min(1,Math.max(-1,lateral))};
    }
    let mejor=null,dist=Infinity;
    const radio=renderer.arcade?Math.max(23,Math.min(55,plano.kx*1.45)):renderer.cpu?16:29;
    for(const m of p.equipos[j.equipo]){
      if(m===j||m.arquero||m.expulsado)continue;
      const d2=j.p.distanceToSquared(m.p);
      const maximo=p.campo.largo>64?(j.arquero?52:44):(j.arquero?45:34);
      if(d2<1.7**2||d2>maximo**2)continue;
      proyectar(m,w,h,plano,cam);
      if(Math.abs(pos.z)>1)continue;
      const dx=x-pos.x,dy=y-pos.y+(renderer.arcade?radio*.55:0);
      const d=dx*dx+dy*dy;
      if(d<radio*radio&&d<dist){mejor=m;dist=d}
    }
    if(soloReceptor)return mejor;
    direccion.subVectors(mejor?.p||sitio,j.p);direccion.y=0;
    if(direccion.lengthSq()<.25)direccion.set(0,0,0);
    return {dir:direccion.normalize().clone(),receptor:mejor};
  }
  function mover(e){
    x=e.clientX;y=e.clientY;
    activo=true;vence=performance.now()+1500;
    marca.style.transform='translate3d('+x+'px,'+y+'px,0)';
  }
  function cancelar(){
    if(derecho||soltar)p.carga=null;
    derecho=soltar=activo=false;pase=null;
    const m=p.mando;
    m.apunte=m.destinatario=m.lateral=null;
    p.sugeridoRaton=null;marca.hidden=true;
    juego.classList.remove('apuntando7');
  }
  juego.addEventListener('contextmenu',e=>{if(disponible())e.preventDefault()});
  juego.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&disponible())mover(e);
  });
  juego.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||!disponible()||e.target!==renderer.domElement)return;
    if(![0,1,2].includes(e.button))return;
    e.preventDefault();mover(e);document.activeElement?.blur();
    if(e.button===2){
      derecho=true;e.target.setPointerCapture(e.pointerId);
    }else if(!derecho){
      pase={...objetivo(false),tipo:e.button===1?'centro':e.ctrlKey?'filtrado':'pase'};
    }
  });
  window.addEventListener('pointerup',e=>{
    if(e.pointerType!=='mouse'||e.button!==2||!derecho)return;
    if(!disponible()){cancelar();return}
    mover(e);derecho=false;soltar=true;
  });
  juego.addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')cancelar()});
  juego.addEventListener('pointerleave',()=>{if(!derecho&&!soltar)activo=false});
  function leer(m){
    if(!disponible()){if(activo||derecho||soltar||pase)cancelar();return}
    const mostrar=activo&&(derecho||soltar||performance.now()<vence);
    if(mostrar!==!marca.hidden){
      marca.hidden=!mostrar;juego.classList.toggle('apuntando7',mostrar);
    }
    if(derecho||soltar){
      m.lateral=objetivo(true)?.lateral??0;
      if(derecho)m.tiroMantiene=true;
      if(soltar)m.tiroSuelta=true;
      soltar=false;
    }else if(!m.tiroSuelta)m.lateral=null;
    if(pase){
      m[pase.tipo]=true;m.apunte=pase.dir;m.destinatario=pase.receptor;
      pase=null;
    }
    if(mostrar){
      const cargar=derecho||m.lateral!=null;
      const dueno=p.balon.dueno;
      const elegido=!cargar&&dueno&&(dueno===p.activo||(dueno.sostiene&&dueno.equipo===p.usuario))?objetivo(false,true):null;
      p.sugeridoRaton=elegido||null;
      const rotulo=cargar?'Tiro':elegido?String(elegido.numero):'';
      if(marca.dataset.texto!==rotulo)marca.dataset.texto=rotulo;
      marca.classList.toggle('disparo',cargar);
    }else p.sugeridoRaton=null;
  }
  return {leer,cancelar};
}
