// Cámara de cancha en 2D. Proyección ortogonal con profundidad acortada.
// Ninguna coordenada del partido ni del balón se modifica al desplazar la cámara.
import { CANCHA7, EQUIPOS } from '../config.js';
import { crearSprites } from './sprites.js';
import { zoomDeJugada } from '../juego/vistas.js';
const TAU=2*Math.PI, tinta='#0a1c2d', blanco='#fffef0', oro='#ffdd52';
const lim=(x,a,b)=>Math.max(a,Math.min(b,x));
const colores={
  Despejado:['#0b926b','#14a77c','#064c46'],
  Lluvia:['#167869','#218974','#123d44'],
  Noche:['#106054','#1d7861','#0b2538'],
  Calor:['#568835','#689c40','#234631']
};
function caja(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function ovalo(c,x,y,rx,ry,color,contorno){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(color){c.fillStyle=color;c.fill()}
  if(contorno){c.strokeStyle=contorno;c.stroke()}
}
function letra(c,t,x,y,h,color=blanco){
  c.font='900 '+h+'px "Consolas",monospace';
  c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=tinta;c.fillText(t,x+1,y+2);c.fillStyle=color;c.fillText(t,x,y);
}
// En jugador fijo y dos mandos se puede quedar lejos del foco. El triángulo
// señala la dirección real y el mismo color sigue identificando a cada mando.
function indicarFuera(c,j,x,y,w,h,tacto,vertical,color){
  const dx=x-w*.5,dy=y-h*.5;
  const margenSuperior=Math.min(h*.26,78);
  const margenInferior=tacto?Math.min(h*.29,vertical?173:118):Math.min(h*.24,77);
  const tx=(w*.5-24)/Math.max(.01,Math.abs(dx));
  const ty=(h*.5-(dy<0?margenSuperior:margenInferior))/Math.max(.01,Math.abs(dy));
  const u=Math.min(tx,ty),px=Math.round(w*.5+dx*u),py=Math.round(h*.5+dy*u);
  c.save();c.translate(px,py);
  c.lineWidth=1.8;ovalo(c,0,0,11,11,tinta,color);
  letra(c,j.numero,0,0,12,color);
  c.rotate(Math.atan2(dy,dx));c.beginPath();
  c.moveTo(14,-5);c.lineTo(21,0);c.lineTo(14,5);c.closePath();
  c.fillStyle=color;c.fill();c.restore();
}
function escudo(c,eq,x,y,vertical){
  // Escudos de cancha propios en forma de banderín escalonado.
  const e=EQUIPOS[eq]; c.save();c.translate(x,y);if(vertical)c.rotate(Math.PI/2);c.globalAlpha=.36;
  const r=(x,y,w,h,c1)=>caja(c,x,y,w,h,c1);
  r(-3,-2.4,6,3.5,tinta);r(-2.5,1.1,5,.6,tinta);r(-1.7,1.7,3.4,.6,tinta);r(-.8,2.3,1.6,.6,tinta);
  r(-2.8,-2.2,5.6,3.12,e.camiseta);r(-2.2,.9,4.4,.55,e.camiseta);r(-1.4,1.4,2.8,.6,e.camiseta);r(-.6,2,1.2,.45,e.camiseta);
  r(-1,-2.2,2,4.2,e.detalle);r(-.6,2,1.2,.45,e.detalle);
  r(-3.3,-1,6.6,1.8,tinta);c.scale(.05,.05);
  letra(c,e.corto,0,-1,31);c.restore();
}
function prepararFondo(fondo,tiempo,patros,escala,sede,vertical,campo,look){
  const {arco:ARCO,area:AREA,circulo,meta,penal}=campo;
  const L=campo.largo/2,W=campo.ancho/2,A=ARCO.ancho/2;
  const c=fondo.getContext('2d',{alpha:false}),an=L+10,al=W+10;
  fondo.width=2*an*escala;fondo.height=2*al*escala;
  c.setTransform(escala,0,0,escala,an*escala,al*escala);
  const tonos={verde:['#0b7146','#188c54'],seco:['#8c8e44','#a0a554'],humedo:['#137268','#178479']};
  const [, ,borde]=colores[tiempo]||colores.Despejado;
  const [oscuro,claro]=tonos[look?.pasto]||colores[tiempo]||colores.Despejado;
  const r=(x,y,w,h,t)=>caja(c,x,y,w,h,t);
  let sem=91247;
  const azar=()=>((sem=(Math.imul(sem,1664525)+1013904223)>>>0)/4294967296);
  r(-an,-al,2*an,2*al,tinta);
  // Graderías, pasillos y vallas. La semilla se mantiene al cambiar el clima.
  for(let lado=0;lado<4;lado++){
    c.save();c.rotate(lado*Math.PI/2);
    const u=lado%2?W:L,v=lado%2?L:W;
    const hinchas=['#d73340','#efe8cc','#243658','#384765','#8c1f41',EQUIPOS[sede===1?1:0].camiseta];
    if(look?.gradas)hinchas[0]=hinchas[2]=hinchas[4]=look.gradas;
    for(let fila=0;fila<8;fila++){
      const z=-v-4.15-fila*.78;
      r(-u-10,z+.53,2*u+20,.09,'#415064');
      for(let x=-u-9;x<u+10;x+=.62){
        if(Math.floor(x+50)%10===0||azar()<.09)continue;
        r(x,z,.43,.49,hinchas[Math.floor(azar()*hinchas.length)]);
        r(x+.08,z-.21,.27,.25,azar()<.6?'#e8ae82':'#9d6041');
        r(x+.05,z-.28,.34,.12,'#202136');
      }
    }
    // Contraorientar cada panel para que las cuatro bandas se lean de frente,
    // incluso en vertical. Los costados cortos usan carteles más anchos.
    const giro=(vertical?1:0)-lado, costado=giro%2!==0;
    const fondoPanel=costado?2.65:1.45;
    const cant=Math.max(1,patros.length)*Math.max(1,Math.round(2*u/(Math.max(1,patros.length)*(costado?4.7:9))));
    const paso=2*u/cant;
    r(-u,-v-2.1-fondoPanel,2*u,fondoPanel,'#182840');
    for(let i=0;i<cant;i++){
      const p=patros[i%patros.length],cx=-u+paso*(i+.5),cy=-v-2.1-fondoPanel*.5;
      const w=costado?fondoPanel:paso,h=costado?paso:fondoPanel;
      c.save();c.translate(cx,cy);c.rotate(giro*Math.PI/2);
      r(-w*.5+.06,-h*.5+.06,w-.12,h-.12,p?.img?p.fondo:'#ad1232');
      if(p?.img){
        const k=Math.min((w-.26)/p.img.width,(h-.26)/p.img.height);
        c.drawImage(p.img,-p.img.width*k/2,-p.img.height*k/2,p.img.width*k,p.img.height*k);
      }else{
        const nombre=p?.nombre||'LEYENDA 7';
        const k=Math.min(.04,(w-.24)/(nombre.length*10));
        c.scale(k,k);letra(c,nombre,0,0,16);
      }
      c.restore();
    }
    c.restore();
  }
  r(-L-2.12,-W-2.12,2*L+4.24,2*W+4.24,borde);
  const franjas=L>40?26:18,ancho=(2*L+4)/franjas;
  for(let i=0;i<franjas;i++)r(-L-2+i*ancho,-W-2,ancho+.01,2*W+4,i%2?oscuro:claro);
  const briznas=6*campo.largo*campo.ancho;
  for(let i=0;i<briznas;i++)r(azar()*(2*L+4)-L-2,azar()*(2*W+4)-W-2,.09,.06,i%2?'#f4ffaa14':'#0825281b');
  for(const lado of [-1,1])escudo(c,lado===1?1:0,lado*(circulo+4),vertical?5:7,vertical);
  const grad=c.createLinearGradient(0,-W,0,W);
  grad.addColorStop(0,'#06193350');grad.addColorStop(.5,'#00ffcc08');grad.addColorStop(1,'#03183737');
  r(-L-2,-W-2,2*L+4,2*W+4,grad);
  const t='#edfff4ed';
  c.strokeStyle=t;c.lineWidth=.14;
  c.strokeRect(-L,-W,2*L,2*W);r(-.07,-W,.14,2*W,t);
  ovalo(c,0,0,circulo,circulo,null,t);ovalo(c,0,0,.2,.2,t);
  for(const lado of [-1,1]){
    c.save();c.translate(lado*L,0);c.scale(-lado,1);
    c.strokeStyle=t;c.lineWidth=.14;
    c.strokeRect(0,-AREA.ancho/2,AREA.largo,AREA.ancho);
    c.strokeRect(0,-A-meta,meta,2*(A+meta));
    ovalo(c,penal,0,.17,.17,t);
    const ang=Math.acos((AREA.largo-penal)/circulo);
    c.beginPath();c.arc(penal,0,circulo,-ang,ang);c.stroke();
    for(const z of [-W,W]){
      c.beginPath();c.arc(0,z,1,z<0?0:-Math.PI/2,z<0?Math.PI/2:0);c.stroke();
      r(-.08,z-1.32,.09,1.32,blanco);r(0,z-1.35,.55,.32,oro);
    }
    r(-ARCO.fondo,-A,ARCO.fondo,2*A,'#08152dc0');
    r(-ARCO.fondo-.27,-A-.32,ARCO.fondo+.27,2*A,'#bfddd43f');
    for(let x=0;x<=ARCO.fondo+.15;x+=.3)r(-x,-A-.3,.046,A*2,'#deeceab8');
    for(let z=-A-.3;z<A;z+=.31)r(-ARCO.fondo-.15,z,ARCO.fondo+.2,.05,'#deeceace');
    c.strokeStyle=blanco;c.lineWidth=.15;c.strokeRect(-ARCO.fondo-.22,-A-.34,ARCO.fondo+.28,2*A);
    c.restore();
  }
}

export function crearArcade(c,patros){
  const fondo=document.createElement('canvas'),sprite=crearSprites();
  const escala=27,lista=[],fases=new WeakMap();
  const reducir=matchMedia('(prefers-reduced-motion: reduce)');
  let ultimoEstilo,anterior,ultimoClima,ultimoGiro,ultimaSede,logos=-1,local,visita;
  let cx=0,cy=0,ultima=-1,zoom=1,repeticion,clima;
  // Solo vuelve a generar la capa estática cuando cambian sus datos.
  // El reloj, el desplazamiento y el zoom no modifican este lienzo.
  function render(p,w,h,ratio,vertical,rep) {
    clima??=document.querySelector('#ambiente select');
    const campo=p.campo||CANCHA7,L=campo.largo/2,W=campo.ancho/2,A=campo.arco.ancho/2;
    const once=campo.largo>CANCHA7.largo;
    const tiempo=clima?.value||'Despejado';
    const per=EQUIPOS[0],riv=EQUIPOS[1];
    let cargados=0;
    for(const p of patros)if(p.img)cargados++;
    if(campo!==anterior || ultimoGiro!==vertical)ultima=-1;
    if(p.estiloPlano!==ultimoEstilo||campo!==anterior||tiempo!==ultimoClima||vertical!==ultimoGiro||p.sede!==ultimaSede||
       cargados!==logos||local?.corto!==per.corto||local.camiseta!==per.camiseta||local.detalle!==per.detalle||
       visita?.corto!==riv.corto||visita.camiseta!==riv.camiseta||visita.detalle!==riv.detalle){
      anterior=campo;ultimoClima=tiempo;ultimoGiro=vertical;ultimaSede=p.sede;
      local={...per};visita={...riv};logos=cargados;
      ultimoEstilo=p.estiloPlano;
      prepararFondo(fondo,tiempo,patros,escala,p.sede,vertical,campo,ultimoEstilo);
    }
    const t=rep?p.instanteRepeticion??p.t:p.t;
    const gol=p.estado==='gol'&&!rep&&p.festejo,seg=gol?t-p.tGol:0;
    const bal=p.balon3d.position,fig=gol?.figura;
    const tacto=document.body.classList.contains('conTacto');
    const dt=lim(t-ultima,0,.18),corte=ultima<0||t<ultima||t-ultima>.4||repeticion!==rep;
    repeticion=rep;ultima=t;
    const ancho=vertical?h:w,alto=vertical?w:h;
    const tamBase=once?Math.max(ancho/68,alto/48,Math.min(ancho/52,alto/29)):
      Math.max(ancho/54,alto/35,Math.min(ancho/40,alto/23));
    const salto=gol&&!reducir.matches?lim((seg-.74)*1.65,0,1):0;
    const foco=gol?salto:0;
    const fijo=p.fijo&&p.activo&&!p.autopiloto&&!rep&&!gol;
    const distancia=fijo?Math.hypot(p.activo.p.x-bal.x,p.activo.p.z-bal.z):0;
    const ampliar=once&&p.zoomAuto!==false?lim((distancia-10)/70,0,.22):0;
    const jugada=rep||gol?0:zoomDeJugada(p,campo);
    // En control individual interesa ver al jugador y al balón a la vez.
    const ajuste=ampliar>0?Math.min(-ampliar,jugada):jugada;
    const meta=reducir.matches?1:1+foco*(once?1.10:.82)+ajuste;
    const rapidez=gol?5:meta<zoom?5.4:3;
    zoom=corte||reducir.matches?meta:zoom+(meta-zoom)*(1-Math.exp(-dt*rapidez));
    const u=tamBase*zoom,v=u*(vertical?.89:.79);
    const kx=vertical?v:u,ky=vertical?u:v;
    const X=(x,z)=>vertical?z:x,Y=(x,z)=>vertical?-x:z;
    const limiteX=Math.max(0,(vertical?W:L)-w/(2*kx)+5.1);
    const limiteY=Math.max(0,(vertical?L:W)-h/(2*ky)+(tacto?7:5));
    let bx=bal.x,bz=bal.z;
    if(fig){bx+=(fig.p.x-bx)*foco;bz+=(fig.p.z-bz)*foco}
    else if(!rep){
      const dueno=p.balon.dueno,vel=dueno?.v||p.balon.v;
      // Atenuar el vaivén de cada toque de conducción sin desplazar el balón.
      if(dueno){bx+=(dueno.p.x-bx)*.56;bz+=(dueno.p.z-bz)*.56}
      bx+=lim(vel.x*.22,-4,4);bz+=lim(vel.z*.18,-2.5,2.5);
      // Dar espacio al arco y al portero sin mover el punto de disparo.
      if(p.estado==='reanudar'&&p.reanuda?.tipo==='penal'){
        bx=(bal.x+Math.sign(bal.x)*L)*.5;
        bz=0;
      }else if(zoom>1&&!fijo){
        const k=Math.min(.30,(zoom-1)*1.5);
        bx+=(Math.sign(bx)*L-bx)*k;
        bz*=1-k;
      }
      if(fijo){
        const maxX=ancho*.27/u,maxZ=alto*.25/v;
        bx+=lim((p.activo.p.x-bx)*.42,-maxX,maxX);bz+=lim((p.activo.p.z-bz)*.42,-maxZ,maxZ);
      }
    }
    const tx=lim(X(bx,bz),-limiteX,limiteX),ty=lim(Y(bx,bz)+(vertical?1.75:0)-foco*1.35,-limiteY,limiteY);
    const f=corte?1:1-Math.exp(-dt*(rep?12:6.6));
    cx+=(tx-cx)*f;cy+=(ty-cy)*f;
    // Proteger el balón durante contraataques y cambios de orientación.
    if(!gol){
      cx=lim(cx,X(bal.x,bal.z)-w*.38/kx,X(bal.x,bal.z)+w*.38/kx);
      const suelo=Y(bal.x,bal.z);
      // Reservar aire para las parábolas altas, incluso en un móvil apaisado.
      const vuelo=Math.min(h*.61,Math.max(0,bal.y-.11)*u*.68);
      cy=lim(cy,suelo-h*.31/ky,suelo+(h*.31-vuelo)/ky);
    }
    const ox=Math.round(w*.5-cx*kx),oy=Math.round(h*.5-cy*ky);
    // El ratón apunta en píxeles CSS independientemente del tamaño del búfer.
    const plano=p.planoPantalla??={};
    plano.ox=ox;plano.oy=oy;plano.kx=kx;plano.ky=ky;plano.vertical=vertical;
    const px=b=>Math.round(ox+X(b.x,b.z)*kx),py=b=>Math.round(oy+Y(b.x,b.z)*ky);
    c.setTransform(ratio,0,0,ratio,0,0);
    c.save();c.translate(ox,oy);
    if(vertical)c.rotate(-Math.PI/2);
    c.imageSmoothingEnabled=true;
    // Procesar solo la región visible. El fondo se guarda a 27 píxeles por
    // metro en ambos formatos, y las figuras se dibujan en resolución nativa.
    const origenX=vertical?h-oy:ox,origenY=vertical?ox:oy;
    const sx=(L+10-origenX/u)*escala,sy=(W+10-origenY/v)*escala;
    const sw=ancho*escala/u,sh=alto*escala/v;
    if(sx<0||sy<0||sx+sw>fondo.width||sy+sh>fondo.height)caja(c,-origenX,-origenY,ancho,alto,tinta);
    c.drawImage(fondo,sx,sy,sw,sh,-origenX,-origenY,ancho,alto);
    c.restore();
    const altoJ=Math.round(lim(u*1.94,vertical?32:29,112));
    const receptor=!gol&&!rep&&p.activo&&p.balon.dueno===p.activo&&!p.activo.accion&&!p.autopiloto
       ?p.sugeridoRaton||p.mejorCompanero(p.activo,p.mando.dir):null;
    const xB=px(bal),yB=py(bal);
    const penal=!rep&&p.estado==='reanudar'&&p.reanuda.tipo==='penal'?p.reanuda:null;
    if(penal && p.manejado(penal.sacador)){
      const mando=penal.equipo===p.usuario?p.mando:p.segundo;
      const destino={x:penal.sacador.ataca*L,z:(mando.lateral??lim(mando.dir.z*1.2,-1,1))*(A-.4)};
      const tx=px(destino),ty=py(destino);
      c.save();c.strokeStyle=blanco;c.setLineDash([5,8]);c.lineWidth=1.7;
      c.beginPath();c.moveTo(xB,yB);c.lineTo(tx,ty);c.stroke();c.restore();
      c.lineWidth=2;ovalo(c,tx,ty,10,10,'#14213d59',oro);
      caja(c,tx-1,ty-13,2,26,oro);caja(c,tx-13,ty-1,26,2,oro);
    }
    lista.length=0;
    let fuera1,fuera2;
    for(const j of p.todos){
      if(!j.cuerpo.raiz.visible||j.expulsado)continue;
      const pos=j.cuerpo.raiz.position,x=px(pos),y=py(pos);
      const activo=gol||rep||p.autopiloto||p.estado==='final'?null:j===p.activo?'#fff799':p.dosLocal&&j===p.activo2?'#68eaff':null;
      if(!activo&&(x< -altoJ||x>w+altoJ||y<-8||y>h+altoJ*1.4))continue;
      let ficha=fases.get(j);
      if(!ficha){
        ficha={j,x,y,activo,estado:{}};
        fases.set(j,ficha);
      }
      ficha.x=x;ficha.y=y;ficha.activo=activo;
      if(activo&&(x<10||x>w-10||y<altoJ*.55||y>h+altoJ*.4)){
        if(j===p.activo)fuera1=ficha;else fuera2=ficha;
        continue;
      }
      const radio=altoJ*.31;
      ovalo(c,x+radio*.19,y,radio*.98,radio*.29,'#05172c69');
      if(activo){
        c.lineWidth=Math.max(1.6,radio*.16);
        ovalo(c,x,y,radio*1.14,radio*.52,'#edfb631c',activo);
      }
      lista.push(ficha);
    }
    lista.sort((a,b)=>a.y-b.y);
    c.imageSmoothingEnabled=false;
    for(const {j,x,y,activo,estado} of lista){
      const r=j.cuerpo.raiz;
      const eq=EQUIPOS[j.equipo],kit=j.arquero?eq.arquero:eq;
      const vx=Math.sin(r.rotation.y),vz=Math.cos(r.rotation.y);
      let cara=X(vx,vz);
      if(Math.abs(cara)<.13)cara=estado.cara||j.ataca;
      cara=Math.sign(cara);
      const a=j.accion,vel=Math.hypot(j.v.x,j.v.z);
      const gesto=gol?(p.equipoGol===j.equipo?'gol':'triste'):rep?(j.pose2D?.gesto||'normal'):
        a?.tipo==='patada'?'tiro':a?.tipo==='barrida'||a?.tipo==='estirada'?a.tipo:
        j.fintaHasta>p.t?'finta':'normal';
      const fase=gol?Math.max(0,seg-(j===fig?0:j.i*.04))%1.12/1.12:rep?j.pose2D?.fase||0:
        gesto==='finta'?1-(j.fintaHasta-p.t)/.34:a?lim(a.t/(a.tipo==='patada'?a.contacto+.42:.8),0,1):0;
      estado.cara=cara;estado.espalda=Y(vx,vz)<-.35&&!gol;
      estado.camiseta=kit.camiseta;estado.pantalon=kit.short;estado.detalle=eq.detalle;
      estado.peru=j.equipo===0&&!j.arquero;estado.gesto=gesto;estado.fase=fase;
      const firma=j.cuerpo.firma;
      if(gesto==='gol'&&p.talentos?.dupla(j)){
        estado.gesto='dupla';estado.fase=seg%1.12/1.12;
      }else if(firma&&gesto==='gol'&&firma.gol!=='clasica'){
        estado.gesto=firma.gol;estado.fase=(fase*firma.ritmo)%1;
      }else if(firma&&gesto==='finta'&&firma.finta!=='clasica'){
        estado.gesto=firma.finta;estado.fase=Math.min(1,fase*firma.ritmo);
      }
      estado.paso=rep?j.pose2D?.paso||0:j.zancada;
      estado.corre=rep?j.pose2D?.corre||0:lim(vel/6,0,1);estado.tiempo=t;
      const pie=y-Math.round((r.position.y||0)*u);
      sprite(c,j,x,pie,altoJ,estado);
      const carga=j===p.activo?p.carga:p.dosLocal&&j===p.activo2?p.carga2:null;
      const techo=Math.round(pie-altoJ-5);
      if(activo){
        const nombre=j.apodo||eq.corto;
        const etiqueta=j.numero+' '+nombre.toUpperCase().slice(0,11),sz=Math.round(lim(altoJ*.26,10,16));
        const ancho=etiqueta.length*sz*.61+12,xx=lim(x,ancho/2+4,w-ancho/2-4);
        const yy=Math.max(techo-20,16);
        caja(c,xx-ancho*.5,yy-sz*.72,ancho,sz*1.45,tinta);
        caja(c,xx-ancho*.5,yy-sz*.72,3,sz*1.45,activo);
        letra(c,etiqueta,xx,yy,sz);
        if(carga==null){
          for(let n=0;n<4;n++)caja(c,x-6+n*1.5,techo-8+n*2,12-n*3,2,activo);
        }else{
          const ancho=lim(altoJ*1.2,42,72);
          caja(c,x-ancho/2-2,techo-10,ancho+4,10,tinta);
          caja(c,x-ancho/2,techo-8,ancho,6,'#59606b');
          caja(c,x-ancho/2,techo-8,ancho*carga,6,carga>.86?'#ff5835':oro);
        }
      }else if(j===receptor){
        c.save();c.translate(x,techo-6);c.rotate(Math.PI/4);
        caja(c,-5,-5,10,10,oro);caja(c,-2.6,-2.6,5.2,5.2,tinta);c.restore();
      }
    }
    const radio=Math.round(lim(u*.213,4.5,13));
    if(p.balon3d.visible!==false){
      const elev=Math.max(0,bal.y-.11),by=yB-Math.round(elev*u*.68)-radio*.65;
      ovalo(c,xB,yB+1,radio*1.17,radio*.5,'#08172589');
      if(elev>.65){
        c.lineWidth=1.4;ovalo(c,xB,yB,radio*1.7,radio*.83,null,'#fff9');
        caja(c,xB-1,by,1.6,yB-by,'#fff5');
      }
      c.lineWidth=1.7;ovalo(c,xB,by,radio,radio,blanco,tinta);
      ovalo(c,xB,by,radio*.36,radio*.36,tinta);
      for(let i=0;i<5;i++){
        const a=i*TAU/5+(xB+yB)/radio*.4;
        ovalo(c,xB+Math.cos(a)*radio*.8,by+Math.sin(a)*radio*.8,radio*.2,radio*.22,tinta);
      }
    }
    if(tiempo==='Lluvia'&&!reducir.matches){
      c.strokeStyle='#dbf5ff70';c.lineWidth=1.2;c.beginPath();
      for(let i=0;i<w*h/5400;i++){
        const x=(i*43.25+t*124)%w,y=(i*79.72+t*520)%h;
        c.moveTo(x,y);c.lineTo(x-3,y-11);
      }
      c.stroke();
    }
    if(fuera1)indicarFuera(c,fuera1.j,fuera1.x,fuera1.y,w,h,tacto,vertical,fuera1.activo);
    if(fuera2)indicarFuera(c,fuera2.j,fuera2.x,fuera2.y,w,h,tacto,vertical,fuera2.activo);
    c.imageSmoothingEnabled=true;
  }
  return {render,reiniciar(){ultima=-1;zoom=1}};
}
