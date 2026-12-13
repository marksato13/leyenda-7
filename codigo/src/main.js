// main.js — Arma la escena y conecta las piezas del motor con el juego.

import { montarFinal } from './juego/final.js';
import { crearPizarra } from './juego/pizarra.js';
import { crearTalentos } from './juego/talentos.js';
import { crearInstinto } from './juego/instinto.js';
import { crearEstilo } from './mundo/estilo.js';
import { crearEntrenamiento } from './ui/entrenamiento.js';
import { crearPrevia } from './juego/previa.js';
import { crearBarrio } from './juego/barrio.js';
import { crearCarrera } from './juego/carrera.js';
import { crearRepeticion } from './juego/repeticion.js';
import { crearLibre } from './juego/tiro-libre.js';
import { crearClima } from './mundo/clima.js';
import * as THREE from 'three';
import { crearBucle } from './motor/bucle.js';
import { crearEventos } from './motor/eventos.js';
import { crearEntrada } from './motor/entrada.js';
import { conectarAjustes, restaurarMezcla } from './ui/ajustes.js';
import { conectarRaton } from './ui/raton.js';
import { conectarTactil } from './ui/tactil.js';
import { Director } from './motor/camaras.js';
import { crearRecorteSol } from './motor/sombras.js';
import { crearCine } from './motor/cine.js';
import { crearTactica } from './motor/tactica.js';
import { pausarAudio } from './audio/mezcla.js';
import { crearEstadio, actualizarEstadio, cambiarCampo, ocultarFondoTapado } from './mundo/estadio.js';
import { Partido } from './juego/partido.js';
import { VISTAS } from './juego/vistas.js';
import { crearHud } from './juego/hud.js';
import { crearPartidaUI } from './juego/partida-ui.js';
import { conectarNarrador } from './juego/narrador.js';

// Pintar el afiche antes de inicializar las geometrías de los jugadores.
restaurarMezcla();
const retoFinal=montarFinal();
requestAnimationFrame(()=>requestAnimationFrame(arrancar));
function arrancar(){
// Si el enlace abrió directamente el penal, construir los otros 22 jugadores
// después de cerrar el reto. Así no se compilan dos estadios durante la captura.
if(retoFinal.open){
  retoFinal.addEventListener('close',()=>requestAnimationFrame(arrancar),{once:true});
  return;
}
// --- Render ---
const canvas=document.createElement('canvas');
const contexto=location.hash==='#cpu'?null:canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});
const gpu=contexto ? new THREE.WebGLRenderer({canvas,context:contexto,antialias:true}):null;
document.body.classList.toggle('sinGPU7',!gpu);
const iniciaPlano=['#2d','#tactica'].includes(location.hash);
const tactica=crearTactica(document.createElement('canvas'),()=>partido);
let visor=gpu||tactica;
const renderer={
  get cpu(){return visor===tactica},get arcade(){return visor===tactica&&tactica.arcade},get vertical(){return tactica.vertical},
  get domElement(){return visor.domElement},get shadowMap(){return visor.shadowMap},
  get info(){return gpu?.info},get isWebGLRenderer(){return visor===gpu},
  getContext:()=>visor.getContext?.(),getPixelRatio:()=>visor.getPixelRatio(),
  setPixelRatio:r=>visor.setPixelRatio(r),setSize:(w,h)=>visor.setSize(w,h),
  setViewport:(x,y,w,h)=>visor.setViewport(x,y,w,h),
  setScissor:(x,y,w,h)=>visor.setScissor(x,y,w,h),
  setScissorTest:v=>visor.setScissorTest(v),
  render:(scene,camera)=>visor.render(scene,camera),
  reunion:mitad=>tactica.reunion(mitad)
};
if(gpu){
gpu.outputColorSpace = THREE.SRGBColorSpace;
gpu.toneMapping = THREE.ACESFilmicToneMapping;
gpu.toneMappingExposure = 0.78;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
  document.getElementById('juego').appendChild(canvas);
}
document.getElementById('juego').appendChild(tactica.domElement);
tactica.domElement.hidden=!!gpu;

