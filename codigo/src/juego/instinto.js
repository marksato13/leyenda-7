import * as THREE from 'three';

// Estimación para leer el espacio. El fútbol sigue resolviéndose por física.
// No se sortea el éxito del pase ni se quita el derecho a interceptarlo.
export function leerPases(p,j,precision=0){
  const lista=[],limite=p.campo.largo>70?44:34;
  const linea=p.reglasPro&&p.exento!==j?p.lineaDefensiva(j.equipo)+.1:Infinity;
  for(const m of p.equipos[j.equipo]){
    if(m===j||m.arquero||m.expulsado||m.p.x*j.ataca>linea)continue;
    const dx=m.p.x-j.p.x,dz=m.p.z-j.p.z,d=Math.hypot(dx,dz);
    if(d<1.7||d>limite)continue;
    const presion=1-Math.min(1,p.rivalMasCerca(m).d/4);
    const riesgo=p.riesgoPase(j,dx,dz,d);
    const frontal=(dx*j.adelante.x+dz*j.adelante.z)/d;
    const destreza=Math.max(0,Math.min(1,precision+(j.bonoCantera||0)));
    const prob=Math.round(Math.min(98,Math.max(7,
      93 + 9*destreza - .55*d - 39*riesgo - 20*presion - 5*(1-frontal) - 4*(1-j.energia))));
    const peligro=dx*j.ataca/d*10+dx*j.ataca*.62-Math.abs(m.p.z)*.35;
    lista.push({m,prob,valor:prob+peligro});
  }
  return lista.sort((a,b)=>b.valor-a.valor).slice(0,3);
}

