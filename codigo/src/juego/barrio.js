// Partidos cortos y retos de habilidad. Simulación independiente de la liga 3D.
import { crearSprites } from '../motor/sprites.js';

const LIM=(x,l,h)=>Math.max(l,Math.min(h,x)), RAD=Math.PI*2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nombres={'3v3':'Barrio 3 contra 3','5v5':'Barrio 5 contra 5',penales:'Tanda de penales',regate:'Circuito de regate'};
const puertas=[[170,164],[304,385],[440,191],[572,386],[696,177],[822,336]];
const reloj=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t)%60).padStart(2,'0');
const teclas={KeyW:'u',ArrowUp:'u',KeyS:'d',ArrowDown:'d',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r',KeyJ:'pase',Space:'pase',KeyK:'tiro',KeyQ:'cambio',KeyL:'cambio',ShiftLeft:'corre',ShiftRight:'corre',KeyP:'pausa',KeyR:'otra',Escape:'salir'};
export function crearBarrio(){
 const ui=document.createElement('dialog');ui.id='barrio';ui.setAttribute('aria-label','LEYENDA 7 · Retos de barrio');
 ui.innerHTML=`
 <div class="bb-cab"><button data-b="salir">‹ Menú</button><b>LEYENDA <i>7</i></b><strong data-b="titulo"></strong>
 <button data-b="otra" aria-label="Reiniciar reto">↻</button><button data-b="pausa">Pausa</button></div>
 <div class="bb-tabla"><span data-b="local"></span><b data-b="tantos"></b><span data-b="visita"></span><time></time></div>
 <div class="bb-zona"><canvas tabindex="0" aria-label="Cancha. Usa las flechas o la palanca para moverte"></canvas>
 <div class="bb-aviso" hidden></div>
 <div class="bb-mando">
 <div class="bb-stick" aria-label="Mover"><i></i></div>
 <div class="bb-botones"><button data-b="cambio">Cambio</button><button data-b="corre">Correr</button>
 <button data-b="pase">Pase</button><button data-b="tiro">Tiro</button></div></div></div>
 <div class="bb-pie"><b data-b="estado" role="status"></b><span data-b="guia"></span></div>
 <div class="bb-capa" hidden><section><small>MARK · LIMA, PERÚ</small><h2></h2><p></p><button data-b="seguir">Jugar</button><button data-b="volver">Salir al menú</button></section></div>`;
 document.body.append(ui);
 const q=s=>ui.querySelector(s),el=k=>q('[data-b="'+k+'"]');
 const cv=q('canvas'),zona=q('.bb-zona'),c=cv.getContext('2d',{alpha:false});
 const capa=q('.bb-capa'),banner=q('.bb-aviso'),joy=q('.bb-stick');
 const pasto=document.createElement('canvas');pasto.width=1800;pasto.height=1008;
 const toca=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
 ui.classList.toggle('bb-touch',toca);
 const texto=(o,s)=>{if(o.textContent!==s)o.textContent=s};
 const mov=new Set(),toques=new Map();
 const sprite=crearSprites(),fichas=new Map(),orden=[];
 const reducir=matchMedia('(prefers-reduced-motion:reduce)');
 let modo,pen,reg,n,vertical=false,escala=1,ax=0,ay=0,stick=null,cuadro=0,previo=0;
 let fase,t,local,visita,actor,equipo,pelota,carga,parada,proximo,trazo,nota,eco,racha,castigo,rebote;
 let turno,serie,punto,vuelo,instante,marcas,decidido,ultimo;
 function limpiar(){
   mov.clear();toques.clear();ax=ay=0;stick=null;carga=null;
   joy.firstElementChild.style.transform='';ui.querySelectorAll('.bb-pulsado').forEach(o=>o.classList.remove('bb-pulsado'));
 }
 function ajustar(){
   if(!ui.open)return;
   const w=zona.clientWidth,h=zona.clientHeight,anterior=vertical;
   vertical=!pen&&h>w*1.12;
   ui.classList.toggle('bb-vertical',vertical);
   if(vertical!==anterior)limpiar();
   const alto=h-(toca&&h>w?116:0);
   const f=Math.max(.05,Math.min(w/(vertical?560:1000),alto/(vertical?1000:560)));
   const cw=Math.round(f*(vertical?560:1000)),ch=Math.round(f*(vertical?1000:560));
   cv.style.width=cw+'px';cv.style.height=ch+'px';
   escala=f*Math.min(devicePixelRatio,2);
   cv.width=Math.round((vertical?560:1000)*escala);cv.height=Math.round((vertical?1000:560)*escala);
   pintar();
 }
 new ResizeObserver(ajustar).observe(zona);
 function abrir(k){
   if(!Object.hasOwn(nombres,k))return;
   modo=k;pen=k==='penales';reg=k==='regate';n=parseInt(k)||1;
   ui.dataset.modo=k;texto(el('titulo'),nombres[k]);
   if(!ui.open)ui.showModal();
   inicio();ajustar();
 }
 function cerrar(){cancelAnimationFrame(cuadro);limpiar();fase='cerrado';ui.close()}
 function cartel(titulo,info,boton){
   limpiar();capa.hidden=false;texto(q('h2'),titulo);texto(q('p'),info);texto(el('seguir'),boton);
   el('seguir').focus({preventScroll:true});
 }
 function pausa(){
   if(fase==='pausa')return continuar();
   if(fase!=='jugando')return;
   fase='pausa';cartel('Pausa',nombres[modo]+' · '+el('estado').textContent,'Seguir');
 }
 function continuar(){
   if(fase==='fin')return inicio(true);
   if(fase==='jugando')return;
   capa.hidden=true;fase='jugando';previo=performance.now();cv.focus({preventScroll:true});
   cancelAnimationFrame(cuadro);cuadro=requestAnimationFrame(animar);
 }
 function inicio(directo=false){
   cancelAnimationFrame(cuadro);limpiar();fase='previa';local=visita=t=parada=trazo=eco=racha=castigo=rebote=0;
   banner.hidden=true;proximo=null;nota='';vuelo=null;marcas=[[],[]];turno=serie=0;decidido=false;
   ultimaIA=-5;sacar(0);nuevoPenal();
   texto(el('local'),reg?'MARK 7':'PERÚ');texto(el('visita'),reg?'PASOS':'CHILE');
   texto(el('guia'),pen?'Toca el arco o apunta con las flechas y pulsa K':toca?'Palanca para moverte · P pausa':reg?'WASD o flechas · Shift correr · P pausa':'WASD o flechas · Espacio pase / quite · K tiro · Q cambio · Shift correr');
   dibujarBase();actualizar();pintar();
   if(directo)return continuar();
   cartel(nombres[modo],pen?'Cinco tiros por selección. Elige una esquina del arco para patear. Luego te toca atajar. En empate se juega muerte súbita.':reg?'Conduce el balón por las seis puertas en orden y cruza la meta en 40 segundos. Cada cono que roces suma un segundo.':'Tienes 90 segundos. Perú juega con la franja roja. Ataca hacia la flecha, usa las paredes y mantén Tiro para rematar fuerte. Sin fuera de juego.','Jugar');
 }
 function finalizar(resultado,detalle){fase='fin';actualizar();cartel(resultado,detalle,'Jugar otra vez')}
 function aviso(s,seg=1.2){nota=s;eco=seg}
 function sacar(lado){
   equipo=[];orden.length=0;const form=reg?[[92,280]]:n===3?[[82,280],[265,166],[462,280]]:[[82,280],[266,192],[341,424],[386,112],[462,280]];
   for(let g=0;g<(reg?1:2);g++)form.forEach(([x,y],i)=>{
     const punta=i===n-1,bx=punta&&!reg?(lado===g?480:355):x;
     const j={x:g?1000-bx:bx,y:g?560-y:y,bx:g?1000-x:x,by:g?560-y:y,lado:g,dir:g?-1:1,
       arco:!reg&&i===0,num:punta?7:[1,4,8,11][i],vx:0,vy:0,bloq:0,espera:.7};
     if(!pen)j.ficha=figura(g,j.num,j.arco);
     j.paso=0;j.golpe=-10;
     equipo.push(j);orden.push(j);
   });
   actor=equipo[n-1];pelota={x:reg?112:500,y:280,vx:0,vy:0,due:equipo[(lado+1)*n-1],ultimo:lado,libre:0};
   trazo=0;carga=null;ultimo=null;
 }
 function eje(){
   let x=ax+(+mov.has('r'))-(+mov.has('l')),y=ay+(+mov.has('d'))-(+mov.has('u'));
   if(vertical)[x,y]=[-y,x];
   const norma=Math.max(1,Math.hypot(x,y));return [x/norma,y/norma];
 }
 function soltar(j,x,y,v){
   const d=Math.hypot(x,y)||1;
   pelota.vx=x*v/d;pelota.vy=y*v/d;pelota.due=null;pelota.libre=.078;pelota.ultimo=j.lado;j.bloq=.26;j.golpe=t;
   carga=null;
 }
 function pase(j){
   const [dx,dy]=eje();
   let mejor=Infinity,destino;
   for(const a of equipo)if(a!==j&&a.lado===j.lado){
     const d=dist(j,a)||1;
     const frente=j.lado||(!dx&&!dy)?(a.x-j.x)*j.dir/d:((a.x-j.x)*dx+(a.y-j.y)*dy)/d;
     const coste=d-265*frente+(a.arco?130:0);
     if(coste<mejor){mejor=coste;destino=a}
   }
   if(!destino)return;
   const fr=Math.min(.36,dist(j,destino)/530);
   soltar(j,destino.x+destino.vx*fr-pelota.x,destino.y+destino.vy*fr-pelota.y,560);
   if(!j.lado)actor=destino;
 }
 function tirar(j,pot){
   if(j!==pelota.due)return;
   const y=j.lado?280+Math.sin(t*4.3)*74:280+LIM(eje()[1]*58+(280-j.y)*.075,-60,60);
   soltar(j,(j.lado?43:957)-pelota.x,y-pelota.y,545+pot*395);
 }
 function masCerca(lista,b){return lista.reduce((a,j)=>!a||dist(j,b)<dist(a,b)?j:a,null)}
 function tomar(j){
   if(j.lado===0&&j!==actor)carga=null;
   pelota.due=j;pelota.vx=pelota.vy=0;pelota.ultimo=j.lado;j.espera=.52;
   if(!j.lado)actor=j;
   if(j.arco)aviso('¡Atajada!');
 }
 function andar(j,dx,dy,vel,dt){
   const f=Math.min(1,dt*14);
   j.vx+=(dx*vel-j.vx)*f;j.vy+=(dy*vel-j.vy)*f;
   j.paso=(j.paso+Math.hypot(j.vx,j.vy)*dt*.104)%RAD;
   j.x=LIM(j.x+dt*j.vx,62,938);j.y=LIM(j.y+dt*j.vy,48,512);
   j.bloq=Math.max(0,j.bloq-dt);j.espera=Math.max(0,j.espera-dt);
 }
 function buscar(j,x,y,vel,dt){
   const dx=x-j.x,dy=y-j.y,d=Math.max(16,Math.hypot(dx,dy));
   andar(j,dx/d,dy/d,vel,dt);
 }
 function gol(lado){
   if(lado)visita++;else local++;
   parada=1.55;proximo=1-lado;carga=null;
   texto(banner,lado?'Gol de Chile':'¡Gol de Perú!');banner.hidden=false;
 }
 function cancha(dt){
   const b=pelota,[dx,dy]=eje(),sprint=mov.has('corre');
   if(carga!==null)carga=Math.min(1,carga+dt*1.55);
   const rival=masCerca(equipo.filter(j=>j.lado&&!j.arco),b);
   for(const j of equipo){
     if(actor===j)andar(j,dx,dy,sprint?250:183,dt);
     else if(j.arco){
       if(b.due===j&&j.espera<=0)pase(j);
       buscar(j,j.bx,LIM(b.y,222,338),j.lado?134:161,dt);
     }else if(b.due===j){
       if(j.x<358&&j.espera<=0)tirar(j,.4);
       else if(j.espera<=0&&dist(j,actor)<94&&j.x>492&&t-ultimaIA>2){pase(j);ultimaIA=t}
       buscar(j,60,280+Math.sin(t*2.2)*91,146,dt);
     }else if(j===rival&&b.due?.lado!==1)buscar(j,b.x,b.y,155,dt);
     else {
       const apoya=b.due?.lado===j.lado;
       const x=j.bx+(b.x-500)*.48+(apoya?148*j.dir:0);
       buscar(j,LIM(x,103,897),j.by+(b.y-280)*.24,139,dt);
     }
   }
   // Contacto de hombros con desplazamientos simétricos.
   for(let i=0;i<equipo.length;i++)for(let k=0;k<i;k++){
     const a=equipo[i],j=equipo[k],d=dist(a,j);
     if(d>0&&d<32){
       const f=(32-d)/d*.5,x=(a.x-j.x)*f,y=(a.y-j.y)*f;
       a.x+=x;j.x-=x;a.y+=y;j.y-=y;
     }
   }
   if(b.due){
     const j=b.due,d=Math.hypot(j.vx,j.vy);
     const ux=d>20?j.vx/d:j.dir,uy=d>20?j.vy/d:0;
     b.x=LIM(j.x+ux*23,53,947);b.y=LIM(j.y+uy*23,38,522);
     if(!reg)for(const a of equipo)if(a.lado!==j.lado&&a.bloq<=0&&dist(a,b)<(a.arco?26:19)&&j.espera<.24){
       j.bloq=.5;tomar(a);if(a.lado)carga=null;break;
     }
   }else{
     b.libre-=dt;
     b.x+=b.vx*dt;b.y+=b.vy*dt;
     const f=Math.exp(-.81*dt);b.vx*=f;b.vy*=f;
     if(b.y<38||b.y>522){b.y=LIM(b.y,38,522);b.vy*=-.86}
     if(b.x<53||b.x>947){
       if(Math.abs(b.y-280)<66){gol(b.x<53?1:0);return}
       b.x=LIM(b.x,53,947);b.vx*=-.86;
     }
     if(b.libre<=0)for(const j of equipo)if(j.bloq<=0&&dist(j,b)<(j.arco?26:18)){
       tomar(j);break;
     }
   }
   if(reg)circuito(dt);
 }
 let ultimaIA=-5;
 function circuito(dt){
   rebote-=dt;
   for(const [x,y] of puertas)for(const cy of [y-78,y+78]){
     const d=Math.hypot(actor.x-x,actor.y-cy);
     if(d<25){
       const f=(25-d)/(d||1);
       actor.x+=(actor.x-x)*f;actor.y+=(actor.y-cy)*f;
       if(rebote<=0){castigo++;rebote=.65;aviso('Cono · +1 s',.65)}
     }
   }
   const b=pelota,p=puertas[racha];
   if(p&&Math.abs(p[0]-b.x)<15&&Math.abs(p[1]-b.y)<70){racha++;aviso(racha===6?'¡A la meta!':'¡Bien! '+racha+' / 6',.5)}
   if(racha===6&&b.x>921&&Math.abs(b.y-280)<74){
     const total=t+castigo;
     let marca='';
     try{
       const k='leyenda7.barrio.regate.v1',ant=Number(localStorage.getItem(k));
       if(!ant||total<ant){localStorage.setItem(k,String(total));marca=' · Nueva marca'}
       else marca=' · Récord '+ant.toFixed(2)+' s';
     }catch{}
     finalizar('¡Meta!',total.toFixed(2)+' s · '+castigo+' s de sanción'+marca);
   }
 }

 function nuevoPenal(){punto=4;instante=0;vuelo=null}
 function lanzar(){
   if(vuelo||parada>0||fase!=='jugando')return;
   const azar=Math.floor(Math.random()*6);
   const tiro=turno?azar:punto,mano=turno?punto:azar;
   const gol=tiro!==mano;
   vuelo={tiro,mano,gol,tiempo:0};
 }
 function tanda(dt){
   instante+=dt;
   if(!vuelo)return;
   vuelo.tiempo+=dt;
   if(vuelo.tiempo<.6)return;
   if(!vuelo.contado){
     vuelo.contado=true;
     marcas[turno].push(vuelo.gol);
     if(vuelo.gol){if(turno)visita++;else local++}
     banner.hidden=false;texto(banner,vuelo.gol?'¡Gol de '+(turno?'Chile':'Perú')+'!':'¡Atajó '+(turno?'Perú':'Chile')+'!');
   }
   if(vuelo.tiempo<1.58)return;
   const [a,b]=marcas.map(m=>m.length);
   const fin=a<=5&&b<=5?(local>visita+5-b||visita>local+5-a):a===b&&local!==visita;
   banner.hidden=true;
   if(fin){finalizar(local>visita?'¡Ganó Perú!':'Ganó Chile','Penales · Perú '+local+' — '+visita+' Chile');return}
   turno=1-turno;if(!turno)serie++;nuevoPenal();
 }
 function accion(k,on,anular=false){
   if(!ui.open)return;
   if(!on)mov.delete(k);
   if(on){
     if(k==='salir'||k==='volver')return cerrar();
     if(k==='seguir')return continuar();
     if(k==='pausa')return pausa();
     if(k==='otra')return inicio(true);
     if(fase!=='jugando'){if(k==='pase')continuar();return}
     mov.add(k);
   }
   if(fase!=='jugando'||parada>0)return;
   if(pen){
     if(!on||vuelo)return;
     if(k==='l'&&punto%3)punto--;if(k==='r'&&punto%3<2)punto++;
     if(k==='u'&&punto>=3)punto-=3;if(k==='d'&&punto<3)punto+=3;
     if(k==='tiro'||k==='pase')lanzar();
     return;
   }
   if(reg)return;
   if(on&&k==='cambio'&&pelota.due!==actor){
     actor=masCerca(equipo.filter(j=>!j.lado&&j!==actor&&!j.arco),pelota)||actor;
     carga=null;
   }
   if(on&&k==='pase'){
     if(pelota.due===actor)pase(actor);
     else if(dist(actor,pelota)<62&&actor.bloq<=0){tomar(actor);aviso('¡Recuperada!',.6)}
     else {actor=masCerca(equipo.filter(j=>!j.lado&&!j.arco),pelota);aviso('Presiona cerca del balón',.65)}
   }
   if(k==='tiro'){
     if(on){if(actor===pelota.due)carga=0;else aviso('Recupera el balón',.7)}
     else {if(carga!==null&&!anular)tirar(actor,carga);carga=null}
   }
 }
 function actualizar(){
   const ataque=vertical?'↑':'→';
   texto(el('tantos'),reg?racha+' / 6':local+' – '+visita);
   texto(q('time'),pen?(serie>=5?'Súbita':'Tiro '+(serie+1)+'/5'):reg?(Math.max(0,40-t-castigo)).toFixed(1)+' s':reloj(Math.ceil(Math.max(0,90-t))));
   texto(el('estado'),pen?(turno?'Te toca atajar · elige dónde lanzarte':'Te toca patear · elige dónde tirar'):eco>0?nota:reg?(racha===6?'Cruza la meta '+ataque:'Cruza la puerta '+(racha+1)+' '+ataque):carga!==null?'Suelta K · '+Math.round(carga*100)+' %':pelota.due===actor?'Ataca '+ataque+'  ·  '+(actor.num===7?'MARK':'PERÚ')+' '+actor.num:'Espacio para quitar · Q para cambiar');
   texto(el('pase'),pelota.due===actor?'Pase':'Quite');
 }
 function animar(ahora){
   if(fase!=='jugando')return;
   let delta=Math.min(.08,(ahora-previo)*.001);previo=ahora;
   while(delta>0&&fase==='jugando'){
     const paso=Math.min(1/120,delta);delta-=paso;
     if(pen){tanda(paso);continue}
     if(parada>0){
       parada-=paso;
       if(parada<=0){sacar(proximo);banner.hidden=true}
       continue;
     }
     t+=paso;eco-=paso;
     if(reg&&t+castigo>=40)finalizar('Tiempo cumplido',racha+' de 6 puertas · '+castigo+' s de sanción');
     else if(!reg&&t>=90)finalizar(local===visita?'Empate':local>visita?'¡Ganó Perú!':'Ganó Chile','Perú '+local+' — '+visita+' Chile');
     else cancha(paso);
   }
   actualizar();pintar();
   if(fase==='jugando')cuadro=requestAnimationFrame(animar);
 }
 function tecla(e){
   if(!ui.open)return;
   const k=teclas[e.code];if(!k)return;
   if(e.code==='Space'&&e.target.tagName==='BUTTON'&&fase!=='jugando')return;
   e.preventDefault();e.stopPropagation();if(!e.repeat)accion(k,e.type==='keydown');
 }
 window.addEventListener('keydown',tecla,true);window.addEventListener('keyup',tecla,true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&ui.open&&fase==='jugando')pausa()});
 window.addEventListener('blur',()=>{if(ui.open)limpiar()});
 ui.oncancel=e=>{e.preventDefault();cerrar()};
 ui.oncontextmenu=e=>e.preventDefault();
 ui.querySelectorAll('button').forEach(b=>{
   const k=b.dataset.b;
   if(!b.closest('.bb-botones')){b.onclick=()=>accion(k,true);return}
   b.onpointerdown=e=>{
     e.preventDefault();b.setPointerCapture(e.pointerId);toques.set(e.pointerId,k);b.classList.add('bb-pulsado');accion(k,true)
   };
   b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
     if(toques.delete(e.pointerId)){b.classList.remove('bb-pulsado');accion(k,false,e.type!=='pointerup')}
   };
 });
 function mover(e){
   if(e.pointerId!==stick)return;
   const r=joy.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
   const f=Math.max(Math.hypot(x,y),r.width*.32);ax=x/f;ay=y/f;
   joy.firstElementChild.style.transform='translate('+ax*r.width*.29+'px,'+ay*r.width*.29+'px)';
 }
 joy.onpointerdown=e=>{if(stick===null){stick=e.pointerId;joy.setPointerCapture(stick);mover(e)}};
 joy.onpointermove=mover;
 joy.onpointercancel=joy.onpointerup=joy.onlostpointercapture=e=>{if(e.pointerId===stick){stick=null;ax=ay=0;joy.firstElementChild.style.transform=''}};
 cv.onpointerup=e=>{
   if(!pen||vuelo||fase!=='jugando')return;
   const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*1000/r.width,y=(e.clientY-r.top)*560/r.height;
   if(x<120||x>880||y<80||y>365)return;
   punto=LIM(Math.floor((x-140)/240),0,2)+(y>220?3:0);lanzar();
 };
 // Dibujo de la cancha. El césped y la señalización se pintan una sola vez por reto.
 function caja(g,x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
 function bola(g,x,y,r,color){
   g.beginPath();g.arc(x,y,r,0,RAD);
   if(color){g.fillStyle=color;g.fill()}else g.stroke();
 }
 function linea(g,x,y,u,v,color,w=2){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
 function rotulo(g,msg,x,y,size,color='#fff'){
   g.font='900 '+size+'px "Segoe UI",Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(msg,x,y);
 }
 function red(g,x,y,w,h,paso){
   caja(g,x,y,w,h,'#0c25394d');
   for(let i=x;i<=x+w;i+=paso)linea(g,i,y,i,y+h,'#fff6',1);
   for(let i=y;i<=y+h;i+=paso)linea(g,x,i,x+w,i,'#fff6',1);
   g.lineWidth=4;g.strokeStyle='#fff';g.strokeRect(x,y,w,h);
 }
 function dibujarBase(){
   const g=pasto.getContext('2d');g.setTransform(1.8,0,0,1.8,0,0);
   const fondo=g.createLinearGradient(0,0,0,560);
   fondo.addColorStop(0,'#105b54');fondo.addColorStop(.37,'#228d71');fondo.addColorStop(1,'#135549');
   caja(g,0,0,1000,560,fondo);
   for(let i=0;i<12;i+=2)caja(g,45+i*910/12,0,910/12,560,'#ffffff0f');
   for(let i=0;i<26000;i++)caja(g,Math.random()*1000,Math.random()*560,1.8,.9,i%2?'#061a231f':'#ffffdf19');
   for(let y of [0,536]){
     caja(g,0,y,1000,24,'#0b1e32');
     for(let i=0;i<5;i++){
       const x=i*202;
       if(i%2)caja(g,x,y,194,24,'#be1536');
       rotulo(g,['LIMA  •  PERÚ','LEYENDA  7','COPA DE BARRIO','LEYENDA  7','MARK  /  07'][i],x+97,y+12,13);
     }
   }
   g.strokeStyle='#f3fff0c9';g.lineWidth=2;g.strokeRect(45,30,910,500);
   if(pen){
     caja(g,0,0,1000,320,'#101f34');
     for(let i=0;i<5200;i++)caja(g,Math.random()*1000,35+Math.random()*285,5,7,['#ee3145','#f1eadd','#99c9cd','#2659a2'][i%4]);
     caja(g,0,10,1000,34,'#b81737');rotulo(g,'COPA DE BARRIO      /      LIMA, PERÚ      /      LEYENDA 7',500,26,18);
     red(g,140,90,720,260,16);
     caja(g,140,90,720,260,'#061b30a3');
     g.strokeStyle='white';g.lineWidth=8;g.strokeRect(140,90,720,260);
     for(let k=0;k<3;k++)linea(g,140+360*k,350,-30+530*k,535,'#e8ffd557',2);
     return;
   }
   if(reg){
     for(let i=0;i<14;i++)for(let k=0;k<2;k++)caja(g,917+10*k,210+i*10,10,10,(k+i)%2?'#fff':'#162637');
     return;
   }
   linea(g,500,30,500,530,'#f3fff0c9');bola(g,500,280,80);bola(g,500,280,4,'white');
   for(let i=0;i<2;i++){
     g.save();if(i){g.translate(1000,0);g.scale(-1,1)}
     g.strokeStyle='#f3fff0c9';g.strokeRect(45,134,144,292);g.strokeRect(45,189,53,182);
     bola(g,135,280,3,'white');g.beginPath();g.arc(135,280,82,-.85,.85);g.stroke();
     red(g,9,208,36,144,9);g.restore()
   }
 }
 function balon(x,y,r){
   bola(c,x+2,y+4,r+1,'#00122466');bola(c,x,y,r,'#fff');bola(c,x,y,r*.38,'#102034');
   for(let i=0;i<5;i++){const a=i*RAD/5+(x+y)/r;bola(c,x+Math.cos(a)*r*.76,y+Math.sin(a)*r*.76,r*.18,'#152338')}
 }
 // Una ficha visual permanente por dorsal. Los saques reconstruyen la simulación
 // pero reutilizan el atlas de los mismos jugadores durante todos los retos.
 function uniforme(j){
   if(j.arquero)return j.equipo?
     {camiseta:'#ffc93d',pantalon:'#292440',detalle:'#242039'}:
     {camiseta:'#41d6ac',pantalon:'#152a44',detalle:'#17314c'};
   return j.equipo?{camiseta:'#1956ae',pantalon:'#121e50',detalle:'#f7fcff'}:
     {camiseta:'#c31736',pantalon:'#f5f7fa',detalle:'#ffffff',peru:true};
 }
 function figura(lado,num,arco){
   const id=lado+'-'+num+'-'+arco;
   if(!fichas.has(id)){
     const jugador={numero:num,arquero:arco,equipo:lado,i:num};
     fichas.set(id,{jugador,estado:uniforme(jugador)});
   }
   return fichas.get(id);
 }
 function futbolista(ficha,x,y,h,cara,espalda,gesto,fase,paso=0,corre=0){
   const e=ficha.estado;
   e.cara=cara;e.espalda=espalda;e.gesto=gesto;e.fase=fase;
   e.paso=paso;e.corre=corre;e.tiempo=t;
   sprite(c,ficha.jugador,x,y,h,e);
 }
 function sombra(x,y,w,h){
   c.beginPath();c.ellipse(x,y,w,h,0,0,RAD);c.fillStyle='#06192f66';c.fill();
 }
 function jugador(j){
   const activo=j===actor&&parada<=0, vx=vertical?j.vy:j.vx, vy=vertical?-j.vx:j.vy;
   const cara=Math.abs(vx)>16?Math.sign(vx):j.dir;
   const h=n===5?44:48;
   const festejo=parada>0, ganador=proximo!==j.lado;
   const gesto=festejo?(ganador?'gol':'triste'):t-j.golpe<.27?'tiro':'normal';
   const faseGesto=festejo?Math.max(0,(1.55-parada)*1.55-j.num*.018)%1:
     LIM(.47+(t-j.golpe)*2,0,1);
   c.save();c.translate(j.x,j.y);
   if(vertical)c.rotate(Math.PI/2);
   sombra(3,3,18,7);
   if(activo){
     c.strokeStyle='#ffe75b';c.lineWidth=3;
     c.beginPath();c.ellipse(0,1,21,9,0,0,RAD);c.stroke();
   }
   futbolista(j.ficha,0,4,h,cara,!festejo&&vy<-28,gesto,faseGesto,j.paso,Math.min(1,Math.hypot(vx,vy)/190));
   if(activo){
     const margen=vertical?1000-j.x:j.y;
     const alto=margen>h+22?-h-19:14;
     caja(c,-15,alto,30,17,'#14223f');
     rotulo(c,String(j.num),0,alto+8,14,'#ffe75b');
     if(alto<0){
       c.fillStyle='#ffe75b';c.beginPath();c.moveTo(-6,alto+17);
       c.lineTo(6,alto+17);c.lineTo(0,alto+22);c.fill();
     }
     if(carga!==null){
       const barra=alto<0?15:33;
       caja(c,-26,barra,52,7,'#0c2039');caja(c,-25,barra+1,50*carga,5,'#ffdc42');
     }
   }
   c.restore();
 }
 function papelitos(lado,fraccion){
   if(reducir.matches)return;
   // Sin consumir aleatorios de los penales. Todo avanza con el reloj de juego.
   const w=vertical?560:1000,h=vertical?1000:560;
   const tintes=lado?['#3d94fe','#fff','#ffce34']:['#ff355c','#fff','#ffe476'];
   c.save();c.setTransform(escala,0,0,escala,0,0);
   c.globalAlpha=Math.min(1,4*(1-fraccion));
   for(let i=0;i<94;i++){
     const x=(i*167)%w+Math.sin(i*7+fraccion*9)*34;
     const y=h*((fraccion*(1.4+(i%4)*.18)+i*.053)%1.4-.24);
     caja(c,Math.round(x),Math.round(y),i%2?6:3,i%2?3:7,tintes[i%3]);
   }
   c.restore();
 }

 function pintarPenal(){
   const xx=i=>260+(i%3)*240,yy=i=>i>=3?284:156;
   const f=vuelo?Math.min(1,vuelo.tiempo/.54):0;
   for(let i=0;i<6;i++){
     const sobre=punto===i;
     caja(c,xx(i)-116,yy(i)-61,232,122,sobre?'#ffce4338':'#11243636');
     c.strokeStyle=sobre?'#ffe061':'#ffffff89';c.lineWidth=sobre?5:2;bola(c,xx(i),yy(i),sobre?29:15);
     bola(c,xx(i),yy(i),5,sobre?'#ffe061':'white');
   }
   const x=vuelo?xx(vuelo.mano):500,y=vuelo?yy(vuelo.mano):260;
   const lado=x<500?-1:1, accion=!!vuelo && f>.15;
   const lance=LIM((f-.15)/.85,0,1);
   const gx=500+(x-500-lado*80)*lance,gy=344+(y+48-344)*lance;
   sombra(gx,344,30+22*lance,9);
   futbolista(figura(1-turno,1,true),gx,gy,116,lado,false,accion?'estirada':'normal',lance);
   const festeja=vuelo?.contado,exito=vuelo?.gol;
   const faseTiro=festeja?LIM((vuelo.tiempo-.60)/.84,0,1):LIM(.48+f,0,1);
   const gesto=festeja?(exito?'gol':'triste'):vuelo&&f<.58?'tiro':'normal';
   sombra(464,491,35,10);
   futbolista(figura(turno,7,false),464,491,107,1,!festeja,gesto,faseTiro);
   if(festeja&&exito)papelitos(turno,(vuelo.tiempo-.60)/.98);
   const i=vuelo?vuelo.tiro:0;
   balon(500+(xx(i)-500)*f,468+(yy(i)-468)*f-52*Math.sin(Math.PI*f),25-12*f);
   for(let g=0;g<2;g++){
     const xx0=g?794:206;
     rotulo(c,g?'CHILE':'PERÚ',xx0,420,20);
     const offset=Math.max(0,serie-4);
     for(let a=0;a<5;a++){
       const m=marcas[g][a+offset];
       bola(c,xx0+34*(a-2),459,12,m===undefined?'#091e36':m?'#51e8bc':'#f7505e');
       if(m!==undefined)rotulo(c,m?'✓':'×',xx0+34*(a-2),459,16,'#101b30');
     }
   }
 }
 function pintar(){
   if(!ui.open||!equipo)return;
   c.setTransform(escala,0,0,escala,0,0);
   if(vertical){c.translate(0,1000);c.rotate(-Math.PI/2)}
   c.drawImage(pasto,0,0,1000,560);
   if(pen){pintarPenal();return}
   if(reg)puertas.forEach(([x,y],i)=>{
     const color=i===racha?'#feef62':i<racha?'#77fbc8':'#f6fffc80';
     linea(c,x,y-78,x,y+78,color,i===racha?6:2);
     for(let k of [-78,78]){
       bola(c,x,y+k,14,'#0f2829ba');bola(c,x,y+k,12,'#e74c12');bola(c,x,y+k,8,'white');bola(c,x,y+k,5,'#ff5c0d')
     }
     c.save();c.translate(x,y-108);if(vertical)c.rotate(Math.PI/2);
     bola(c,0,0,15,color);rotulo(c,i<racha?'✓':String(i+1),0,0,18,'#122031');c.restore();
   });
   if(t<3&&!reg){
     c.save();c.translate(536,280);c.globalAlpha=.85;
     linea(c,0,0,53,0,'#ffe26b',6);linea(c,40,-13,55,1,'#ffe26b',6);linea(c,40,13,55,-1,'#ffe26b',6);c.restore();
   }
   // Ordenar solo la lista de dibujo, manteniendo intacta la prioridad de los contactos.
   orden.sort(vertical?(a,b)=>b.x-a.x:(a,b)=>a.y-b.y);
   for(const j of orden)jugador(j);
   balon(pelota.x,pelota.y,10);
   if(parada>0)papelitos(1-proximo,1-parada/1.55);
 }
 return {abrir,cerrar};
}