const escena = new THREE.Scene();
escena.add(new THREE.HemisphereLight('#cfe3ff', '#3a4f2a', 0.35));
// Sol de tarde, bajo y cálido, desde atrás a la izquierda de la cámara TV: sombras largas y contraluz
const sol = new THREE.DirectionalLight('#ffe2bd', 3.1);
sol.position.set(-42, 30, -26);
sol.castShadow = true;
sol.shadow.camera.left = -58; sol.shadow.camera.right = 58;
sol.shadow.camera.top = 46; sol.shadow.camera.bottom = -46;
sol.shadow.camera.near = 5; sol.shadow.camera.far = 160;
sol.shadow.bias = -0.0002; sol.shadow.normalBias = 0.025; sol.shadow.radius = 3;
escena.add(sol);
// La entrada #2d no genera luces ambientales ni texturas del estadio 3D.
let estadioListo=false;
function instalarEstadio(campo){
  if(!gpu||estadioListo)return;
  crearEstadio(escena,gpu,sol.position,campo);
  estadioListo=true;
}


// --- Juego ---
const eventos = crearEventos();
const partido = new Partido(escena, eventos);
const opcionesPartido=new URLSearchParams(location.search);
const solicitada=opcionesPartido.get('formacion');
if(solicitada==='433'||solicitada==='442'){
  partido.alinear(solicitada);
  partido.reiniciar();
}
if(contexto&&!iniciaPlano){
  instalarEstadio(partido.campo);
  ajustarLuz(partido.campo);
}else escena.fog=new THREE.Fog('#b9cad8',180,700);
const director = new Director(renderer, escena, VISTAS);
director.automatico = !!contexto;
if(!contexto)director.elegir('tactica');
let cine;
const entrada = crearEntrada();
const hud = crearHud(document.getElementById('hud'), { partido, director, eventos });
conectarNarrador(eventos);

// El director automático: corta a la cámara del arco en un tiro y al dron tras un gol.
let dron;
eventos.on('tiro', ()=>{if(!libre.activo)director.tomar('arco',2.6)});
eventos.on('gol', ()=>{
 if(libre.activo)return;
 director.tomar('balon',1.4);
 dron=director.reloj+1.2;
});
eventos.on('atajada', ()=>{if(!libre.activo)director.tomar('arco',1.4)});

// --- Calidad: 1 = rápida (PC modesta), 2 = media, 3 = alta ---
let calidad = opcionesPartido.get('calidad')==='alta' ? 3 : 2;
const libre = crearLibre({partido,escena,renderer,director,eventos,entrada});
const tactil=conectarTactil(entrada,partido,{
  vista(){if(renderer.cpu)cambiarPlano();else{director.siguiente();hud.avisar(director.vistas[director.activa].nombre,'',.7)}},
  pausa: alternarPausa, menu: mostrarMenu,
  libre(){if(!replay.activo&&!['gol','final'].includes(partido.estado))libre.iniciar(true)}
});
const raton=conectarRaton({partido,director,renderer,disponible:()=>portada.hidden&&!previa.activa&&!bucle.pausa&&!replay.activo&&!libre.activo&&
    !document.body.classList.contains('conTacto')&&!['gol','final'].includes(partido.estado)&&!partido.autopiloto});