export function crearInstinto({partido:p,director,renderer,bucle,hud,eventos}){
  const visor=document.createElement('div');
  visor.id='instinto7';visor.hidden=true;
  visor.innerHTML='<canvas></canvas><span>Instinto · Toca un porcentaje para pasar</span>';
  const lienzo=visor.firstChild, ctx=lienzo.getContext('2d'), punto=new THREE.Vector3();
  const botones=Array.from({length:3},(_,i)=>{
    const boton=document.createElement('button');
    boton.onpointerdown=e=>{e.preventDefault();pase(i)};
    boton.onclick=()=>pase(i);
    visor.append(boton);
    return boton;
  });
  document.body.append(visor);
  let actual=null,hasta=0;
  const avisar=texto=>hud.avisar(texto,'',1.25);
  function cancelar(){
    if(!actual)return;
    bucle.escala=actual.velocidad;actual=null;visor.hidden=true;
  }
  function reiniciar(){cancelar();hasta=0}
  function activar(){
    const j=p.balon.dueno;
    if(actual)return;
    if(p.t<hasta){avisar('Instinto en '+Math.ceil(hasta-p.t)+' s');return}
    if(!j||j!==p.activo||!p.manejado(j)||j.sostiene||p.estado!=='juego'||j.accion||bucle.pausa){
      avisar('Controla el balón para leer la jugada');return;
    }
    if(director.mosaico){avisar('Usa una sola cámara para ver los pases');return}
    const opciones=leerPases(p,j,p.talentos?.precisionPase()||0);
    if(!opciones.length){avisar('Sin líneas de pase disponibles');return}
    hasta=p.t+10;
    actual={j,opciones,velocidad:bucle.escala,fin:performance.now()+1000,etiquetas:[]};
    bucle.escala*=.52;
    visor.lastElementChild.hidden=false;
    visor.querySelector('span').textContent=document.body.classList.contains('conTacto')?
      'Instinto · Toca un porcentaje para pasar':'Instinto · 1, 2 o 3 para pasar';
    visor.hidden=false;
    pintar();
  }
  function pase(i){
    if(!actual||bucle.pausa||actual.j!==p.balon.dueno||!actual.opciones[i])return;
    const destino=actual.opciones[i].m;
    if(destino.expulsado)return;
    p.mando.pase=true;
    p.mando.destinatario=destino;
    p.mando.apunte=destino.p.clone().sub(actual.j.p).normalize();
    cancelar();
  }
  function proyectar(j,w,h){
    if(renderer.cpu){
      const f=p.planoPantalla;
      if(!f)return null;
      const u=f.vertical?j.p.z:j.p.x,v=f.vertical?-j.p.x:j.p.z;
      return [f.ox+f.kx*u,f.oy+f.ky*v];
    }
    punto.copy(j.p);punto.y=.28;punto.project(director.camaraActiva);
    return Math.abs(punto.z)<=1?[(1+punto.x)*w/2,(1-punto.y)*h/2]:null;
  }
  function pintar(){
    if(!actual)return;
    const {j,opciones,fin}=actual;
    if(j!==p.balon.dueno||p.estado!=='juego'||bucle.pausa||performance.now()>=fin||
       director.mosaico||j.accion){cancelar();return}
    const w=innerWidth,h=innerHeight,k=Math.min(devicePixelRatio,2);
    if(lienzo.width!==Math.floor(w*k)||lienzo.height!==Math.floor(h*k)){
      lienzo.width=Math.floor(w*k);lienzo.height=Math.floor(h*k);
    }
    ctx.setTransform(k,0,0,k,0,0);ctx.clearRect(0,0,w,h);
    const origen=proyectar(j,w,h)||[w/2,h/2];
    const toque=document.body.classList.contains('conTacto');
    const superiores=Math.min(h*.4,144), inferior=Math.max(superiores+50,h-(toque?158:88));
    const ocupados=[];
    botones.forEach((boton,i)=>{
      const opcion=opciones[i];boton.hidden=!opcion;if(!opcion)return;
      const {m,prob}=opcion;
      const dest=proyectar(m,w,h);
      const fuera=!dest||dest[0]<0||dest[0]>w||dest[1]<0||dest[1]>h;
      const bordeX=dest?.[0]??(i+1)*w/4,bordeY=dest?.[1]??inferior;
      // Una opción fuera de cámara acaba en su etiqueta, sin dibujar de
      // vuelta desde el borde de la pantalla ni cubrir el minimapa.
      let x=Math.max(!toque&&w>560&&bordeY>h-185?Math.min(w*.45,218):49,Math.min(w-49,bordeX));
      let y=Math.max(superiores,Math.min(inferior,bordeY-30));
      const original=y;
      for(const salto of [0,-47,47,-94,94]){
        const v=original+salto;
        if(v>=superiores&&v<=inferior&&!ocupados.some(([a,b])=>Math.abs(a-x)<94&&Math.abs(b-v)<45)){y=v;break}
      }
      // Las líneas siguen al jugador, el objetivo pulsable se queda quieto.
      const fija=actual.etiquetas[i];
      if(fija&&fija.w===w&&fija.h===h){x=fija.x;y=fija.y}
      else actual.etiquetas[i]={x,y,w,h};
      ocupados.push([x,y]);
      const color=prob>=70?'#98ffbc':prob>=46?'#ffe279':'#ffb29f';
      ctx.setLineDash([9,5]);ctx.beginPath();ctx.moveTo(...origen);
      if(!fuera)ctx.lineTo(...dest);
      else ctx.lineTo(x,y);
      ctx.strokeStyle='#0d2139';ctx.lineWidth=4.6;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=2.6;ctx.stroke();
      if(!fuera){
        ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(...dest);ctx.lineTo(x,y);
        ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.stroke();
      }
      boton.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-50%)';
      boton.style.color=color;
      const texto=(toque?'':(i+1)+' · ')+(fuera?(bordeY>h?'↓ ':bordeY<0?'↑ ':bordeX<0?'← ':'→ '):'')+'N.º '+m.numero+' · '+prob+'%';
      if(boton.textContent!==texto)boton.textContent=texto;
      boton.dataset.dorsal=m.numero;
    });
  }
  eventos.on('inicio',({trasGol})=>{if(!trasGol)reiniciar();else cancelar()});
  eventos.on('gol',cancelar);eventos.on('final',cancelar);
  return {activar,pintar,cancelar,reiniciar,pase,get activo(){return !!actual},
    get restante(){return Math.max(0,Math.ceil(hasta-p.t))}};
}
