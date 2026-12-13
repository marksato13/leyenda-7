import * as THREE from 'three';
import { guardarPostal } from './postal.js';
import { crearFiesta } from './fiesta.js';
import { CANCHA7, EQUIPOS } from '../config.js';

// El mapa conserva la orientación de TV aunque el director cambie de cámara.
function dibujarMapa(canvas,partido,receptor){
  const {largo:ancho,ancho:alto,area:AREA,arco,circulo}=partido.campo||CANCHA7;
  const ctx=canvas.getContext('2d'),k=Math.min((canvas.width-26)/ancho,(canvas.height-24)/alto);
  ctx.setTransform(k,0,0,k,canvas.width/2,canvas.height/2);
  ctx.clearRect(-canvas.width/(2*k),-canvas.height/(2*k),canvas.width/k,canvas.height/k);
  ctx.lineWidth=1.9/k;ctx.strokeStyle='#ffffff80';
  ctx.strokeRect(-ancho/2,-alto/2,ancho,alto);
  ctx.beginPath();ctx.moveTo(0,-alto/2);ctx.lineTo(0,alto/2);
  ctx.moveTo(circulo,0);ctx.arc(0,0,circulo,0,2*Math.PI);ctx.stroke();
  for(const s of [-1,1]){
    ctx.strokeRect(s*ancho/2,-AREA.ancho/2,-s*AREA.largo,AREA.ancho);
    ctx.strokeRect(s*ancho/2,-arco.ancho/2,s*arco.fondo,arco.ancho);
  }
  function punto(p,r,relleno,borde){
    ctx.beginPath();ctx.arc(p.x,p.z,r*5/k,0,2*Math.PI);
    ctx.fillStyle=relleno;ctx.fill();ctx.strokeStyle=borde;ctx.stroke();
  }
  for(const j of partido.todos){
    if(j.expulsado)continue;
    if(j===partido.activo||j===receptor)punto(j.p,2.1,'#0002',j===receptor?'#ffdb58':'#ffffff');
    punto(j.p,1.23,j.equipo?'#55adff':'#ff3455',j.equipo?'#0c2444':'#fff4de');
  }
  punto(partido.balon.p,1.05,'#fff','#101a2e');
}