let entrenamiento;
function cancelarOrdenes(){
  entrenamiento?.limpiar();
  raton.cancelar();
  tactil.cancelar();
  entrada.limpiar();
  partido.carga=partido.primerToque=partido.paseEnCola=partido.destinoEnCola=null;
  partido.mando.dir.set(0,0,0);
  partido.mando.presion=partido.segundo.presion=false;
  partido.mando.proteger=partido.segundo.proteger=false;
  partido.limpiarPulsos();
  if(partido.segundo){partido.segundo.dir.set(0,0,0);partido.segundo.tiroMantiene=partido.segundo.sprint=false;partido.carga2=null;partido.control2.primerToque=partido.control2.paseEnCola=null}
  Object.assign(partido.mando,{tiroMantiene:false,tiroSuelta:false,pase:false,cambiar:false,sprint:false});
}
conectarAjustes(partido,entrada,cancelarOrdenes);
addEventListener('blur',cancelarOrdenes);
function alternarPausa(){
  bucle.pausa=!bucle.pausa;
  pausarAudio(bucle.pausa);
  tactil.pausado(bucle.pausa);
  if(!bucle.pausa)hud.avisar('Sigue','',.8);
  cancelarOrdenes();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&portada.hidden&&!libre.activo&&!replay.activo&&!bucle.pausa&&partido.estado!=='final')alternarPausa();
});
const replay=crearRepeticion({partido,renderer,escena,eventos,cine:()=>director.cine,dibujarRepeticion});
const ambiente = crearClima({partido,escena,renderer,sol,eventos});
const $=id=>document.getElementById(id);
const portada=$('portada'), clima=document.querySelector('#ambiente select');
const panelPartido=crearPartidaUI({partido,director,eventos,libre,menu:mostrarMenu,revancha:otra});
if(location.hash==='#rapido'||iniciaPlano||location.hash==='#3d')$('duracion').value='60';
// Un enlace compartido puede abrir el menú con la duración elegida.
const minutos=opcionesPartido.get('minutos');
if (['1','3','6','10','20','90'].includes(minutos)) $('duracion').value=String(+minutos*60);
const barrio=crearBarrio();
const carrera=crearCarrera(op=>jugar('partido',op),eventos,()=>!!partido.cerrarTemporada&&(!libre.activo||libre.oficial));
const previa=crearPrevia({partido,escena,renderer,eventos,carrera,barrio,iniciar:()=>jugar('partido')});
function ajustarMandos(){
  cancelarOrdenes();
  tactil.modo($('mando7').value);
  partido.zoomAuto=$('zoom7').value==='auto';
  document.body.classList.toggle('relojReal7',$('reloj7').value==='real');
}
for(const id of ['mando7','zoom7','reloj7'])$(id).onchange=ajustarMandos;
ajustarMandos();
function otra(){
  if(previa.club){mostrarMenu();carrera.abrir(previa.club.modo)}else jugar('partido');
}
eventos.on('fueraJuego',()=>hud.avisar('Fuera de juego','',1.9));
eventos.on('tarjeta',({j,color})=>hud.avisar((color==='roja'?'🟥 Expulsión':'🟨 Amarilla')+' · '+j.numero,'',2.5));
eventos.on('remontada',({segundos})=>hud.avisar(`${partido.carta==='remate'?'Cañonazo · +10 % de remate':'Remontada · +10 % de carrera'} · ${Math.ceil(segundos)} s`,'',2.3));
eventos.on('infraccion',()=>hud.avisar('Falta','',1.4));
let falta=null;
function jugar(modo,op=null){
  cancelarOrdenes();
  tactil.pausado(false);
  portada.hidden=true;
  document.body.classList.remove('menu');
  bucle.pausa=false;
  clima.value=$('previo').value;
  pausarAudio(false);
  if(modo==='practica'){
    clima.dispatchEvent(new Event('change'));
    libre.iniciar();
  }else if(modo==='partido'){
    director.forzada=null;dron=null;partido.autopiloto=false;
    falta=null;
    partido.duracion=Number($('duracion').value);
    previa.configurar(op);
    if(!renderer.cpu)sincronizarCampo();
    panelPartido.reiniciar();
    partido.reiniciar();previa.reunir();
  }else {clima.dispatchEvent(new Event('change'));hud.avisar('Sigue','',.6)}
  document.activeElement.blur();
}
function mostrarMenu(){
  previa.salir();
  cancelarOrdenes();
  document.dispatchEvent(new Event('cortarRelato'));
  if(replay.activo)replay.salir();
  document.dispatchEvent(new Event('detenerGrabacion'));
  bucle.pausa=true;
  pausarAudio(true);
  window.speechSynthesis?.cancel();
  $('previo').value=clima.value;
  tactil.pausado(false);
  document.body.classList.remove('pitazo');
  portada.hidden=false;
  document.body.classList.add('menu');
  entrada.finCuadro();
}
$('partida').onclick=()=>{$('continuar').hidden=false;jugar('partido')};
$('practica').onclick=()=>jugar('practica');
$('continuar').onclick=()=>jugar('seguir');
$('inicio').onclick=mostrarMenu;
$('instrucciones').onclick=()=>$('manual').showModal();
$('nivel').onchange=e=>{calidad=+e.target.value;aplicarCalidad()};
let camara3='tv',automatico3=true;
function sincronizarCampo(){
  const campo=partido.campo;
  if(!gpu)return;
  if(!estadioListo)instalarEstadio(campo);
  else cambiarCampo(escena,campo);
  ajustarLuz(campo);
  escena.userData.sede?.(partido.sede||0);
  ambiente.actualizarEscena();
  director.ultimaSombra=null;
  for(const cam of Object.values(director.camaras))cam.userData.primera=true;
}
function ajustarLuz(campo){
  // Alejar el sol en su propio eje evita cortar las sombras cerca del córner
  // sin perder densidad de texeles ni modificar la dirección de la luz.
  const once=campo.largo>64;
  sol.position.set(-42,30,-26).multiplyScalar(once?1.9:1);
  sol.shadow.camera.far=once?220:160;
  sol.shadow.camera.updateProjectionMatrix();
}
function dimension(plano){
  plano=plano||!gpu;
  raton.cancelar();
  if(plano&&!renderer.cpu){camara3=director.principal;automatico3=director.automatico}
  if(plano!==renderer.cpu&&!replay.activo)replay.salir();
  if(!plano&&(!estadioListo||escena.userData.campo!==partido.campo))sincronizarCampo();
  visor=plano?tactica:gpu;
  if(gpu)canvas.hidden=plano;
  tactica.domElement.hidden=!plano;
  document.body.classList.toggle('plano7',plano);
  document.body.classList.toggle('arcade7',renderer.arcade);
  $('vista2').setAttribute('aria-pressed',String(renderer.arcade));
  $('vistaMapa').setAttribute('aria-pressed',String(plano&&!renderer.arcade));
  $('vista3').setAttribute('aria-pressed',String(!plano));
  $('nivel').disabled=plano;
  $('cargando').textContent=plano?(renderer.arcade?'2D Arcade · V para ver toda la cancha':'2D Táctica · V para seguir el balón'):'3D · Copa del Pacífico';
  director.automatico=!plano&&automatico3;director.forzada=null;dron=null;
  director.mosaico=false;director.elegir(plano?'tactica':camara3);
  director.camaraActiva.userData.primera=true;
  director.ultimaSombra=null;
  aplicarCalidad();
}
function elegirPlano(cerca){tactica.cambiar(cerca);dimension(true)}
function cambiarPlano(){
  if(libre.activo||replay.activo||previa.activa||!portada.hidden)return;
  elegirPlano(!tactica.arcade);
  hud.avisar(renderer.arcade?'2D Arcade':'2D Táctica','',.8);
}
$('vistaMapa').disabled=$('vista2').disabled=false;$('vista3').disabled=!gpu;
$('vista2').onclick=()=>elegirPlano(true);
$('vistaMapa').onclick=()=>elegirPlano(false);
$('vista3').onclick=()=>{if(gpu&&renderer.cpu)dimension(false)};

