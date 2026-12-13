import * as THREE from 'three';
import { CANCHA11, PATROCINADORES, NARRADOR, RELATOS } from '../config.js';
import { volumenRelato } from '../audio/mezcla.js';
import { videoPenal } from './video-penal.js';
import { crearEstadio, actualizarEstadio } from '../mundo/estadio.js';
import { crearCuerpo, animar, elegirDetalle } from '../mundo/cuerpo.js';
import { crearBalon3d } from '../mundo/balon3d.js';

export function montarFinal(){
 const abrir=document.querySelector('#reto65'), d=document.createElement('dialog');
 d.id='final65';
 d.innerHTML=`<style>
 #final65{margin:auto;background:#091726;color:white;border:0;padding:0;width:min(1120px,98vw);max-height:98dvh;overflow:auto;border-radius:14px;font:600 15px system-ui}
 #final65::backdrop{background:#020916ed}
 #final65 header,#final65 footer{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 16px}
 #final65 header b{margin-right:auto;letter-spacing:2px}
 #final65 canvas{display:block;margin:auto;position:static;width:min(100%,125vh);height:auto;aspect-ratio:16/9}
 #final65 button,#final65 select,#final65 a{padding:10px 14px;background:#20374c;color:white;font:inherit;border:0;border-radius:7px;cursor:pointer}
 #final65 button:disabled{opacity:.55}
 #final65 #tirar65{color:#061724;background:#ccf257}
 #final65 output{display:block;padding:0 16px 12px;font-weight:400;color:#cadaed}
 #final65 [hidden]{display:none}
 @media(max-width:640px){#final65 header,#final65 footer{padding:8px;gap:5px}#final65 button,#final65 select{font-size:13px;padding:9px}}
 </style><header><b>LEYENDA 7　/　FINAL</b><button id="hist65">Baggio 1994 · 13 s</button><button id="cerrar65">Volver</button></header>
 <canvas width="1280" height="720" aria-label="Penal de once metros"></canvas>
 <footer><label>Destino <select><option value="-2.85">Izquierda</option><option value="0">Centro</option><option value="2.85">Derecha</option></select></label>
 <label>Altura <select><option value="1.6">Al ángulo</option><option value=".38">Rasante</option><option value="3.1">Por arriba</option></select></label>
 <button id="tirar65">Patear y grabar</button><a hidden download="Gol-Benchips.webm">Descargar video</a><button id="red65" hidden>Compartir</button></footer><output aria-live="polite">Elige tu remate. El clima pasa de sol a lluvia durante la secuencia.</output>`;
 document.body.append(d);
 const q=s=>d.querySelector(s), c=q('canvas'), status=q('output'), link=q('a'),share=q('#red65');
 let ctx=c.getContext('2d',{alpha:false});
 const [lado,altura]=d.querySelectorAll('select'), controles=d.querySelectorAll('select,#hist65,#tirar65');
 const ruta={foto:'./assets/anthony.png',intro:RELATOS.anuncio||'./assets/anuncio.mp3',gol:RELATOS.benchips||'./assets/benchips.mp3'};
 const imagen=url=>{const img=new Image();img.src=url;return img};
 const marca=(nombre,file)=>imagen(PATROCINADORES.find(p=>p.nombre===nombre)?.imagen||'./logos/'+file);
 let web,scene,cam,sol,relleno,j,g,b,tifo,imgs,frame,ac,salida,rec,archivo,activo=false,stats={g:0,f:0};
 const foco=new THREE.Vector3();
 const clips=new Map(), voces=new Set(), avisoInicial=status.textContent;
 let turno=0, estadioListo=false,encoder;
 function listo(video){
  archivo=video;
  link.href=URL.createObjectURL(archivo);link.hidden=share.hidden=false;
  status.textContent='¡Gol Benchips! Video listo para descargar o compartir.';
 }
 function limpiarVideo(){
  if(link.hasAttribute('href'))URL.revokeObjectURL(link.href);
  link.removeAttribute('href');archivo=null;link.hidden=share.hidden=true;
 }
 function detenerVoces(){
  for(const fuente of voces){fuente.stop();fuente.disconnect()}
  voces.clear();
 }
 function cargarVoz(url){
  if(!url||!volumenRelato())return null;
  if(!clips.has(url)){
   const pista=fetch(url).then(r=>r.arrayBuffer()).then(datos=>ac.decodeAudioData(datos))
    .catch(()=>{clips.delete(url);return null});
   clips.set(url,pista);
  }
  return clips.get(url);
 }
 function narrar(buffer,desde){
  if(!buffer||!volumenRelato())return 0;
  const fuente=ac.createBufferSource(), nivel=ac.createGain();
  nivel.gain.value=volumenRelato();
  fuente.buffer=buffer;fuente.connect(nivel);nivel.connect(ac.destination);
  if(salida)nivel.connect(salida);
  voces.add(fuente);
  fuente.onended=()=>{voces.delete(fuente);fuente.disconnect();nivel.disconnect()};
  fuente.start(desde);
  return desde+buffer.duration;
 }
 const clamp=x=>Math.max(0,Math.min(1,x));
 function init(){
  imgs=[imagen(ruta.foto),marca('Pragmatic','07-Pragmatic.png'),marca('Holistec','08-Holistec.png'),marca('PJG System','09-PJG System.png'),marca('Ben Chips','01-Ben Chips.webp')];
  web=new THREE.WebGLRenderer({antialias:true});web.setSize(1280,720);web.toneMapping=THREE.ACESFilmicToneMapping;web.toneMappingExposure=.85;
  scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(36,16/9,.05,3500);
  sol=new THREE.DirectionalLight(0xffedcf,3);sol.position.set(-42,30,-26);
  relleno=new THREE.DirectionalLight(0xfff4e7,0);relleno.position.set(5,4,2);
  scene.add(sol,relleno,new THREE.HemisphereLight(0xd7eaff,0x8d926c,1.1));crearEstadio(scene,web,sol.position,CANCHA11);
  scene.background=new THREE.Color('#91abbf');
  function jugador(arquero){
   const color=arquero?'#f4a92e':'#f8f8ef';
   const o=crearCuerpo({semilla:arquero?4:7,numero:arquero?1:7,local:!arquero,nombre:arquero?'SUR':'MARK',camiseta:color,detalle:arquero?'#152437':'#bc1435',short:arquero?'#162437':'#f9faf6',medias:color,botas:'#152237',guantes:arquero?'#fafafa':null});
   elegirDetalle(o,6);scene.add(o.raiz);o.raiz.rotation.y=arquero?-Math.PI/2:Math.PI/2;return o;
  }
  j=jugador(false);g=jugador(true);b=crearBalon3d();scene.add(b);
  for(const o of [j.raiz,g.raiz,b]){
   const sh=new THREE.Mesh(new THREE.CircleGeometry(o===b?.13:.41,32),new THREE.MeshBasicMaterial({color:0x091822,transparent:true,opacity:.35,depthWrite:false}));
   sh.rotation.x=-Math.PI/2;sh.scale.y=.56;scene.add(sh);o.userData.sombra=sh;
  }
  const pan=document.createElement('canvas');pan.width=1400;pan.height=360;
  const p=pan.getContext('2d'),tex=new THREE.CanvasTexture(pan);tex.colorSpace=THREE.SRGBColorSpace;
  tifo=new THREE.Mesh(new THREE.PlaneGeometry(14,3.6,42,6),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  tifo.rotation.y=-Math.PI/2;tifo.position.set(59,4.65,0);scene.add(tifo);
  imgs[0].decode().then(()=>{
   p.fillStyle='#101d2b';p.fillRect(0,0,1400,360);p.fillStyle='#ca173c';
   for(let x=0;x<200;x+=70)p.fillRect(x,0,40,360);
   p.drawImage(imgs[0],224,0,390,360);p.fillStyle='#cefa6a';p.font='bold 35px Arial';p.fillText('PATROCINADOR',660,71);
   p.fillStyle='#fff';p.font='900 106px Arial';p.fillText('ANTHONY',654,185);p.fillText('BALDOCEDA',654,298);tex.needsUpdate=true;
  });
 }
 function texto(str,x,y,size,color='#fff',align='left'){
  ctx.fillStyle=color;ctx.textAlign=align;ctx.font='800 '+size+'px Arial';ctx.fillText(str,x,y)
 }
 function caja(x,y,w,h,color='#081727ee'){
  ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,12);ctx.fill()
 }
 function logo(id,x,y,w,h){
  const im=imgs[id];if(!im.naturalWidth)return;
  caja(x,y,w,h,'white');const s=Math.min((w-12)/im.width,(h-8)/im.height);
  ctx.drawImage(im,x+(w-im.width*s)/2,y+(h-im.height*s)/2,im.width*s,im.height*s);
 }
 // Los planos son los mismos en el juego y al exportar cada cuadro del gol.
 // La cámara se sitúa respecto a la raíz y apunta a la altura real de la cabeza.
 function enfocar(angulo,distancia,altura,objetivo,desfase=0){
  const {x,z}=j.raiz.position, seno=Math.sin(angulo),coseno=Math.cos(angulo);
  cam.position.set(x+distancia*seno,altura,z+distancia*coseno);
  cam.lookAt(x+desfase*coseno,objetivo,z-desfase*seno);
  relleno.intensity=2.25;
 }
 function encuadrar(t,hist,u){
  relleno.intensity=0;
  if(hist&&t<1.54){
   enfocar(1-.36*t,.985-.054*t,.21,.113);
  }else if((hist&&t<3.45)||(!hist&&t>2.20&&t<3.70)){
   const k=t-(hist?1.54:2.20);
   const y=j.cabeza.getWorldPosition(foco).y;
   enfocar(.77+.17*k,1.57-.09*k,y+.061,y-.102,.055);
  }else if(u<=.82){
   // Mantener pie, balón, arquero y travesaño a la vista durante todo el tiro.
   // El remate de 1994 tarda 1,4 s más. Sincronizar el avance con el golpe
   // evita que el jugador salga por la izquierda mientras espera la carrera.
   const avance=clamp((u+3.3)/3),fin=clamp((u-.75)/2);
   cam.position.set(28+5*avance+11.3*fin,2.27-.34*avance-.18*fin,.45+1.3*avance+2.75*fin);
   cam.lookAt(48-6*fin,1.44-.29*fin,0);
  }else{
   const corte=hist?3.05:2.57;
   if(u<corte){
    const k=clamp((u-.82)/1.74);
    enfocar(.91-.47*k,5.50-.40*k,1.19,1.01);
   }else{
    const k=clamp((u-corte)/(hist?3.15:2.37));
    const y=j.cabeza.getWorldPosition(foco).y;
    enfocar(.20+.34*k,1.93-.34*k,y+(hist?-.19:.01),y-.113,.024);
   }
  }
 }
 function pintar(t,hist,z,y,dir,gol,dt,previa=stats){
  const impacto=hist?6.7:5.3, u=t-impacto, vuelo=.49, v=Math.max(0,u), lluvia=hist?0:clamp((t-1.45)/2);
  const carrera=clamp((u+1.45)/1.45),salto=clamp((u+.03)/.48)*(1-clamp((u-1)/.5));
  j.raiz.position.set(37.3+3.84*carrera+.52*clamp(u*2),0,-1.6+1.47*carrera);
  j.raiz.rotation.y=Math.PI/2-.36*(1-carrera)-clamp(u-1)*.93;
  g.raiz.position.set(52.22,0,dir*1.95*salto);
  animar(j,{dt,vel:carrera>0&&carrera<1?3.1:0,accion:u>=-.24&&u<.31?{tipo:'patada',t:u+.24,contacto:.24,fuerza:.9}:null,celebra:gol&&u>.65?u-.65:-1,lamento:!gol&&u>.6?u-.6:-1,dorsal:7,figura:true});
  animar(g,{dt,vel:0,arquero:true,sostiene:dir===0&&u>.38&&u<.95,accion:dir&&u>=.01&&u<1.5?{tipo:'estirada',t:u-.01,lado:-dir}:null});
  if(hist&&u>1)j.cabeza.rotation.x=.52;
  const parada=!gol&&y<2.33, f=Math.min(v/vuelo,parada?.94:gol?1.13:2.6);
  const rebote=Math.max(0,v-vuelo);
  b.position.set(41.5+11*f-(parada?Math.min(4,rebote*4):gol?Math.min(1,rebote):0),
    Math.max(.11,.11+(y-.11)*f+4.905*vuelo*vuelo*f*(1-f)-(gol||parada?4.9*rebote*rebote:0)),z*f);
  b.rotation.z=-v*22;
  for(const o of [j.raiz,g.raiz,b])o.userData.sombra.position.set(o.position.x,.017,o.position.z);
  encuadrar(t,hist,u);
  const pos=tifo.geometry.attributes.position;
  for(let a=0;a<pos.count;a++)pos.setZ(a,.09*Math.sin(pos.getX(a)*3+t*3+pos.getY(a)));
  pos.needsUpdate=true;
  scene.getObjectByName('cielo').visible=lluvia<.4;
  sol.intensity=3.2-2*lluvia;scene.fog.far=600-535*lluvia;scene.fog.near=28-19*lluvia;
  actualizarEstadio(scene,b.position,dt);web.render(scene,cam);ctx.drawImage(web.domElement,0,0);
  if(lluvia){
   ctx.fillStyle='rgba(12,36,67,'+lluvia*.18+')';ctx.fillRect(0,0,1280,720);
   ctx.strokeStyle='rgba(221,244,255,'+lluvia*.55+')';ctx.beginPath();
   for(let k=0;k<660;k++){
    const x=(k*383.37-t*176+2600)%1310,a=(k*173.95+t*(780+k%6*52))%740;
    ctx.moveTo(x,a);ctx.lineTo(x-3,a+14)
   }ctx.stroke();
  }
  if(hist){
   caja(28,24,368,62);texto('1994   /   EL PENAL',48,65,28);
  }else{
   caja(28,24,500,68);texto('PER  '+(previa.g+(gol&&u>=vuelo?1:0))+'  –  0  CHI',47,69,26);
   logo(3,336,30,184,56);
  }
  caja(1034,24,218,62);texto(hist?'RECREACIÓN':lluvia>.5?'LLUVIA':'SOLEADO',1143,64,23,'#cefa6a','center');
  if(hist){
   caja(632,612,620,88);texto('El penal de Baggio   ·   1994',656,652,30);texto('Interpretación de MARK    /    '+Math.min(13,t).toFixed(1)+' s',656,683,21,'#cefa6a');
  }else if(u<-.88){
   caja(26,528,562,164);texto('PRESENTAN ESTE PENAL',48,568,23,'#cefa6a');
   logo(1,46,584,320,94);logo(2,376,584,190,94);
   caja(904,491,348,201);logo(4,924,508,90,75);texto('BENCHIPS',1034,544,26);texto('PENALES DE MARK',1034,571,17,'#cefa6a');
   texto(previa.g+' goles     '+previa.f+' fallos',925,628,29);texto('Acierto   '+(previa.g+previa.f?Math.round(100*previa.g/(previa.g+previa.f))+' %':'Sin intentos'),925,666,23,'#c6d6e3');
  }else if(u>=vuelo){
   caja(300,565,680,123);texto(gol?'¡GOL BENCHIPS!':parada?'¡ATAJÓ!':'POR ARRIBA',326,618,38,'#cefa6a');
   texto('PERÚ   '+(previa.g+(gol?1:0))+'    –    0   CHILE',326,661,28);logo(3,704,588,254,78);
  }
 }
 function bloquear(on){activo=on;for(const el of controles)el.disabled=on}
 const ajustesVideo={mimeType:'video/webm',videoBitsPerSecond:4800000};
 async function prepararCaptura(id){
  // Inicializar el codificador con el afiche de la propia cancha, sin audio.
  // Algunos controladores tardan varios segundos en entregar el primer grupo
  // de cuadros. Los datos de preparación no se guardan ni se mezclan con el gol.
  let pista,prueba;
  try{
   if(c.captureStream&&window.MediaRecorder&&!(window.VideoEncoder&&window.AudioEncoder)){
    pista=c.captureStream(30);
    prueba=new MediaRecorder(pista,ajustesVideo);
    prueba.start(100);
   }
  }catch{}
  try{
   let previo=performance.now(),estable=0;
   const hasta=previo+5000;
   while(estable<850 && previo<hasta){
    const t=await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!d.open||id!==turno)return;
    estable=t-previo>120?0:estable+Math.max(0,t-previo);
    previo=t;
    pintar(0,false,0,0,1,false,0);
   }
  }finally{
   if(prueba?.state==='recording'){
    await new Promise(resolve=>{
     const limite=setTimeout(resolve,5000);
     prueba.onstop=()=>{clearTimeout(limite);resolve()};
     prueba.stop();
    });
   }
   pista?.getTracks().forEach(t=>t.stop());
  }
 }
 async function reproducir(hist){
  if(activo)return;
  bloquear(true);limpiarVideo();
  const id=++turno;
  const z=hist?.35:Number(lado.value), y=hist?3.95:Number(altura.value);
  const dir=hist?1:z===0?0:((stats.g+stats.f)%2?-1:1),gol=!hist&&y<2.33&&z*dir<1&&z!==0;
  const previa={...stats};
  const atajadas=NARRADOR.atajada||[];
  const salvada=(stats.f%2?RELATOS.reflejos:null)||atajadas[stats.f%atajadas.length];
  const reaccion=hist?null:gol?ruta.gol:y>2.33?NARRADOR.salida?.at(-1):salvada;
  status.textContent=hist?'Cinemática de 13 segundos · remate por encima del travesaño.':'Pragmatic y Holistec presentan el penal de MARK.';
  let intro,respuesta,stream;
  try{
   ac??=new AudioContext();await ac.resume();
   [intro,respuesta]=await Promise.all([cargarVoz(hist?RELATOS.parpadear:ruta.intro),cargarVoz(reaccion)]);
  }catch{}
  if(id!==turno||!d.open)return;
  const directo=gol?await videoPenal(c):null;
  if(id!==turno||!d.open){directo?.cancelar();return}
  encoder=directo;
  try{
   if(gol&&!directo&&c.captureStream&&window.MediaRecorder){
     salida??=ac.createMediaStreamDestination();
     stream=c.captureStream(30);stream.addTrack(salida.stream.getAudioTracks()[0]);
     const chunks=[],r=new MediaRecorder(stream,ajustesVideo);
     rec=r;
     r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
     r.onstop=()=>{
      stream.getVideoTracks().forEach(x=>x.stop());
      if(rec===r)rec=null;
      if(!d.open||id!==turno||!r.completo||!chunks.length)return;
      listo(new File(chunks,'Gol-Benchips.webm',{type:'video/webm'}));
     };r.start();
     // Una entrada continua conserva el tiempo entre la presentación y el gol
     // en navegadores que suspenden los bloques de audio sin fuentes conectadas.
     const silencio=ac.createConstantSource();
     silencio.offset.value=0;
     silencio.connect(salida);silencio.start();voces.add(silencio);
     silencio.onended=()=>{voces.delete(silencio);silencio.disconnect()};
    }
  }catch{rec=null;stream?.getVideoTracks().forEach(x=>x.stop())}
  if(gol&&!rec&&!directo)status.textContent='Puedes patear, pero este navegador no puede grabar el video.';
  let inicio,prev,gritado=false,finVoz=0;
  const duracion=hist?13:10.3;
  function tick(now){
   if(!d.open||id!==turno)return;
   if(inicio===undefined){
    inicio=now;
    if(intro){
     finVoz=narrar(intro,ac.currentTime+.09);
     directo?.voz(intro,.09,volumenRelato());
    }
   }
   const t=Math.min(duracion,(now-inicio)/1000);
   if(!hist&&t>=5.79&&!gritado){
    gritado=true;
    if(respuesta){
     const espera=Math.max(finVoz+.08-ac.currentTime,.015);
     finVoz=narrar(respuesta,ac.currentTime+espera);
     directo?.voz(respuesta,5.805,volumenRelato());
    }
   }
   pintar(t,hist,z,y,dir,gol,Math.min(.09,(now-(prev??now))/1000));prev=now;
   // Si un fotograma se demora, conservar el final del grito y la cola del codificador.
   if(t<duracion||(!hist&&finVoz&&ac.state==='running'&&ac.currentTime<finVoz+.2)){
    frame=requestAnimationFrame(tick);return;
   }
   if(!hist){
    stats[gol?'g':'f']++;
    status.textContent=gol?(rec?.state==='recording'?'¡Gol Benchips!':'¡Gol Benchips! Video no disponible.'):(y>2.33?'Salió alto.':'El arquero lo detuvo.')+' Prueba otro destino.';
   }else status.textContent='Fin de la recreación · 13 segundos. Puedes repetirla o lanzar tu penal.';
   if(rec?.state==='recording'){rec.completo=gol;rec.stop()}
   detenerVoces();
   if(directo){
    status.textContent='¡Gol Benchips! Preparando el video…';
    directo.terminar(duracion,(destino,instante,porcentaje)=>{
     const pantalla=ctx;
     ctx=destino;
     try{pintar(instante,false,z,y,dir,gol,1/24,previa)}finally{ctx=pantalla}
     if(porcentaje%5===0)status.textContent='¡Gol Benchips! Preparando el video · '+porcentaje+' %';
    }).then(video=>{
     if(id===turno&&d.open)listo(video);
    }).catch(()=>{
     if(id===turno)status.textContent='Gol registrado. No se pudo guardar el video en este navegador.';
    }).finally(()=>{if(id===turno){encoder=null;bloquear(false)}});
   }else bloquear(false);
  }
  frame=requestAnimationFrame(tick);
 }
 abrir.onclick=async()=>{
  if(d.open)return;
  const id=++turno;
  limpiarVideo();status.textContent=avisoInicial;
  d.showModal();bloquear(true);
  try{
   if(!web)init();
   await Promise.all(imgs.map(im=>im.decode()));
   if(!d.open||id!==turno)return;
   pintar(0,false,0,0,1,false,0);
   // Esperar a que el navegador termine de presentar los primeros fotogramas.
   // Evita que la preparación inicial de la GPU se grabe como una imagen fija.
   if(!estadioListo){
    status.textContent='Preparando la cancha y las cámaras…';
    await web.compileAsync(scene,cam);
    if(!d.open||id!==turno)return;
    await prepararCaptura(id);
    if(!d.open||id!==turno)return;
    estadioListo=true;
    status.textContent=avisoInicial;
   }
   bloquear(false);
  }catch(e){console.error(e);status.textContent='No se pudo abrir la escena. Revisa WebGL 2 y los recursos del juego.'}
 };
 q('#tirar65').onclick=()=>reproducir(false);q('#hist65').onclick=()=>reproducir(true);
 function cancelar(){
  turno++;cancelAnimationFrame(frame);
  if(rec?.state==='recording')rec.stop();
  rec=null;encoder?.cancelar();encoder=null;detenerVoces();limpiarVideo();bloquear(false);
 }
 q('#cerrar65').onclick=()=>{cancelar();d.close()};
 d.onclose=()=>{if(!d.open&&(activo||archivo))cancelar()};
 share.onclick=async()=>{
  if(!archivo||activo)return;
  const id=turno;
  const text='¡Gol Benchips! ⚽ Mi penal en LEYENDA 7. #Leyenda7';
  try{
   if(navigator.canShare?.({files:[archivo]}))await navigator.share({files:[archivo],text});
   else{await navigator.clipboard.writeText(text);if(id!==turno)return;link.click();status.textContent='Texto copiado. Adjunta el video descargado en Facebook.'}
  }catch(e){if(id===turno&&e.name!=='AbortError')status.textContent=text+' · Descarga el video y adjúntalo.'}
 };
 if(location.hash==='#final')abrir.click();
 return d;
}