export function crearPartidaUI({partido:p,director,eventos,libre,menu,revancha}){
  const hud=document.getElementById('hud');
  hud.insertAdjacentHTML('beforeend',`
    <div class="lectura">
      <canvas id="mapa" aria-label="Mapa de la cancha. El equipo local ataca a la derecha." width="350" height="230"></canvas>
      <div id="activoJ" hidden></div><div id="destinoJ" hidden></div>
      <div id="pistaJ" hidden></div><div id="fondoJ" hidden><i></i></div>
    </div>
    <section id="resultadoJ" aria-label="Resultado del partido" hidden>
      <div class="acta">
        <div class="cabActa"><i>LEYENDA 7</i><span>FINAL &nbsp; 90:00</span></div>
        <h2></h2>
        <div class="equiposActa"><strong>Perú</strong><b></b><strong>Chile</strong></div>
        <div id="dominio7"></div><div class="datosActa"></div><p id="avanceClub" hidden></p>
        <button id="postal7" type="button">Guardar resultado en PNG</button>
        <div class="botonesActa"><button>Revancha</button><button>Menú</button></div>
      </div>
    </section>`);
  const $=id=>document.getElementById(id), mapa=$('mapa'),activo=$('activoJ'),destino=$('destinoJ'),pista=$('pistaJ'),resultado=$('resultadoJ');
  const podio=crearFiesta(p,hud,eventos);
  const botones=resultado.querySelectorAll('.botonesActa button');
  botones[0].onclick=revancha;botones[1].onclick=menu;
  const datos={Remates:[0,0],Pases:[0,0],Quites:[0,0],Atajadas:[0,0]};
  let candidato=null,proxMapa=-Infinity,consejoHasta=0,ultimaPista='',oculto=false,estadoMapa='';
  const vector=new THREE.Vector3();
  const postal=$('postal7');
  postal.onclick=async()=>{
    postal.disabled=true;
    try{await guardarPostal(p,datos,p.porcentajes);postal.textContent='Descargar otra copia'}
    catch{postal.textContent='Reintentar descarga'}
    finally{postal.disabled=false;postal.blur()}
  };
  function fin(ver){
    resultado.hidden=!ver;
    document.body.classList.toggle('pitazo',ver);
    if(!ver){podio(false);return}
    const [a,b]=p.marcador;
    const [local,rival]=p.porcentajes;
    postal.textContent='Guardar resultado en PNG';
    const dominio=$('dominio7');
    dominio.textContent=local+rival?local+' %    Posesión    '+rival+' %':'Sin posesión registrada';
    dominio.style.setProperty('--per',local+'%');
    resultado.querySelector('.cabActa span').textContent='FINAL · 90:00 · '+p.duracion/60+' min';
    resultado.querySelector('h2').textContent=a===b?'Empate':a>b?'¡Victoria!':'Derrota';
    resultado.querySelectorAll('.equiposActa strong').forEach((el,i)=>el.textContent=EQUIPOS[i].nombre.length<=11?EQUIPOS[i].nombre:EQUIPOS[i].corto);
    const avance=$('avanceClub'),texto=p.cerrarTemporada?.(datos);
    if(p.titulo)resultado.querySelector('h2').textContent=p.titulo==='Primera'?'¡Campeón de Primera!':'¡Copa del Sur!';
    podio(a>b||!!p.titulo);
    avance.hidden=!texto;avance.textContent=texto||'';
    resultado.querySelector('.equiposActa b').textContent=a+' – '+b;
    const tabla=resultado.querySelector('.datosActa');
    tabla.replaceChildren();
    for(const [nombre,[x,y]] of Object.entries(datos)){
      const item=document.createElement('div');
      item.innerHTML='<b>'+x+'</b><span>'+nombre+'</span><b>'+y+'</b>';
      tabla.append(item);
    }
  }
  eventos.on('inicio',({trasGol})=>{
    proxMapa=-Infinity;candidato=null;ultimaPista='';
    if(!trasGol){for(const valores of Object.values(datos))valores.fill(0);fin(false)}
  });
  for(const [nombre,tipo] of Object.entries({tiro:'Remates',pase:'Pases',quite:'Quites',atajada:'Atajadas'})){
    eventos.on(nombre,d=>{
      if(libre.activo&&!libre.oficial)return;
      const equipo=d?.j?.equipo??d?.de?.equipo??d?.equipo??(nombre==='atajada'?1:0);
      if(equipo===0||equipo===1)datos[tipo][equipo]++;
    });
  }
  eventos.on('final',()=>{if(p.estado==='final'){fin(true);$('continuar').hidden=true}});
  function indicar(el,j,y){
    if(!j||director.renderer.cpu){el.hidden=true;return}
    vector.set(j.p.x,y,j.p.z).project(director.camaraActiva);
    const x=(vector.x+1)*innerWidth*.5,top=(1-vector.y)*innerHeight*.5;
    el.hidden=Math.abs(vector.z)>1||x<16||x>innerWidth-16||top<32||top>innerHeight;
    if(!el.hidden)el.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(top)+'px,0) translate(-50%,-100%)';
  }
  function consejo(dueno){
    if(p.estado==='gol'||p.estado==='final'||p.autopiloto)return '';
    const tacto=document.body.classList.contains('conTacto');
    const pase=tacto?'Pase':'Espacio',tiro=tacto?'Tiro':'K';
    if(p.estado==='reanudar'&&p.reanuda.tipo==='penal'){
      const r=p.reanuda,cobra=p.manejado(r.sacador);
      const tecla=r.equipo===p.usuario?tiro:'Punto';
      return cobra?'Penal  ·  Apunta y suelta '+tecla:'Penal para '+EQUIPOS[r.equipo].nombre;
    }
    if(p.saqueCentro && p.manejado(p.saqueCentro)){
      const equipo=p.saqueCentro.equipo;
      return (equipo===p.usuario?pase:'Intro')+'  ·  Saca para '+EQUIPOS[equipo].corto;
    }
    if(p.estado==='reanudar'&&p.reanuda.equipo===0)return pase+'  ·  '+(p.reanuda.tipo==='inicio'?'Saca para '+EQUIPOS[0].corto:'Ponla en juego');
    if(p.pared && dueno===p.pared.apoyo && dueno.equipo===p.usuario && p.carga==null &&
       p.mejorCompanero(dueno,p.mando.dir)===p.pared.corredor)return pase+'  ·  Devuelve la pared';
    if(p.reanuda?.tipo==='inicio'&&p.reanuda.equipo===1&&(p.estado==='reanudar'||p.saqueCentro))return 'Saca '+EQUIPOS[1].nombre;
    if(dueno?.protegiendo&&dueno===p.activo)return tacto?'Cubriendo  ·  Suelta para acelerar':'Cubriendo  ·  Suelta T o RB para acelerar';
      if(p.reloj>42)return '';
    if(dueno?.equipo===0){
      if(dueno.sostiene)return pase+'  ·  Sal con el arquero';
      if(p.carga!=null)return 'Suelta '+tiro+' para rematar';
      if(dueno.p.x>8 && Math.abs(dueno.p.z)>11)return tacto?'Centro  ·  Al área':'O  ·  Centro con efecto';
      if(dueno.p.x>10)return 'Mantén '+tiro+' y suelta';
      if(p.reloj<6&&!datos.Pases[0])return pase+'  ·  Primer pase';
      if(dueno.sprint && !p.fijo && !dueno.accion)return tacto?'Pase en carrera  ·  Pared':'Shift + Espacio  ·  Pared';
      if(dueno.p.x>0)return tacto?'Filtrar  ·  Al espacio':'U  ·  Finta      I  ·  Pase al espacio';
      return tacto?'Palanca al borde para correr':'WASD  ·  Shift para correr';
    }
    if(dueno?.equipo===1)return tacto?'Mantén Presión o toca Pase para quitar':'E  ·  Presionar       Espacio  ·  Barrida';
    return '';
  }
  function actualizar(){
    if(oculto||!resultado.hidden)return;
    const cv=director.renderer.domElement;
    const jugable=p.estado!=='gol'&&!p.autopiloto&&!director.mosaico;
    const a=jugable?p.activo:null,dueno=p.balon.dueno;
    if(p.t>=proxMapa||estadoMapa!==p.estado){
      estadoMapa=p.estado;
      proxMapa=p.t+.065;
      candidato=a&&dueno===a&&!a.accion&&!a.arquero?p.sugeridoRaton||p.mejorCompanero(a,p.mando.dir):null;
      const ocultarMapa=director.mosaico||!jugable||(director.renderer.cpu ?
        !director.renderer.arcade||director.renderer.vertical : director.activa==='tactica');
      if(mapa.hidden!==ocultarMapa)mapa.hidden=ocultarMapa;
      if(!ocultarMapa&&mapa.clientWidth)dibujarMapa(mapa,p,candidato);
      const mensaje=jugable?consejo(dueno):'';
      if(mensaje!==ultimaPista){
        ultimaPista=mensaje;
        if(mensaje){
          pista.textContent=mensaje;
          consejoHasta=p.t+(p.estado==='reanudar'?3:2.6);
        }
      }
      pista.hidden=!jugable||!mensaje||(p.t>consejoHasta&&!p.saqueCentro&&!(p.estado==='reanudar'&&p.reanuda.tipo==='penal'));
    }
    if(cv.width>0){
      indicar(activo,p.carga===null?a:null,2.12);
      const res=$('fondoJ');res.hidden=!a||!(a.energia<.99);
      if(!res.hidden){res.firstChild.style.transform='scaleX('+a.energia+')';res.classList.toggle('agotado',a.energia<.25)}
      if(!activo.hidden&&activo.textContent!==String(a.numero))activo.textContent=a.numero;
      indicar(destino,a&&dueno===a&&!a.accion?candidato:null,2.12);
    }
  }
  return {
    actualizar,
    reiniciar(){fin(false);$('continuar').hidden=false},
    ayuda(){oculto=!oculto;hud.querySelector('.lectura').hidden=oculto;proxMapa=-Infinity},
  };
}