$('partida').disabled=$('practica').disabled=false;
eventos.on('falta',posicion=>{falta=posicion});
eventos.on('cerrarLibre',({enPartido})=>{
  cancelarOrdenes();
  bucle.pausa=false;
  if(!enPartido)mostrarMenu();
  else pausarAudio(false);
});
eventos.on('pausaLibre',()=>{
  bucle.pausa=!bucle.pausa;
  pausarAudio(bucle.pausa);
  document.querySelector('#libre .resumen').textContent=bucle.pausa?'Pausa · P para seguir':'';
});
addEventListener('keydown',e=>{
 if(!portada.hidden||libre.activo||e.repeat||document.querySelector('dialog[open]'))return;
 if(previa.activa&&e.code!=='Escape'){
   if(['Space','Enter','KeyK','KeyJ','KeyF','ArrowRight','ArrowLeft','KeyD','KeyA'].includes(e.code)){previa.salir();cancelarOrdenes()}
   return;
 }
 if(e.code==='KeyB' && gpu && !replay.activo && !bucle.pausa && partido.estado!=='final'){
   const plano=!renderer.cpu;
   cancelarOrdenes();dimension(plano);
   hud.avisar(plano?(renderer.arcade?'2D Arcade':'2D Táctica'):'Estadio · 3D','',1);
 }
 if(e.code==='Escape')mostrarMenu();
 if(e.code==='KeyF' && !(partido.estado==='reanudar'&&partido.reanuda.tipo==='penal') && !replay.activo && !bucle.pausa && !['gol','final'].includes(partido.estado)){
   cancelarOrdenes();
   libre.iniciar(true);
 }
});

