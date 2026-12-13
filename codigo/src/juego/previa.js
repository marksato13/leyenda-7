import * as THREE from 'three';
import { EQUIPOS, PATROCINADORES } from '../config.js';
import { animar, elegirDetalle, crearCuerpo } from '../mundo/cuerpo.js';
import { actualizarEstadio } from '../mundo/estadio.js';
import { crearSalidaCampo } from './salida-campo.js';

const paises=[
 ['Chile','CHI','#16417e','#ffffff','#102858'],
 ['Argentina','ARG','#8edaff','#132843','#121d34'],
 ['Brasil','BRA','#ffde32','#064a27','#1440a0'],
 ['Uruguay','URU','#40bcfa','#152135','#111827'],
 ['Colombia','COL','#f4cf10','#173777','#172b60'],
 ['Ecuador','ECU','#f3ea4b','#1a2549','#112043'],
];
const sedes=['Nacional · Lima','Arequipa · Sur','Cusco · Altura'];
const puestos=['Arquero','Defensa','Defensa','Volante','Volante','Extremo','Delantero','Lateral','Lateral','Volante','Delantero'];
const nombres=['','Vega','Ríos','Salas','Cano','Cruz','MARK','Díaz','León','Vera','Vega Jr.'];
const numeros=[1,2,4,3,8,9,7,5,6,10,11];
const $=id=>document.getElementById(id);
function dialogo(id,etiqueta,html){
 const d=document.createElement('dialog');d.id=id;d.className='copa7';d.setAttribute('aria-label',etiqueta);
 d.innerHTML='<div class="cabCopa"><i>LEYENDA 7</i><span>'+etiqueta+'</span><button type="button" aria-label="Cerrar">×</button></div>'+html;
 document.body.append(d);d.querySelector('button').onclick=()=>d.close();return d;
}
function opciones(valores){
 return valores.map((t,i)=>'<option value="'+i+'">'+t+'</option>').join('');
}
export function crearPrevia({partido:p,renderer,escena,eventos,iniciar,carrera,barrio}){
 const local={...EQUIPOS[0]},cam=new THREE.PerspectiveCamera(40,1,.1,300);
 let dt=null,cuenta=0,total=0,intermedio=false,descanso=false,anterior=null,preparada=false;
 const reducir=matchMedia('(prefers-reduced-motion: reduce)');
 let salida=null,tiempoEntrada=0;
 const salon=dialogo('salon','Vestuario',`
 <div class="salonInterior">
 <div class="form7"><span class="rotulo7">Perú · Titulares</span>
 <div id="campo7"></div><div class="titular7"></div>
 <span class="nota7">7 por lado · 64 × 40 m. Elige quién saca.</span></div>
 <div class="tactica7"><h2>Plan de partido</h2>
 <label>Rival<select id="rival7">${opciones(paises.map(x=>x[0]))}</select></label>
 <label>Sede<select id="sede7">${opciones(sedes)}</select></label>
 <label>Control<select id="control7"><option value="equipo">Todo Perú · IA rival</option><option value="uno">Solo mi jugador</option><option value="dos">Dos en este teclado</option></select></label>
 <label>Formación<select id="forma7"><option value="231">2 – 3 – 1</option><option value="321">3 – 2 – 1</option><option value="222">2 – 2 – 2</option><option value="433">11 vs. 11 · 4 – 3 – 3</option><option value="442">11 vs. 11 · 4 – 4 – 2</option></select></label>
 <label>Estilo<select id="estilo7"><option value="0">Equilibrado</option><option value="-1">Defensivo</option><option value="1">Ofensivo</option></select></label>
 <label>Desde el 75′<select id="carta7" title="Si vas perdiendo contra la IA, dura hasta 8 segundos"><option value="sprint">Remontada · +10 % de carrera</option><option value="remate">Cañonazo · +10 % al rematar</option><option value="sin">Sin carta</option></select></label>
 <label>Arbitraje<select id="reglas7"><option value="pro">Tarjetas, penales y fuera de juego</option><option value="simple">Básico</option></select></label>
 <p class="nota7" id="notaControl"></p>
 <div class="pieCopa"><button id="aplicar7">Guardar</button><button id="entrar7">Jugar ahora ↗</button></div></div>
 </div>`);
 const extra=dialogo('extra7','Modos de juego',`
 <h2>Elige tu reto</h2><div class="lista7">
 ${[['leyenda','Leyenda','Crea tu jugador y asciende'],['manager','Mánager','Fichajes, cantera y estadio'],['3v3','Barrio 3 vs. 3','Fútbol rápido con paredes'],['5v5','Barrio 5 vs. 5','Juega en equipo'],['penales','Penales','Remata y ataja por turnos'],['regate','Regate','Corre contra el reloj']].map(([id,t,d])=>'<button data-modo="'+id+'">'+t+'<small>'+d+'</small></button>').join('')}
 </div><p class="nota7">Barrio, penales y regate usan una vista cenital en 2D. La carrera usa la vista elegida en portada.</p>`);
 extra.querySelectorAll('[data-modo]').forEach(b=>b.onclick=()=>{
   extra.close();const k=b.dataset.modo;
   if(['manager','leyenda'].includes(k))carrera.abrir(k);else barrio.abrir(k);
 });
 let ficha={rival:0,sede:0,control:'equipo',forma:p.formacion,estilo:0,carta:'sprint',reglas:'pro',titular:6},seleccion=6;
 // Preparar otro formato no altera el encuentro que se puede continuar.
 const elegida={7:'231',11:'433'};
 function formato(n){
   ficha.forma=elegida[n];
   if(ficha.titular>=n)ficha.titular=6;
   resumen();
 }
 $('siete7').onclick=()=>formato(7);
 $('once7').onclick=()=>formato(11);
 $('siete7').disabled=$('once7').disabled=false;
 const campos=['rival','sede','control','forma','estilo','carta','reglas'];
 const posiciones={
  '433':[[50,90],[38,70],[62,70],[23,45],[50,49],[79,16],[50,13],[13,67],[87,67],[77,45],[21,16]],
  '442':[[50,90],[38,70],[62,70],[13,39],[38,44],[87,39],[66,15],[13,67],[87,67],[62,44],[34,15]],
  '231':[[50,90],[28,71],[72,71],[17,43],[50,47],[83,43],[50,15]],'321':[[50,90],[18,68],[82,68],[50,71],[30,40],[70,40],[50,15]],'222':[[50,90],[28,69],[72,69],[28,45],[72,45],[70,18],[30,18]]};
 function pintar(){
   $('carta7').disabled=$('control7').value==='dos';
   const cancha=$('campo7');cancha.replaceChildren();
   const once=posiciones[$('forma7').value].length===11;
   cancha.classList.toggle('once7',once);
   if(!once && seleccion>6)seleccion=6;
   salon.querySelector('.nota7').textContent=once?'11 por lado · 105 × 68 m. Elige quién saca.':'7 por lado · 64 × 40 m. Elige quién saca.';
   posiciones[$('forma7').value].forEach(([x,y],i)=>{
     const b=document.createElement('button');b.type='button';b.disabled=!i;
     b.textContent=numeros[i];b.setAttribute('aria-pressed',i===seleccion);b.title=nombres[i]+' · '+puestos[i];
     b.setAttribute('aria-label',b.title+' '+numeros[i]);b.style.left=x+'%';b.style.top=y+'%';
     b.onclick=()=>{seleccion=i;pintar()};cancha.append(b);
   });
   salon.querySelector('.titular7').textContent=nombres[seleccion]+' · '+numeros[seleccion]+' · '+puestos[seleccion];
   $('notaControl').textContent=({equipo:'Q para cambiar. Con el balón, apunta a un compañero y pulsa Espacio.',uno:'Controlas solo al elegido. Pulsa Pase para pedir el balón a un compañero.',dos:'Perú usa WASD, Espacio, Shift, K y Q. Rival usa flechas, Intro, Shift derecho, punto para tirar y coma para cambiar. N finta, M filtra y Y centra.'}[$('control7').value]);
 }
 function resumen(){
   const min=+$('duracion').value/60;
   const medio=Math.floor(min/2)+':'+(min%2?'30':'00');
   $('tiempos7').textContent=(min===90?'Partido completo':min===1?'Exprés':'Partido')+' · Dos tiempos de '+medio+' · Juego efectivo';
   const n=posiciones[ficha.forma].length;
   elegida[n]=ficha.forma;
   $('siete7').setAttribute('aria-pressed',String(n===7));
   $('once7').setAttribute('aria-pressed',String(n===11));
   $('partida').querySelector('small').textContent='Perú vs. '+paises[ficha.rival][0]+' · '+min+' min · '+(n===11?'105 × 68 m':'64 × 40 m');
   $('once').textContent=nombres[ficha.titular]+' · '+numeros[ficha.titular]+' · '+puestos[ficha.titular];
 }
 $('duracion').onchange=resumen;resumen();
 $('vestuario').disabled=$('modos').disabled=false;
 $('vestuario').onclick=()=>{seleccion=ficha.titular;for(const k of campos)$(k+'7').value=ficha[k];pintar();salon.showModal()};
 $('modos').onclick=()=>extra.showModal();
 $('forma7').onchange=$('control7').onchange=pintar;
 $('aplicar7').onclick=()=>{
   for(const k of campos)ficha[k]=$(k+'7').value;
   ficha.titular=seleccion;resumen();salon.close();
 };
 $('entrar7').onclick=()=>{$('aplicar7').click();iniciar()};
 const presentacion=document.createElement('div');presentacion.id='pre7';presentacion.hidden=true;
 presentacion.innerHTML='<header><b>LEYENDA 7</b><span></span><button>Saltar ↗</button></header><div class="duelo7"><small></small><h2></h2><p></p></div><div class="marcas7"></div><b class="conteo7"></b>';
 document.body.append(presentacion);
 for(const marca of PATROCINADORES){
   if(!marca.imagen)continue;
   const img=document.createElement('img');img.alt=marca.nombre;img.src=marca.imagen;img.style.background=marca.fondo;
   presentacion.querySelector('.marcas7').append(img);
 }
 function camisetas(op){
   const [nombre,corto,camiseta,detalle,short]=paises[ficha.rival];
   Object.assign(EQUIPOS[0],local);
   if(op)Object.assign(EQUIPOS[0],{nombre:op.nombre,corto:op.corto,camiseta:op.camiseta,detalle:op.detalle,medias:op.camiseta});
   Object.assign(EQUIPOS[1],{nombre:op?.rival||nombre,corto:op?.rivalCorto||corto,camiseta,detalle,short,medias:camiseta});
   
   const a=new THREE.Color(EQUIPOS[0].camiseta),b=new THREE.Color(camiseta);
   if(Math.hypot(a.r-b.r,a.g-b.g,a.b-b.b)<.35)Object.assign(EQUIPOS[1],{camiseta:'#fcf7ed',detalle:'#142441',medias:'#ffffff'});
   for(const j of p.todos){
     if(j.arquero)continue;
     j.numero=numeros[j.i];
     const jugador=!j.equipo&&j.i===6;
     const juvenil=!j.equipo?op?.canteranos?.[j.i]:null;
     j.bonoCantera=juvenil?.bono||0;
     j.apodo=jugador?(op?.jugador||'MARK'):juvenil?.nombre||(!j.equipo&&!op?nombres[j.i]:'');
     if(jugador)j.numero=op?.numero||7;
     else if(!j.equipo&&op?.numero===j.numero)j.numero=7;
     j.cuerpo.equipar(EQUIPOS[j.equipo],j.numero,jugador||juvenil?j.apodo:'');
   }
   p.marca.material.color.set(EQUIPOS[0].camiseta);
   document.querySelectorAll('.marcador .eq').forEach((e,i)=>{
     e.querySelector('i').style.background=EQUIPOS[i].camiseta;
     [...e.childNodes].find(n=>n.nodeType===3).nodeValue=EQUIPOS[i].corto;
   });
 }
 function configurar(op){
   anterior=op||null;
   const sede=op?Math.max(0,Math.min(2,Number(op.estadio)||0)):+ficha.sede;
   p.dosTiempos=true;
   p.alinear(ficha.forma);
   Object.assign(p,{sede,carta:ficha.carta,titular:op?6:ficha.titular,mentalidad:+ficha.estilo,
     dosLocal:!op&&ficha.control==='dos',fijo:op?(op.modo==='leyenda'?6:0):(ficha.control==='uno'?ficha.titular:0),
     reglasPro:ficha.reglas==='pro',bono:op?.bono||0,bonoRival:op?.bonoRival||0});
   const cierre=document.querySelector('.botonesActa button');
   cierre.textContent=op?'Volver al club':'Revancha';
   p.titulo='';
   p.cerrarTemporada=op?datos=>{
     const resumen=carrera.final(op,[...p.marcador],datos);
     p.titulo=op.titulo||'';
     return resumen;
   }:null;
   camisetas(op);
   escena.userData.sede?.(sede);
   descanso=false;preparada=true;
 }
 function reunir(mitad=false){
   if(!preparada)return;
   if(!dt && !renderer.cpu){
     dt=crearCuerpo({semilla:22,camiseta:'#141c29',detalle:'#f8f1df',short:'#17223a',medias:'#111822',botas:'#111',numero:0});
     escena.add(dt.raiz);
   }
   const breve=p.duracion<=60;
   intermedio=mitad;
   tiempoEntrada=mitad||reducir.matches?0:breve?2:3;
   salida=tiempoEntrada?crearSalidaCampo(p,renderer,cam,tiempoEntrada):null;
   total=cuenta=tiempoEntrada+(mitad?3:breve?2:4);
   presentacion.hidden=false;document.body.classList.add('reunion7');
   presentacion.querySelector('header span').textContent=(anterior?.torneo||'Copa del Pacífico')+'  /  '+sedes[p.sede];
   presentacion.querySelector('.conteo7').textContent=String(total);
   presentacion.querySelector('h2').textContent=EQUIPOS[0].nombre+(mitad?'  '+p.marcador.join(' – ')+'  ':'  vs.  ')+EQUIPOS[1].nombre;
   presentacion.querySelector('p').textContent=mitad?(p.marcador[0]<p.marcador[1]?'Presionen juntos y busquen el empate.':'Toquen rápido y cuiden las bandas.'):p.fijo?'Pide el balón con Pase y ataca el espacio.':p.mentalidad<0?'Cierren el centro y salgan de contra.':p.mentalidad>0?'Presionen arriba y abran la cancha.':'Toquen de primera y busquen al '+p.equipos[0][p.titular].numero+'.';
   const viejo=presentacion.querySelector('.escudo7');if(viejo)viejo.remove();
   if(anterior?.escudo?.startsWith('data:image/png;base64,')){
     const img=new Image();img.className='escudo7';img.alt='Escudo del club';img.src=anterior.escudo;presentacion.querySelector('.duelo7').prepend(img);
   }
   p.balon3d.visible=p.marca.visible=false;
   if(p.marca2)p.marca2.visible=false;
   fasePrevia();
 }
 function fasePrevia(){
   presentacion.dataset.fase=salida?'entrada':intermedio?'descanso':'charla';
   presentacion.querySelector('small').textContent=intermedio?'Descanso · 45′ · Saca '+EQUIPOS[1].nombre:
     (salida?'Salida a la cancha':'Charla técnica')+(p.todos.length===22?' · 11 vs. 11':' · Fútbol 7');
   if(dt)dt.raiz.visible=!renderer.cpu&&!salida;
   for(const j of p.todos)j.cuerpo.raiz.visible=(!j.equipo||!!salida)&&!j.expulsado;
 }
 function salir(){
   if(!cuenta)return;
   cuenta=0;salida=null;if(dt)dt.raiz.visible=false;presentacion.hidden=true;document.body.classList.remove('reunion7');
   for(const j of p.todos)j.cuerpo.raiz.visible=!j.expulsado;
   p.balon3d.visible=true;p.actualizarVisual(0);
 }
 presentacion.querySelector('button').onclick=()=>{salir();document.activeElement.blur()};
 function charla(t,seg){
   if(renderer.cpu){renderer.reunion(intermedio);return}
   dt.raiz.position.set(0,0,-1.15);dt.raiz.rotation.y=.16*Math.sin(3*t);
   animar(dt,{dt:seg,vel:0});dt.hombroD.rotation.x=-1.12-.28*Math.sin(t*5);dt.codoD.rotation.x=-.8;
   dt.hombroI.rotation.x=-.55;dt.codoI.rotation.x=-1.2;
   const once=p.equipos[0].length===11;
   const posicion=once?[-2.2,-1.78,-1.36,-.94,.92,1.34,0,1.76,2.18,-.48,.46]:[-1.83,-1.28,-.71,.59,1.2,1.78,-.07];
   for(const j of p.equipos[0]){
     const c=j.cuerpo,a=posicion[j.i];
     c.raiz.position.set(Math.sin(a)*1.9,0,Math.cos(a)*1.9-.35);
     c.raiz.rotation.set(0,Math.atan2(-c.raiz.position.x,-1.15-c.raiz.position.z),0);
     animar(c,{dt:seg,vel:0,arquero:j.arquero});c.cabeza.rotation.x=.07+.08*Math.cos(j.i+t*3);
     elegirDetalle(c,5,true);
   }
   const aspecto=innerWidth/innerHeight;
   cam.aspect=aspecto;cam.fov=aspecto<1?43:34;cam.updateProjectionMatrix();
   const avance=reducir.matches?2:4*t/(total-tiempoEntrada);
   cam.position.set(-2.1+1.02*avance,2.55+.12*avance,aspecto<1?9.5:6.35-.17*avance);cam.lookAt(0,.85,0);
 }
 function cuadro(seg){
   const t=total-cuenta;
   if(salida&&t>=tiempoEntrada){salida=null;fasePrevia()}
   const texto=String(Math.ceil(cuenta));const contador=presentacion.querySelector('.conteo7');
   if(contador.textContent!==texto)contador.textContent=texto;
   if(salida)salida(t,seg);
   else charla(t-tiempoEntrada,seg);
   if(!renderer.cpu){
     renderer.setViewport(0,0,innerWidth,innerHeight);renderer.setScissorTest(false);renderer.shadowMap.needsUpdate=true;
     actualizarEstadio(escena,p.balon3d.position,seg);renderer.render(escena,cam);
   }
   if(seg>=cuenta)salir();
   else cuenta-=seg;
 }
 eventos.on('inicio',({trasGol})=>{if(!trasGol)descanso=false});
 return {configurar,reunir,cuadro,salir,get activa(){return cuenta>0},get club(){return anterior},get forma(){return ficha.forma},
   mitad(){
     if(descanso||!preparada||p.minuto<45||p.minuto>=85||p.estado!=='juego')return false;
     descanso=true;
     p.segundaParte=true;
     for(const j of p.todos)if(!j.expulsado)j.energia=Math.min(1,j.energia+.25);
     p.saqueInicial(1);
     if(!p.autopiloto)reunir(true);
     return true;
   }};
}
