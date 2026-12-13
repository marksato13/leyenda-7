import { crearSprites } from './sprites.js';
import { crearArcade } from './arcade.js';
import { EQUIPOS, CANCHA7, PATROCINADORES } from '../config.js';

// La física, el orden de las jugadas y las poses provienen del partido 3D.
// Las líneas, tribunas y vallas se reutilizan hasta que cambie su contenido.
export function crearTactica(canvas,obtener) {
 const c=canvas.getContext('2d',{alpha:false}), base=document.createElement('canvas');
 const g=base.getContext('2d',{alpha:false});
 let L,W,A,campo;
 const tau=2*Math.PI,oro='#ffe264',luz='#fffef2',azul='#0e1b30',rojo='#c8193b';
 const lim=(n,a,b)=>Math.max(a,Math.min(b,n));
 let w=0,h=0,ratio=1,vertical=false,clave='',libre,clima,ox,oy,k,rotar,zona,tiro;
 const estela=[];
 const patros=PATROCINADORES.map((s,i)=>{
   const p={nombre:s.nombre||s,fondo:s.fondo||'#fff',i};
   if(typeof s.imagen==='string'&&s.imagen.startsWith('data:image/')){
     const img=new Image();
     img.onload=()=>{
       const aux=document.createElement('canvas'),factor=Math.min(1,420/Math.max(img.width,img.height));
       aux.width=Math.max(1,Math.round(img.width*factor));aux.height=Math.max(1,Math.round(img.height*factor));
       const a=aux.getContext('2d');a.drawImage(img,0,0,aux.width,aux.height);
       const rgba=a.getImageData(0,0,aux.width,aux.height).data;
       let luminosidad=0,n=0;
       for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>95){n++;luminosidad+=.3*rgba[i]+.59*rgba[i+1]+.11*rgba[i+2]}
       if(!n)return;
       if(n<aux.width*aux.height*.96&&luminosidad/n>174)p.fondo=azul;
       p.img=aux;clave='';
     };
     img.src=s.imagen;
   }
   return p;
 });
 let cerca=location.hash!=='#tactica',arcade;
 function rect(ctx,x,y,an,al,color){ctx.fillStyle=color;ctx.fillRect(x,y,an,al)}
 function circulo(ctx,x,y,r,color){
   ctx.beginPath();ctx.arc(x,y,r,0,tau);
   if(color){ctx.fillStyle=color;ctx.fill()}else ctx.stroke();
 }
 function linea(ctx,x,y,xx,yy,color,an){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);
   ctx.strokeStyle=color;ctx.lineWidth=an;ctx.stroke();
 }
 function texto(ctx,t,x,y,px,color=luz,max=1000){
   ctx.font='900 '+px.toFixed(1)+'px "Segoe UI", Arial, sans-serif';
   ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t,x,y,max);
 }
 function vallas(x,y,an,al,invertir){
   if(!patros.length)return;
   const n=Math.max(1,Math.min(patros.length,Math.floor(an/54))),paso=an/n;
   const offset=invertir?Math.max(0,patros.length-n):0;
   for(let i=0;i<n;i++){
     const p=patros[i+offset],cx=x+paso*(i+.5),cy=y+al/2;
     rect(g,cx-paso/2+1,y,paso-2,al,p.img?p.fondo:(i%2?rojo:azul));
     if(p.img){
       const f=Math.min((paso-7)/p.img.width,(al-3)/p.img.height);
       const a=p.img.width*f,b=p.img.height*f;
       g.drawImage(p.img,cx-a/2,cy-b/2,a,b);
     }else texto(g,p.nombre.toUpperCase(),cx,cy,Math.min(15,al*.58),luz,paso-8);
   }
 }
 function cancha(tiempo,charla){
   const {area:AREA,arco:ARCO,penal,circulo:radio,meta}=campo;
   g.setTransform(ratio,0,0,ratio,0,0);
   rect(g,0,0,w,h,'#0c192c');
   // Fondo del estadio, sembrado para no crear parpadeo al girar.
   let sem=751;
   const rnd=()=>((sem=Math.imul(sem,1664525)+1013904223>>>0)/4294967296);
   const colores=['#20344b','#33475e','#425672','#26394b','#951b35','#113760','#d4dbe0'];
   const grada=obtener().estiloPlano?.gradas;
   if(grada)colores[0]=colores[3]=colores[4]=grada;
   for(let i=0;i<Math.min(18000,w*h/52);i++){
     const x=rnd()*w,y=rnd()*h;
     const color=colores[Math.floor(rnd()**2*colores.length)];
     rect(g,x,y,2+rnd()*2,2+rnd()*3,color);
   }
   g.save();g.translate(ox,oy);if(rotar)g.rotate(-Math.PI/2);g.scale(k,k);
   g.fillStyle='#07162ac9';g.fillRect(-L-3.2,-W-2.6,L*2+6.4,W*2+5.2);
   if(charla||tiro)rect(g,-L-10,-W-8,2*L+20,2*W+16,'#153c35');
   const climas={Noche:['#195040','#26695a'],Lluvia:['#295952','#377568'],Calor:['#616f26','#859346']};
   const tonos={verde:['#125436','#247347'],seco:['#78733a','#9c9d4a'],humedo:['#165249','#368371']};
   const paleta=tonos[obtener().estiloPlano?.pasto]||climas[tiempo]||['#156143','#33824e'];
   const grad=g.createLinearGradient(-L,-W,L,W);
   grad.addColorStop(0,paleta[0]);grad.addColorStop(.55,paleta[1]);grad.addColorStop(1,paleta[0]);
   rect(g,-L-2,-W-1.65,2*L+4,2*W+3.3,grad);
   const franjas=campo===CANCHA7?16:24,franja=2*L/franjas;
   for(let i=0;i<franjas;i+=2)rect(g,-L+i*franja,-W-1.65,franja,2*W+3.3,'#ffffff0f');
   for(let i=0;i<16500;i++){
     const x=(rnd()-.5)*(2*L+3.7),z=(rnd()-.5)*(2*W+3);
     rect(g,x,z,.09,.059,i%2?'#ffffec16':'#07152822');
   }
   const trazo='#f1ffe5d6',an=Math.max(.085,1.1/k);
   g.strokeStyle=trazo;g.lineWidth=an;
   g.strokeRect(-L,-W,L*2,W*2);linea(g,0,-W,0,W,trazo,an);
   circulo(g,0,0,radio);circulo(g,0,0,Math.max(.2,1.4/k),luz);
   for(const s of [-1,1]){
     g.save();g.translate(s*L,0);g.scale(-s,1);
     g.strokeRect(0,-AREA.ancho/2,AREA.largo,AREA.ancho);
     g.strokeRect(0,-A-meta,meta,2*(A+meta));
     circulo(g,penal,0,Math.max(.16,1.25/k),luz);
     const a=Math.acos((AREA.largo-penal)/radio);
     g.beginPath();g.arc(penal,0,radio,-a,a);g.stroke();
     for(const lado of [-1,1]){
       g.beginPath();g.arc(0,W*lado,1,lado<0?0:-Math.PI/2,lado<0?Math.PI/2:0);g.stroke();
     }
     rect(g,-ARCO.fondo,-A,ARCO.fondo,A*2,'#0d21369c');
     for(let z=-A;z<=A;z+=.33)linea(g,0,z,-ARCO.fondo,z,'#e6f9ff99',.045);
     for(let x=0;x<ARCO.fondo;x+=.36)linea(g,-x,-A,-x,A,'#e6f9ff99',.045);
     g.strokeStyle=luz;g.lineWidth=Math.max(.11,1.5/k);g.strokeRect(-ARCO.fondo,-A,ARCO.fondo,A*2);
     g.restore();
   }
   g.restore();
   if(!charla){
     const x=tiro?Math.max(5,(w-850)/2):Math.max(4,ox-k*((rotar?W:L)+1.4));
     const ancho=w-2*x;
     if(zona.al>=12)vallas(x,zona.top,ancho,zona.al,false);
     if(!tiro&&zona.al>=12)vallas(x,zona.fin-zona.al,ancho,zona.al,true);
   }
 }
 function ubicar(esLibre,charla,perfil=CANCHA7){
   if(campo!==perfil){
     campo=perfil;
     L=campo.largo/2;W=campo.ancho/2;A=campo.arco.ancho/2;
     clave='';
   }
   libre??=document.getElementById('libre');
   clima??=document.querySelector('#ambiente select');
   const tiempo=clima?.value||'Despejado',tactil=document.body.classList.contains('conTacto');
   tiro=esLibre;rotar=tiro?w<h:vertical&&!charla;
   const fase=tiro&&libre.classList.contains('lanzado');
   const aspecto=obtener().estiloPlano;
   const firma=[tiempo,w,h,tactil,tiro,charla,fase,aspecto?.pasto,aspecto?.gradas].join('|');
   if(firma===clave)return;
   clave=firma;estela.length=0;
   let top,fin,al;
   if(charla){
     top=h<440?48:Math.min(90,h*.12);
     fin=lim(document.querySelector('#pre7 .duelo7')?.getBoundingClientRect().top||h*.74,top+68,h);
     al=0;
   }else if(tiro){
     top=w<816&&!tactil?98:62;
     fin=Math.max(top+75,(libre.getBoundingClientRect().top||h*.72)-6);
     al=fin-top<158?0:lim((fin-top)*.064,19,34);
   }else{
     top=h<430?56:w<1040&&!tactil?112:69;
     fin=h-(vertical&&tactil?Math.min(h*.21,174):h<430?15:54);
     fin=Math.max(fin,top+h*.45);
     al=fin-top<200?0:lim((fin-top)*.057,22,38);
   }
   zona={top,fin,al};
   const disponible=fin-top-(tiro?al:2*al);
   ox=w/2;oy=(fin+top+(tiro?al:0))/2;
   if(charla)k=Math.min(w*.078,disponible*.09);
   else if(tiro){
     k=Math.min((w-12)/(rotar?35:42),disponible/(rotar?42:32));
     // La cámara de tiro libre abarca hasta 30 m de distancia al arco
     // y conserva el mismo tamaño de imagen con independencia del formato.
     if(rotar)oy+=k*(L-17);else ox-=k*(L-17);
   }else {
     const fondoArcos=2*(L+campo.arco.fondo+1.2);
     k=Math.min((w-8)/(rotar?2*W+4:fondoArcos),disponible/(rotar?fondoArcos:2*W+3.8));
   }
   k=Math.max(.9,k);
   cancha(tiempo,charla);
 }
 function pantallaX(x,z){return ox+k*(rotar?z:x)}
 function pantallaY(x,z){return oy+k*(rotar?-x:z)}
 function camiseta(j,x,y,r,activo,mirada,dt=false){
   const equipo=EQUIPOS[j.equipo],kit=j.arquero?equipo.arquero:equipo;
   const color=dt?azul:kit.camiseta;
   const oscuro=parseInt(color.slice(1,3),16)*.26+parseInt(color.slice(3,5),16)*.64+parseInt(color.slice(5,7),16)*.1<158;
   const borde=oscuro?'#fffbed':'#10213a';
   c.save();c.translate(x,y);
   c.beginPath();c.ellipse(.17*r,.77*r,1.09*r,.45*r,0,0,tau);c.fillStyle='#03132167';c.fill();
   if(activo){
     c.strokeStyle=activo;c.lineWidth=Math.max(1.6,r*.145);
     circulo(c,0,0,1.36*r);
     c.save();c.rotate(mirada);c.beginPath();c.moveTo(1.92*r,0);c.lineTo(1.42*r,-.41*r);c.lineTo(1.42*r,.41*r);c.closePath();c.fillStyle=activo;c.fill();c.restore();
   }
   c.scale(r,r);c.lineJoin='round';c.lineWidth=.115;c.strokeStyle=borde;c.fillStyle=color;
   c.beginPath();c.moveTo(-.68,-.74);c.lineTo(-1.06,-.3);c.lineTo(-.8,.09);c.lineTo(-.62,0);c.lineTo(-.62,.78);
   c.lineTo(.62,.78);c.lineTo(.62,0);c.lineTo(.8,.09);c.lineTo(1.06,-.3);c.lineTo(.68,-.74);
   c.lineTo(.27,-.9);c.quadraticCurveTo(0,-.43,-.27,-.9);c.closePath();c.fill();c.stroke();
   rect(c,-.58,.58,1.16,.14,'#02152440');
   c.restore();
   texto(c,dt?'DT':j.numero,x,y+r*.02,r*(dt ? .72 : j.numero>=10 ? .89 : 1.08),borde,r*1.15);
 }
 function balon(p){
   const b=p.balon3d.position;
   const x=pantallaX(b.x,b.z),suelo=pantallaY(b.x,b.z);
   const arriba=Math.max(0,b.y-.11),y=suelo-arriba*Math.max(2,k*.46);
   const r=lim(k*.33,3.8,10)*(1+Math.min(.48,arriba*.1));
   if(tiro){
     const previo=estela[estela.length-1];
     if(previo&&Math.hypot(x-previo.x,y-previo.y)>k*4)estela.length=0;
     if(!previo||Math.hypot(x-previo.x,y-previo.y)>.8)estela.push({x,y});
     if(estela.length>40)estela.shift();
     for(let i=1;i<estela.length;i++){
       const a=estela[i-1],b=estela[i];
       linea(c,a.x,a.y,b.x,b.y,'#ffe363aa',r*.45*i/estela.length);
     }
   }
   c.beginPath();c.ellipse(x+1,suelo+2,r*1.14,r*.72,0,0,tau);c.fillStyle='#00121d9c';c.fill();
   if(arriba>.65)linea(c,x,suelo,x,y,'#fff9',1);
   circulo(c,x,y,r+1.2,azul);circulo(c,x,y,r,'white');circulo(c,x,y,r*.36,azul);
   for(let i=0;i<5;i++){
     const a=i*tau/5+(x+y)/r;
     circulo(c,x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8,r*.17,azul);
   }
   if(tiro&&arriba>.35){
     const tx=lim(x+Math.sign(ox-x||1)*40,34,w-34),ty=lim(y-15,zona.top+12,zona.fin-12);
     rect(c,tx-29,ty-11,58,22,azul);texto(c,b.y.toFixed(2)+' m',tx,ty,12,oro);
   }
 }
 function fondo(){
   c.setTransform(1,0,0,1,0,0);c.drawImage(base,0,0);
   c.setTransform(ratio,0,0,ratio,0,0);
 }
 function render(){
   const p=obtener();
   libre??=document.getElementById('libre');
   const rep=document.body.classList.contains('repeticion');
   if(cerca&&(!libre||libre.hidden)){
     arcade??=crearArcade(c,patros);
     arcade.render(p,w,h,ratio,vertical,rep);
     return;
   }
   ubicar(!!libre&&!libre.hidden,false,p.campo);fondo();
   const proy=p.planoPantalla??={};
   proy.ox=ox;proy.oy=oy;proy.kx=proy.ky=k;proy.vertical=rotar;
   const r=lim(k*(campo===CANCHA7?.77:1.05),campo===CANCHA7?7.8:6.8,19);
   if(tiro&&!libre.classList.contains('lanzado')){
     const mira=libre.querySelector('#blanco i');
     const z=(parseFloat(mira?.style.left||'50')-50)*A/50;
     const b=p.balon3d.position;
     c.setLineDash([5,5]);
     linea(c,pantallaX(b.x,b.z),pantallaY(b.x,b.z),pantallaX(L,z),pantallaY(L,z),'#ffed9db3',1.5);
     c.setLineDash([]);c.lineWidth=2.6;c.strokeStyle=oro;
     circulo(c,pantallaX(L,z),pantallaY(L,z),Math.max(6,k*.35));
   }
   if(!rep&&!tiro&&p.estado==='reanudar'&&p.reanuda.tipo==='penal'&&p.manejado(p.reanuda.sacador)){
     const m=p.reanuda.equipo===p.usuario?p.mando:p.segundo;
     const z=(m.lateral??lim(m.dir.z*1.2,-1,1))*(A-.4),x=p.reanuda.sacador.ataca*L;
     c.setLineDash([4,4]);
     linea(c,pantallaX(p.reanuda.x,0),pantallaY(p.reanuda.x,0),pantallaX(x,z),pantallaY(x,z),oro,2);
     c.setLineDash([]);circulo(c,pantallaX(x,z),pantallaY(x,z),5,oro);
   }
   const receptor=!tiro&&!rep&&p.activo&&p.balon.dueno===p.activo&&!p.activo.accion&&!p.autopiloto
     ?p.sugeridoRaton||p.mejorCompanero(p.activo,p.mando.dir):null;
   for(const j of p.todos){
     const {visible,position:v,rotation}=j.cuerpo.raiz;
     if(!visible)continue;
     const x=pantallaX(v.x,v.z),y=pantallaY(v.x,v.z)-v.y*k*.32;
     const activo=tiro?(j.equipo===0?oro:null):rep?null:
       j===p.activo&&p.marca.visible?oro:j===p.activo2&&p.marca2?.visible?'#45f5ff':null;
     const radio=tiro&&j.equipo===1&&!j.arquero?Math.max(3.5,k*.275):r;
     camiseta(j,x,y,radio,activo,(rotar?0:Math.PI/2)-rotation.y);
     if(j===receptor){
       const d=lim(r*.4,4,7);
       c.save();c.translate(x,y-radio*1.72-d);c.rotate(Math.PI/4);
       rect(c,-d*.8,-d*.8,d*1.6,d*1.6,oro);
       rect(c,-d*.42,-d*.42,d*.84,d*.84,azul);c.restore();
     }
     const fuerza=j===p.activo?p.carga:p.dosLocal&&j===p.activo2?p.carga2:null;
     if(!rep&&!tiro&&activo&&fuerza==null&&p.balon.dueno===j){
       // Separar la identificación de las camisetas y dejar libre el balón.
       const d=lim(r*.71,8,11), yD=y-radio*1.7-d-6;
       const leyenda=j.apodo==='MARK'?j.numero+' MARK':String(j.numero);
       const ancho=(leyenda.length>2?3.2:1.5)*d;
       const cx=lim(x,ancho+3,w-ancho-3);
       rect(c,cx-ancho-1,yD-d-1,2*ancho+2,2*d+2,azul);
       rect(c,cx-ancho,yD-d,2*ancho,d*2,activo);
       c.fillStyle=activo;c.beginPath();c.moveTo(cx-4,yD+d);c.lineTo(cx+4,yD+d);c.lineTo(x,yD+d+5);c.fill();
       texto(c,leyenda,cx,yD,Math.max(10,d*1.24),azul,2*ancho-2);
     }
     if(!rep&&!tiro&&fuerza!=null){
       const ancho=lim(k*3.7,36,72),ax=lim(x-ancho*.5,6,w-ancho-6),ay=y-radio*1.7-5;
       rect(c,ax-2,ay-2,ancho+4,10,azul);
       rect(c,ax,ay,ancho,6,'#fff4');
       rect(c,ax,ay,ancho*lim(fuerza,0,1),6,fuerza>.86?'#ff755c':oro);
     }
   }
   if(p.balon3d.visible!==false)balon(p);
 }
 const dibujo=crearSprites(),tecnico={equipo:0,numero:1,i:3};
 function reunion(mitad=false){
   const p=obtener();
   ubicar(false,true,p.campo);fondo();
   const t=performance.now()*.001;
   const grupo=p.equipos[0].filter(j=>!j.expulsado);
   if(cerca){
     const altura=lim(k*(grupo.length>7?1.4:1.89),20,99);
     const entrenador=oy-k*1.65;
     const vestir=(j,x,y,dt=false)=>{
       const eq=EQUIPOS[0],kit=j.arquero?eq.arquero:eq;
       const paso=dt?Math.sin(t*3):Math.sin(t*1.5+j.i);
       c.beginPath();c.ellipse(x,y+1,altura*.28,altura*.085,0,0,tau);c.fillStyle='#03112278';c.fill();
       dibujo(c,j,x,y,altura,{cara:x>ox?-1:1,espalda:!dt&&y>entrenador+k*.8,
         camiseta:dt?'#202436':kit.camiseta,pantalon:dt?'#141b2d':kit.short,detalle:dt?'#e3ba3d':eq.detalle,
         peru:!dt&&!j.arquero,gesto:'normal',fase:0,paso,corre:.06,tiempo:t});
     };
     vestir(tecnico,ox,entrenador,true);
     const alto=lim(k*.38,9,14),top=entrenador-altura-1.8*alto;
     rect(c,ox-alto*1.36,top,alto*2.72,alto*1.36,azul);
     texto(c,'DT',ox,top+alto*.67,alto,oro);
     const px=ox+altura*.54,py=entrenador-altura*.44;
     rect(c,px-altura*.21,py-altura*.22,altura*.42,altura*.44,azul);
     rect(c,px-altura*.16,py-altura*.17,altura*.32,altura*.34,'#198463');
     for(let i=0;i<5;i++)circulo(c,px+Math.sin(i*2)*altura*.1,py+Math.cos(i*2)*altura*.1,altura*.023,luz);
     circulo(c,ox-altura*.58,entrenador,altura*.135,azul);
     circulo(c,ox-altura*.58,entrenador,altura*.105,luz);
     circulo(c,ox-altura*.58,entrenador,altura*.051,azul);
     for(let i=0;i<grupo.length;i++){
       const a=grupo.length>1?-.51*Math.PI+1.02*Math.PI*i/(grupo.length-1):0;
       vestir(grupo[i],ox+Math.sin(a)*k*4.65,oy+Math.cos(a)*k*3.76-k*.62);
     }
     return;
   }
   const r=lim(k*.95,7,40);
   for(let i=0;i<grupo.length;i++){
     const a=grupo.length>1?-.52*Math.PI+1.04*Math.PI*i/(grupo.length-1):0;
     const x=ox+Math.sin(a)*k*4.6,z=oy+Math.cos(a)*k*3.9-k*1.5+Math.cos(3*t+i)*r*.066;
     camiseta(grupo[i],x,z,r,null,0);
   }
   const y=oy-k*2;
   linea(c,ox+r*.6,y,ox+r*1.4,y+r*(.4+.26*Math.sin(5*t)),'#f0b185',Math.max(2,r*.25));
   camiseta(grupo[0]||{equipo:0},ox,y,r,null,0,true);
   circulo(c,ox-r*1.24,y+r*.85,r*.32,luz);circulo(c,ox-r*1.24,y+r*.85,r*.135,azul);
   if(!mitad&&zona.fin-zona.top>235)texto(c,'MARK  /  LIMA, PERÚ',ox,oy+4.67*k,Math.min(17,r*.67),luz);
 }
 function setSize(ancho,alto){
   w=ancho;h=alto;vertical=h>w*1.18;clave='';
   ratio=lim(window.devicePixelRatio||1,1,Math.max(1,Math.min(2,1750/w)));
   base.width=canvas.width=Math.round(w*ratio);base.height=canvas.height=Math.round(h*ratio);
   canvas.style.width=w+'px';canvas.style.height=h+'px';
 }
 return {cpu:true,domElement:canvas,shadowMap:{},setSize,setPixelRatio(){},getPixelRatio(){return 1},
   get arcade(){return cerca},cambiar(c){cerca=c;arcade?.reiniciar()},
   get vertical(){return vertical},setScissor(){},setScissorTest(){},setViewport(){},render,reunion};
}