function aplicarCalidad() {
  if(director.cine&&(renderer.cpu||calidad!==3))director.cine.liberar();
  if(renderer.cpu){
    // El lienzo plano no lee el mapa de sombras 3D. Se recrea en el siguiente saque o cuadro 3D.
    sol.shadow.map?.dispose();sol.shadow.map=null;
    director.cine=null;ajustar();return
  }
  const pr = [0.62, 1, Math.min(2, devicePixelRatio)][calidad - 1];
  if(renderer.getPixelRatio()!==pr)renderer.setPixelRatio(pr);
  sol.castShadow = calidad > 1;
  const tam = calidad === 3 ? 4096 : (matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
  if (sol.shadow.mapSize.x !== tam) { sol.shadow.mapSize.set(tam, tam); sol.shadow.map?.dispose(); sol.shadow.map = null; }
  if(contexto && calidad===3)cine??=crearCine(gpu, escena, director.camaraActiva, partido);
  director.cine = calidad===3 ? cine : null;
  cine?.calidad(calidad);
  director.ultimaSombra=null;
  $('nivel').value=calidad;
  ajustar();
}
function ajustar() { renderer.setSize(innerWidth, innerHeight); director.cine?.ajustar(innerWidth, innerHeight, renderer.getPixelRatio()); }
addEventListener('resize', ajustar);
dimension(iniciaPlano);

// Clic en un recuadro del mosaico = pasarlo a pantalla completa
document.getElementById('hud').addEventListener('click', (e) => {
  const m = e.target.closest('.marco');
  if (m) director.elegir(m.dataset.clave);
});

// --- Bucle ---
const claves = director.claves;
function leerControles() {
  if(bucle.pausa && document.querySelector('dialog[open]'))return;
  entrada.leerMando();
  if(partido.estado==='final'){
    const repetir=entrada.pulso('reiniciar')||entrada.pulso('pase');
    entrada.finCuadro();
    if(repetir)otra();
    return;
  }
  if(entrada.pulso('pausa'))alternarPausa();
  if(bucle.pausa&&!entrada.pulso('reiniciar')){entrada.finCuadro();return}
  if(instinto.activo){
    for(let i=0;i<3;i++)if(entrada.pulsado('Digit'+(i+1))){
      instinto.pase(i);
      entrada.finCuadro();return;
    }
  }
  const { x, y } = entrada.eje(partido.dosLocal);
  const { adelante, derecha } = director.ejesPantalla();
  const m = partido.mando;
  m.dir.set(adelante.x * y + derecha.x * x, 0, adelante.z * y + derecha.z * x);
  m.proteger=entrada.mantiene('proteger')||tactil.proteger;
  m.presion=entrada.codigo('KeyE')||entrada.codigo('Pad11')||tactil.presion;
  m.sprint = partido.dosLocal?entrada.codigo('ShiftLeft'):entrada.mantiene('sprint');
  for(const tipo of ['finta','filtrado','centro'])if(entrada.pulso(tipo))m[tipo]=true;
  if(partido.dosLocal){
    const m2=partido.segundo, x2=Number(entrada.codigo('ArrowRight'))-Number(entrada.codigo('ArrowLeft')),
     y2=Number(entrada.codigo('ArrowUp'))-Number(entrada.codigo('ArrowDown'));
    m2.dir.set(adelante.x*y2+derecha.x*x2,0,adelante.z*y2+derecha.z*x2).normalize();
    m2.presion=entrada.codigo('Slash');
    m2.proteger=entrada.codigo('Numpad0');
    m2.sprint=entrada.codigo('ShiftRight');m2.tiroMantiene=entrada.codigo('Period');
    if(entrada.levanto('Period'))m2.tiroSuelta=true;
    if(entrada.pulsado('Comma'))m2.cambiar=true;
    if(entrada.pulsado('Enter'))m2.pase=true;
    if(entrada.pulsado('KeyN'))m2.finta=true;
    if(entrada.pulsado('KeyM'))m2.filtrado=true;
    if(entrada.pulsado('KeyY'))m2.centro=true;
  }
  if (entrada.pulso('pase')) m.pase = true;
  m.tiroMantiene = entrada.mantiene('tiro');
  if (entrada.solto('tiro')) m.tiroSuelta = true;
  if (entrada.pulso('cambiar')) m.cambiar = true;
  raton.leer(m);
  entrenamiento.leer();
  if(bucle.pausa&&!entrada.pulso('reiniciar')){entrada.finCuadro();return}

  if(entrada.pulsado('KeyZ')){
    partido.zoomAuto=!partido.zoomAuto;
    $('zoom7').value=partido.zoomAuto?'auto':'fijo';
    hud.avisar(partido.zoomAuto?'Zoom automático':'Zoom estable','',1);
  }
  if(renderer.cpu && entrada.pulso('camaraSiguiente'))cambiarPlano();
  if(!renderer.cpu){
  for (let i = 0; i < claves.length; i++) if (entrada.pulso('cam' + (i + 1))) director.elegir(claves[i]);
  if (entrada.pulso('camaraSiguiente')) director.siguiente();
  if (entrada.pulso('mosaico')) director.mosaico = !director.mosaico;
  if (entrada.pulso('director')) { director.automatico = !director.automatico; director.forzada = null; }
  if (entrada.pulso('calidad')) { calidad = (calidad % 3) + 1; aplicarCalidad(); hud.avisar(`Calidad ${['rápida', 'media', 'cine'][calidad - 1]}`); }
  }

  if (entrada.pulso('reiniciar')) { cancelarOrdenes();bucle.pausa=false; pausarAudio(false); tactil.pausado(false); dron=null; director.forzada=null; partido.reiniciar(); }
  if (entrada.pulso('ayuda')) {hud.alternarAyuda();panelPartido.ayuda()}
  entrada.finCuadro();
}

// La prueba incluye el extremo de la sombra para evitar cortes al borde de la pantalla.
// El volumen contiene al jugador y su proyección desde el sol a ras de campo.
const volumen=new THREE.Sphere(new THREE.Vector3(),1);
const alcance=new THREE.Frustum(), proyeccion=new THREE.Matrix4();
const omitidas=[],recorteSol=crearRecorteSol();
function prepararPlano(cam,dt){
  cam.updateMatrixWorld();
  alcance.setFromProjectionMatrix(proyeccion.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  actualizarEstadio(escena,partido.balon3d.position,dt,alcance);
  const dx=-sol.position.x*1.5/sol.position.y,dz=-sol.position.z*1.5/sol.position.y;
  volumen.radius=2.25+Math.hypot(dx,dz);
  for(const j of partido.todos){
    const {raiz,mallas}=j.cuerpo;
    if(!raiz.visible)continue;
    volumen.center.set(raiz.position.x+dx,1,raiz.position.z+dz);
    if(!alcance.intersectsSphere(volumen)){
      for(const m of mallas)if(m.visible&&m.castShadow){m.castShadow=false;omitidas.push(m)}
    }
  }
  return ocultarFondoTapado(escena,cam);
}
function restaurarPlano(fondo){
  if(fondo){fondo.cielo.visible=fondo.vistaCielo;fondo.pista.visible=fondo.vistaPista}
  for(const m of omitidas)m.castShadow=true;
  omitidas.length=0;
}
function dibujarRepeticion(cam,dt){
  // Cada toma de la repetición tiene su propio encuadre. La siguiente
  // toma en vivo debe reconstruir el mapa completo, también en Media.
  recorteSol.invalidar();
  director.ultimaSombra=null;
  const fondo=prepararPlano(cam,dt);
  try {
    if(director.cine)director.cine.dibujar(cam,dt);
    else renderer.render(escena,cam);
  } finally {restaurarPlano(fondo)}
}
function dibujarPartido(dt){
  if(director.mosaico||!sol.castShadow){
    recorteSol.invalidar();
    actualizarEstadio(escena,partido.balon3d.position,dt);
    director.dibujar(dt);return;
  }
  const fondo=prepararPlano(director.camaraActiva,dt);
  // Los mapas grandes de Alta salen más baratos con el borrado completo del controlador.
  if(director.ultimaSombra==null||director.cine)recorteSol.invalidar();
  if(!director.cine)recorteSol.preparar(sol.shadow,partido);
  const anterior=director.ultimaSombra;
  try {director.dibujar(dt)} finally {
    if(!director.cine)recorteSol.restaurar(anterior!==director.ultimaSombra);
    restaurarPlano(fondo);
  }
}
let coste=0,cuadros=0;
const bucle = crearBucle({
  entrada(){
    if(portada.hidden&&!previa.activa&&!libre.activo&&!replay.activo)leerControles();
  },
  paso: (dt,segundos) => {
    if(replay.activo||previa.activa)return;
    if(falta){libre.iniciar(true,falta);falta=null}
    if(libre.activo)libre.paso(dt);
    else if(partido.estado!=='final'){
      // El saque se resuelve en el motor para que una pulsación breve
      // complete el contacto del pie tanto en siete como en once.
      partido.paso(dt,segundos);
      if(!falta&&previa.mitad()){
        cancelarOrdenes();replay.salir();
        director.forzada=null;dron=null;
        for(const c of Object.values(director.camaras))c.userData.primera=true;
      }
    }
  },
  cuadro: (dt) => {
    if(previa.activa||libre.activo||replay.activo)recorteSol.invalidar();
    if(!portada.hidden){entrada.finCuadro();return}
    estilo.actualizar(bucle.pausa?0:dt);
    if(previa.activa){
      entrada.leerMando();
      if(entrada.pulso('pase')){previa.salir();cancelarOrdenes()}else{previa.cuadro(dt);ambiente(dt)}
      entrada.finCuadro();return;
    }
    if(libre.activo){libre.cuadro(bucle.pausa?0:dt); ambiente(dt);return}
    if(replay.activo){
      entrada.leerMando();
      if(entrada.pulso('pase'))replay.salir();
      else {replay.ver(dt);ambiente(dt)}
      entrada.finCuadro();
      return;
    }
    if(bucle.pausa){hud.actualizar();return}
    if(!renderer.cpu && calidad===2 && document.body.classList.contains('conTacto')){
      if(dt<.2){coste+=dt;cuadros++}
      if(cuadros>=80){
        const media=coste/cuadros,pr=renderer.getPixelRatio();
        const bajo=bucle.limite===30?.041:.026, alto=bucle.limite===30?.034:.018;
        const siguiente=media>bajo?Math.max(.7,pr-.15):media<alto?Math.min(1,pr+.075):pr;
        if(Math.abs(siguiente-pr)>.01){renderer.setPixelRatio(siguiente);ajustar()}
        coste=cuadros=0;
      }
    }
    if(dron && director.reloj>=dron){director.tomar('dron',2.2);dron=null}
    const dj = bucle.pausa ? 0 : dt;
    partido.actualizarVisual(dj,renderer.cpu);
    if(!bucle.pausa)replay.tomar();
    if(renderer.cpu)renderer.render(escena,director.camaraActiva);
    else {
      director.actualizar(dj, { partido });
      partido.detalle(director.camaraActiva, calidad > 1);
      dibujarPartido(dt);
    }
    hud.actualizar();
    panelPartido.actualizar();
    tactil.actualizar();
    entrenamiento.actualizar();
    ambiente(dt);
  },
});
bucle.pausa=true;
const aviso=texto=>hud.avisar(texto,'',1.6);
const pizarra=crearPizarra(partido,{avisar:aviso,reanudar:()=>{if(bucle.pausa)alternarPausa()}});
const talentos=crearTalentos({partido,eventos,libre,aviso});
const instinto=crearInstinto({partido,director,renderer,bucle,hud,eventos});
const estilo=crearEstilo({partido,escena,sol,renderer,eventos,previa});
entrenamiento=crearEntrenamiento({partido,hud,entrada,previa,pausa:alternarPausa,bucle,pizarra,talentos,instinto,estilo});
eventos.on('pizarraLibre',entrenamiento.rutas);
navigator.getBattery?.().then(b=>{
 const actualizar=()=>{bucle.limite=b.charging?0:30; if(!b.charging) hud.avisar('Batería · 30 FPS')};
 actualizar();b.addEventListener('chargingchange',actualizar);
});
bucle.iniciar();

// Pedir la compilación de materiales de la cancha mientras se eligen los equipos.
// Con KHR_parallel_shader_compile el controlador trabaja sin detener la interfaz.
if(!renderer.cpu&&gpu?.compileAsync){
  gpu.compileAsync(escena,director.camaraActiva).catch(e=>console.warn('Preparación de materiales',e));
}

// Gancho para pruebas y para curiosear desde la consola
window.LAB = { pizarra,talentos,estilo,instinto,previa, libre, partido, director, bucle, entrada, tactil, eventos, renderer, escena, replay, get cine(){return cine} };
}
