import * as THREE from 'three';
import { CANCHA7, BALON } from '../config.js';
import { animar, elegirDetalle } from '../mundo/cuerpo.js';
import { actualizarEstadio } from '../mundo/estadio.js';
import { simularLibre, casos, salto } from './trayectoria.js';
const limite=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));

export function crearLibre({partido,escena,renderer,eventos,entrada}){
 let campo=CANCHA7,L=campo.largo/2;
 const ui=document.createElement('section');
 ui.id='libre';
 ui.setAttribute('aria-label','Tiro libre');
 ui.innerHTML=`<div class="ala">
 <div class="objetivo">Apunta al arco <b></b><div id="blanco" role="img" aria-label="Apunta con el dedo o las flechas"><i></i></div></div>
 <label for="efectoLibre">Efecto <b></b></label>
 <input id="efectoLibre" type="range" min="-12" max="12" step="0.5">
 </div>
 <div class="ala balonLibre">
 <div class="campo">Coloca el balón <b></b><div id="cancha" role="img" aria-label="Mueve el balón con el dedo o WASD"><i></i></div></div>
 <label for="potenciaLibre">Potencia <b></b></label>
 <input id="potenciaLibre" type="range" min="80" max="118">
 </div>
 <div class="centralLibre">
 <div class="resumen" aria-live="polite"></div>
 <div class="filaLibre"><output></output>
 <select aria-label="Jugada"><option>Esquina derecha</option><option>Canónico</option><option>Arquero rápido</option><option>Bajo sin barrera</option><option>Rasante al palo largo</option><option>Esquina izquierda</option></select></div>
 <div class="accionesLibre"><button>Patear<span> · K</span></button><button>Vista<span> · V</span></button><button>Preparar<span> · R</span></button><button>Volver<span> · Esc</span></button></div>
 <small>Flechas para apuntar · WASD para colocar · Q/E para el efecto · Mantén K y suelta para patear</small>
 </div>`;
 ui.hidden=true;document.body.append(ui);
 const serie=document.createElement('div');
 serie.id='serieLibre';serie.hidden=true;serie.setAttribute('role','status');document.body.append(serie);
 let intentos=0,goles=0,racha=0;
 // F abre el ensayo en pausa. Solo el árbitro envía la posición de una falta real.
 const oficial=()=>enPartido && !!origen;
 const pateador=()=>partido.equipos[0][6].expulsado?partido.equipos[0].find(j=>!j.expulsado&&!j.arquero):partido.equipos[0][6];
 function contar(){
   serie.innerHTML='Goles <b>'+goles+' / '+intentos+'</b> &nbsp;·&nbsp; Racha <b>'+racha+'</b>';
 }
 const menu=ui.querySelector('select'), estado=ui.querySelector('output');
 const cam=new THREE.PerspectiveCamera(42,1,.05,250);
 const mira=new THREE.Mesh(new THREE.RingGeometry(.14,.21,36),new THREE.MeshBasicMaterial({color:0xffd64e,side:THREE.DoubleSide,depthTest:false}));
 mira.rotation.y=Math.PI/2;mira.visible=false;escena.add(mira);
 const estela=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffdf94}));
 estela.visible=false;escena.add(estela);
 const hud=document.getElementById('hud');
 let activo=false, c, jugada, reloj, vista, carga, rep, enPartido, anotado, origen, terminado=false;
 const blanco=ui.querySelector('#blanco'), cancha=ui.querySelector('#cancha');
 const efecto=ui.querySelector('#efectoLibre'),potencia=ui.querySelector('#potenciaLibre');
 const [alto,giro,distancia,velocidad]=ui.querySelectorAll('b');
 const pie=new THREE.Vector3(),direccion=new THREE.Vector3(),barrera=new THREE.Vector3();
 const resumen=ui.querySelector('.resumen'),punto=blanco.querySelector('i');
 const [patear,ver,nuevo,volver]=ui.querySelectorAll('button');
 ver.hidden=!!renderer.cpu;
 function texto(el,s){if(el.textContent!==s)el.textContent=s}
 function sincronizar(){
   const kmh=carga?Math.round(80+38*carga):c.kmh;
   if(efecto.valueAsNumber!==c.efecto)efecto.value=c.efecto;
   if(potencia.valueAsNumber!==kmh)potencia.value=kmh;
   texto(giro,(c.efecto>0?'+':'')+c.efecto.toFixed(1)+' rps');
   texto(velocidad,kmh+' km/h');
   texto(alto,c.y.toFixed(2)+' m');
   texto(distancia,c.distancia.toFixed(1)+' m');
   cancha.firstElementChild.style.left=(50+c.lateral*3.75)+'%';
   cancha.firstElementChild.style.top=(17+(c.distancia-17)*76/13)+'%';
   punto.style.left=limite(.5+c.z/campo.arco.ancho)*100+'%';punto.style.top=limite(1-c.y/campo.arco.alto)*100+'%';
 }
 efecto.oninput=()=>{if(!jugada){c.efecto=efecto.valueAsNumber;sincronizar()}};
 potencia.oninput=()=>{if(!jugada){carga=0;c.kmh=potencia.valueAsNumber;sincronizar()}};
 // Al soltar el dedo, las flechas vuelven a controlar la mira.
 for(const input of [efecto,potencia])input.onpointerup=()=>input.blur();
 function apuntar(e){
   if(jugada)return;
   const r=blanco.getBoundingClientRect();
   c.z=campo.arco.ancho*(limite((e.clientX-r.left)/r.width)-.5);
   c.y=limite(campo.arco.alto*(1-(e.clientY-r.top)/r.height),BALON.radio,campo.arco.alto);
   sincronizar();
 }
 blanco.onpointerdown=e=>{blanco.setPointerCapture(e.pointerId);apuntar(e)};
 blanco.onpointermove=e=>{if(blanco.hasPointerCapture(e.pointerId))apuntar(e)};
 function colocar(e){
   if(jugada||origen)return;
   const r=cancha.getBoundingClientRect();
   c.lateral=limite(((e.clientX-r.left)/r.width-.5)*24/.9,-12,12);
   c.distancia=limite(17+13*((e.clientY-r.top)/r.height-.17)/.76,17,30);
   sincronizar();
 }
 cancha.onpointerdown=e=>{cancha.setPointerCapture(e.pointerId);colocar(e)};
 cancha.onpointermove=e=>{if(cancha.hasPointerCapture(e.pointerId))colocar(e)};
 const vistas=['Pateador','Arco','Trayectoria','Cenital','Lateral'];
 function preparar(conservar=false){
   if(oficial() && jugada)return;
   if(!conservar)c={...casos[menu.selectedIndex],...origen};
   jugada=null;terminado=false;
   nuevo.firstChild.data='Preparar';
   resumen.textContent='';ui.classList.remove('lanzado');cancha.parentElement.hidden=!!origen;patear.disabled=false;
   rutaLibre.hidden=!oficial();
   nuevo.hidden=oficial();menu.hidden=!!origen;
   volver.firstChild.data=enPartido?'Al partido':'Menú'; reloj=-2.2; vista=rep=carga=0;
   sincronizar();
 }
 function iniciar(falta=false, posicion=null){
   ver.hidden=!!renderer.cpu;
   if(activo)return;
   campo=partido.campo||CANCHA7;L=campo.largo/2;
   activo=true; enPartido=falta===true;anotado=false;origen=posicion;jugada=null;
   serie.hidden=oficial();
   if(!oficial()){intentos=goles=racha=0;contar()}
   entrada.limpiar();
   if(enPartido)menu.selectedIndex=0;
   partido.carga=null;
   partido.mando.pase=partido.mando.tiroSuelta=partido.mando.tiroMantiene=false;
   hud.style.visibility='hidden';ui.hidden=false;menu.disabled=false;preparar();
 }
 function cerrar(jugarCorto=false){
   activo=false;ui.hidden=true;serie.hidden=true;hud.style.visibility='';
   mira.visible=estela.visible=false;
   for(const j of partido.todos){j.cuerpo.raiz.visible=!j.expulsado;j.cuerpo.raiz.rotation.z=0}
   if(anotado)partido.saqueInicial(1);
   else if(oficial() && jugarCorto===true && !jugada){
     partido.reanudar('falta',partido.usuario,L-origen.distancia,origen.lateral,partido.activo);
   }
   else if(oficial())partido.reanudar('meta',1,L-Math.max(campo.meta,4),0);
   eventos.emitir('cerrarLibre',{enPartido});
   partido.actualizarVisual(0);entrada.finCuadro();
 }
 function tirar(){
   if(jugada)return;
   if(carga)c.kmh=Math.round(80+38*carga);
   carga=0;
   jugada=simularLibre({...c,humedad:partido.balon.humedad,viento:partido.balon.viento},campo);
   rutaLibre.hidden=true;
   ui.classList.add('lanzado');patear.disabled=true;menu.disabled=oficial();
   estela.geometry.dispose();estela.geometry=new THREE.BufferGeometry().setFromPoints(jugada.cuadros.map(f=>f.p));
   eventos.emitir('silbato',{});
 }
 const acciones=[tirar,()=>vista=(vista+1)%5,()=>preparar(!!jugada),cerrar];
 ui.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{b.blur();acciones[i]()});menu.onchange=()=>{preparar();menu.blur()};
 const rutaLibre=document.createElement('button');
 rutaLibre.id='rutaLibre7';rutaLibre.textContent='Pizarra';rutaLibre.hidden=true;
 nuevo.after(rutaLibre);
 rutaLibre.onclick=()=>{
   if(!activo||!oficial()||jugada)return;
   cerrar(true);eventos.emitir('pizarraLibre',{});
 };
 addEventListener('keydown',e=>{
   if(!activo)return;
   const k=e.code;
   if(e.target.type==='range' && /^(Arrow|Home|End|Page)/.test(k))return;
   if(e.target.tagName==='SELECT' && k!=='Escape')return;
   if(k==='Escape'){e.stopImmediatePropagation();cerrar();return}
   if(k==='KeyP'){e.stopImmediatePropagation();if(!e.repeat)eventos.emitir('pausaLibre');return}
   if(k.startsWith('Arrow'))e.preventDefault();
   e.stopImmediatePropagation();

   if(k==='KeyV'&&!e.repeat)acciones[1]();
   if(k==='KeyR'&&!e.repeat)acciones[2]();
   if(jugada)return;
   if(k==='KeyK'&&!e.repeat)carga=.001;
   const pasoMira=partido.talentos?.pasoMira()??.1;
   if(k==='ArrowRight')c.z=limite(c.z+pasoMira,-4,4);
   if(k==='ArrowLeft')c.z=limite(c.z-pasoMira,-4,4);
   if(k==='ArrowUp')c.y=limite(c.y+pasoMira,.11,3.5);
   if(k==='ArrowDown')c.y=limite(c.y-pasoMira,.11,3.5);
   if(origen && ['KeyA','KeyD','KeyW','KeyS'].includes(k))return;
   if(k==='KeyA'||k==='KeyD')c.lateral=limite(c.lateral+(k==='KeyA'?-.5:.5),-12,12);
   if(k==='KeyW'||k==='KeyS')c.distancia=limite(c.distancia+(k==='KeyW'?-.5:.5),17,30);
   if(k==='KeyQ'||k==='KeyE')c.efecto=limite(c.efecto+(k==='KeyQ'?-.5:.5),-12,12);
   sincronizar();
 },true);
 addEventListener('blur',()=>{if(activo&&carga){carga=0;sincronizar()}});
 addEventListener('keyup',e=>{if(activo&&e.code==='KeyK'&&carga)tirar()});
 function paso(dt){
   if(carga)carga=Math.min(1,carga+dt);
   if(!jugada || terminado)return;
   const antes=reloj;
   reloj+=dt*(rep?.72:1);
   if(!rep && antes<0 && reloj>=0)eventos.emitir('tiro',{equipo:0});
   const t=jugada.instante/120;
   if(antes<t && reloj>=t){
     resumen.textContent=jugada.resultado+' · '+t.toFixed(2)+' s · Altura máxima '+jugada.maxY.toFixed(2)+' m · Curva '+jugada.curva.toFixed(2)+' m';
   }
   if(!rep && antes<t && reloj>=t){
     const r=jugada.resultado;
     if(!oficial()){
       intentos++;
       if(r==='¡Gol!'){goles++;racha++}else racha=0;
       contar();nuevo.firstChild.data='Reintentar';
     }
     if(r==='¡Gol!'){
       if(oficial()&&!anotado){partido.marcador[0]++;anotado=true;}
       eventos.emitir('gol',{equipo:0,minuto:Math.floor(partido.minuto)+1,autor:pateador(),marcador:[...partido.marcador]});
     }else if(r==='Atajada'||r==='Poste')eventos.emitir(r.toLowerCase(),{});
   }
   if(reloj>t+1.15){
     if(rep<3){vista=rep++;reloj=-.65}
     else {terminado=true;volver.focus({preventScroll:true})}
   }
 }
 function cuadro(dt){
   entrada.leerMando();
   if(entrada.pulso('camaraSiguiente'))acciones[1]();
   if(!jugada){
     if(entrada.pulso('pase'))tirar();
     if(entrada.mantiene('tiro')&&!carga)carga=.001;
     if(entrada.solto('tiro')&&carga)tirar();
     const pad=navigator.getGamepads?.()?.[0];
     if(pad){
       const ax=pad.axes[0]||0,ay=pad.axes[1]||0;
       if(Math.abs(ax)>.22)c.z=limite(c.z+ax*2.4*dt,-4,4);
       if(Math.abs(ay)>.22)c.y=limite(c.y-ay*2.4*dt,.11,3.5);
       if(Math.abs(ax)>.22||Math.abs(ay)>.22)sincronizar();
     }
     if(carga)sincronizar();
   }
   entrada.finCuadro();
   const t=Math.min(reloj,3),i=limite(Math.round(t*120),0,360),f=jugada?.cuadros[i];
   const x=L-c.distancia,z=c.lateral;
   pie.set(x,BALON.radio,z);
   direccion.set(c.distancia,0,-z).normalize();
   const dx=direccion.x,dz=direccion.z;
   const muro=jugada?.muro||barrera.copy(pie).addScaledVector(direccion,9.15);
   const p=f?.p||pie,keeper=f?.portero||0;
   const m=partido.balon3d;m.position.copy(p);if(f)m.quaternion.copy(f.giro);
   partido.marca.visible=false;if(partido.marca2)partido.marca2.visible=false;
   mira.position.set(L,c.y,c.z);mira.visible=!jugada;
   estela.visible=vista===2&&!!jugada;estela.geometry.setDrawRange(0,i+1);
   const aspecto=innerWidth/innerHeight,vertical=aspecto<.85;
   const tramo=Math.hypot(c.distancia,z);
   const fov=vertical?Math.min(68,Math.max(48,24/aspecto)):42;
   if(cam.aspect!==aspecto || cam.fov!==fov){cam.aspect=aspecto;cam.fov=fov;cam.updateProjectionMatrix()}
   // La cámara y la carrera comparten el eje balón-arco, incluso desde una banda.
   if(vista===0){
     const retroceso=vertical?12:10.5;
     const altura=vertical?3.05:2.45;
     cam.position.set(x-retroceso*dx+.8*dz,altura,z-retroceso*dz-.8*dx);
     const pendiente=vertical ? .29 : innerHeight<560 ? .23 : .19;
     cam.lookAt(L,altura-(retroceso+tramo)*pendiente,0);
   }
   if(vista===1){cam.position.set(L+(vertical?16:6),2.6,-2);cam.lookAt(L-2,1,0);}
   if(vista===2){cam.position.set(p.x-3,1.7+p.y,p.z+1.5);cam.lookAt(p.x+1,p.y,p.z);}
   if(vista===3){
     const centro=vertical ? .14 : .31;
     const alto=(tramo+7)/(Math.tan(fov*Math.PI/360)*(vertical ? .43 : .49)*2);
     const cx=x+centro*c.distancia,cz=z*(1-centro);
     cam.position.set(cx-dx*.1,alto,cz-dz*.1);
     cam.lookAt(cx,0,cz);
   }
   if(vista===4){
     const radio=Math.max(24,(tramo*.5+6)/(aspecto*Math.tan(fov*Math.PI/360)));
     cam.position.set(x+.46*c.distancia-dz*radio,radio*.24,z*.54+dx*radio);
     cam.lookAt(x+.46*c.distancia,1,z*.54);
   }
   for(const j of partido.todos){
     const cuerpo=j.cuerpo,r=cuerpo.raiz;
     r.visible=!j.expulsado && (j.equipo===0?j===pateador():j.i===0||(c.barrera&&j.i<=5));
     if(!r.visible)continue;
     let vel=0,accion=null;
     if(j.equipo===0){
       const avance=limite(-t,0,1.2);
       vel=avance>0&&avance<1.2?3.1:0;
       r.position.set(x-dx*(.42+3*avance)+dz*(.12+avance),0,z-dz*(.42+3*avance)-dx*(.12+avance));
       r.rotation.y=Math.atan2(c.distancia,c.z-z);
       if(t>=-.4&&t<.32)accion={tipo:'patada',contacto:.4,t:t+.4,fuerza:1};
       cuerpo.fase=-avance*9;
     }else if(j.i===0){
       r.position.set(L-.55-.19*limite(t*3),0,keeper);
       r.rotation.y=-Math.PI/2;
       const vuelo=t-(jugada?.instante||160)/120+.31;
       if(vuelo>0&&Math.abs(keeper)>.25)accion={tipo:'estirada',lado:-Math.sign(keeper),t:vuelo};
     }else{
       r.position.set(muro.x,salto(t),muro.z+(j.i-2.5)*.56);
       r.rotation.y=-Math.PI/2;
       if(j.i===5)r.position.set(muro.x+.43,.21,muro.z-.88);
     }
     cuerpo.reloj=t+2.2;
     const celebra=j.equipo===0 && jugada?.resultado==='¡Gol!' && i>=jugada.instante ? t-jugada.instante/120 : undefined;
     animar(cuerpo,{dt:0,vel,accion,arquero:j.arquero,celebra});
     if(j.equipo===1&&j.i===5)r.rotation.z=-Math.PI/2;
     elegirDetalle(cuerpo,cam.position.distanceTo(r.position),renderer.getPixelRatio()>=1);
   }
   renderer.setViewport(0,0,innerWidth,innerHeight);renderer.setScissorTest(false);renderer.shadowMap.needsUpdate=true;
   if(!renderer.cpu)actualizarEstadio(escena,p,dt);
   renderer.render(escena,cam);
   const titulo=terminado?'Fin de jugada':rep?'Repetición '+rep+'/3':jugada?'En vivo':oficial()?'Falta a favor':'Práctica · Sin puntaje';
   const detalle=jugada?' · '+c.kmh+' km/h':origen?' · '+c.distancia.toFixed(1)+' m':'';
   texto(estado,titulo+' · '+(renderer.cpu?'Táctica':vistas[vista])+detalle);
 }
 return {iniciar,cerrar,paso,cuadro,get activo(){return activo},get enPartido(){return enPartido},get oficial(){return oficial()},get resultado(){return jugada?.resultado},get repeticion(){return rep}};
}



