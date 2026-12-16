// Carrera local. Se guardan números, texto acotado y trazos. Nunca se carga HTML de un archivo.
const terceros = [
  [['Callao Norte','CAL'],['Barranco','BAR'],['Rímac','RIM'],['Costa Sur','SUR'],['Breña','BRE']],
  [['Miraflores','MIR'],['Real Chorrillos','CHO'],['Ate','ATE'],['Los Olivos','OLI'],['Magdalena','MAG']],
  [['Pacífico','PAC'],['Sol de Lima','SOL'],['La Victoria','VIC'],['Lince','LIN'],['San Miguel','MIG']]
];
const roles=['Defensa','Medio','Ataque'];
const tecnicas=['Recuperación','Distribución','Definición'];
const mercado=[
  ['Nico Mora',0,12],['Teo Alba',1,12],['Leo Luz',2,12],
  ['R. Laguna',0,20],['P. Acosta',1,20],['I. Paredes',2,20],
  ['A. Pardo',0,28],['F. Salinas',1,28],['J. Ríos',2,28]
];
const estadios=['Campo de barrio','Tribuna costera','Estadio del Sol'];
const fondos=['#bf1134','#ffffff','#101c31','#ffce55'];
const perfiles=['manager','leyenda'];
const clave=modo=>'leyenda7.carrera.v1.'+modo;
const limite=(x,min,max)=>Math.max(min,Math.min(max,x));
const suma=a=>a.reduce((x,y)=>x+y,0);
const etapas=['Cuartos','Semifinal','Final'];
const sudamerica=[
  ['Sol de Quito','QUI','Ecuador'],['Bahía Sur','BHS','Brasil'],['Puerto Plata','PLA','Argentina'],
  ['Sport Valpo','VAL','Chile'],['Real de Cali','CAL','Colombia'],['Once Paceño','PAC','Bolivia'],['Atlético Este','ATE','Uruguay']
];
// Los otros cruces quedan determinados por la edición. Reabrir la carrera no cambia el cuadro.
function llave(d){
  const sorteo=sudamerica.map((_,i)=>sudamerica[(i+d.copas-1)%7]);
  const cruce=(i,j)=>sorteo[(d.copas+i)%2?i:j];
  const semi=cruce(1,2),a=cruce(3,4),b=cruce(5,6);
  return [sorteo[0],semi,d.copas%2?a:b];
}
const rival=d=>d.ronda?llave(d)[d.ronda-1]:terceros[d.div-1][d.fecha];
const sello=d=>[d.modo,d.temporada,d.fecha,d.ronda,d.desempates].join('.');
const juveniles=d=>Math.floor(d.xpCantera/100);
// La identidad de cada juvenil sigue su puesto de plantilla aunque cambie de dorsal.
const escuela=[
  ['I. Soto',1,0],['M. Vera',4,1],['J. Tello',2,0],['E. Luna',3,1],['A. Roca',5,1]
];
// XP, quites, pases, remates y goles acumulados por cada jugador promovido.
const fichasNuevas=()=>escuela.map(()=>[0,0,0,0,0]);
function plantel(d){
  const lista=Array(7).fill(null);
  if(d.modo==='manager')escuela.slice(0,juveniles(d)).forEach(([nombre,i,rol],k)=>{
    const nivel=1+Math.floor(d.fichas[k][0]/50);
    lista[i]={nombre,rol:roles[rol],nivel,bono:(nivel-1)*.005};
  });
  return lista;
}
function seguimiento(eventos,enTemporada){
  let actual=null;
  const limpiar=()=>{if(actual)actual.acciones=fichasNuevas()};
  eventos?.on('inicio',({trasGol})=>{if(!trasGol)limpiar()});
  ['quite','pase','tiro','gol'].forEach((tipo,columna)=>eventos?.on(tipo,evento=>{
    if(!actual||!enTemporada())return;
    const j=evento.j||evento.de||evento.autor;
    if(j?.equipo!==0||!actual.canteranos[j.i]||(tipo==='gol'&&evento.equipo!==0))return;
    const k=escuela.findIndex(([,i])=>i===j.i);
    if(k>=0)actual.acciones[k][columna+1]++;
  }));
  return {
    iniciar(op){actual=op?.modo==='manager'?op:null;limpiar()},
    cerrar(op){const jugadas=actual===op?op.acciones:null;actual=null;return jugadas}
  };
}
function desarrollar(d,jugadas){
  if(!jugadas)return;
  // Las promociones de esta fecha debutan recién en el siguiente partido.
  for(let k=0;k<juveniles(d);k++){
    const ficha=d.fichas[k], [,q,p,r,g]=jugadas[k],defensa=escuela[k][2]===0;
    const xp=q*(defensa?9:5)+p*(defensa?2:4)+r*4+g*12;
    ficha[0]=Math.min(250,ficha[0]+Math.min(45,xp));
    for(let n=1;n<=4;n++)ficha[n]=Math.min(10000000,ficha[n]+jugadas[k][n]);
  }
}
const xpNivel=d=>Math.floor(d.xp/100);
const saldo=d=>xpNivel(d)-suma(d.entreno);
const colorOK=c=>typeof c==='string' && /^#[\da-f]{6}$/i.test(c);
const textoOK=(t,max)=>typeof t==='string' && t.trim().length>0 && t.length<=max && /^[\p{L}\p{M}\d .’'-]+$/u.test(t);
function luz(c) {
  const rgb=c.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255)
    .map(y=>y<=.04045?y/12.92:((y+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contraste(a,b) {
  const x=luz(a)+.05,y=luz(b)+.05;
  return Math.max(x,y)/Math.min(x,y);
}
function inicio(modo){
  return {version:1,modo,nombre:'Barrio 7',torneo:'Copa de Barrio',corto:'BAR',jugador:'MARK',numero:7,camiseta:'#bf1134',detalle:'#ffffff',
    dibujo:[],temporada:1,fecha:0,div:3,tabla:Array.from({length:6},()=>[0,0,0]),
    creditos:24,estadio:0,cantera:0,xp:0,entreno:[0,0,0],equipo:[],otros:[],debil:0,
    bajas:[2,0,1,2,1],copas:0,ultimo:'',ronda:0,desempates:0,internacionales:0,xpCantera:0,fichas:fichasNuevas()};
}
function validar(d,modo){
  const error=()=>{throw Error('El archivo no corresponde a esta carrera o contiene datos inválidos.')};
  const entero=(n,m=1e7)=>Number.isInteger(n)&&n>=0&&n<=m;
  const vector=(a,n,m)=>Array.isArray(a)&&a.length===n&&a.every(v=>entero(v,m));
  // Migración de las carreras locales del primer formato. Conservar tabla, compras y edición del club.
  d={ronda:0,desempates:0,internacionales:0,xpCantera:0,torneo:'Copa de Barrio',fichas:fichasNuevas(),...d};
  if(!perfiles.includes(modo)||!d||d.version!==1||d.modo!==modo||
    (d.torneo!==undefined&&!textoOK(d.torneo,22))||!textoOK(d.nombre,20)||!textoOK(d.jugador,12)||typeof d.corto!=='string'||!/^[A-Z]{2,3}$/.test(d.corto)||
    !entero(d.numero,99)||!d.numero||!colorOK(d.camiseta)||!colorOK(d.detalle)||contraste(d.camiseta,d.detalle)<3||
    !entero(d.div,3)||!d.div||!entero(d.temporada)||!d.temporada||!entero(d.fecha,4)||
    !entero(d.creditos)||!entero(d.cantera,2)||!entero(d.estadio,2)||!entero(d.xp)||!entero(d.copas)||
    !entero(d.ronda,3)||!entero(d.desempates)||!entero(d.internacionales,d.copas)||!entero(d.xpCantera,500)||
    !Array.isArray(d.fichas)||d.fichas.length!==5||!d.fichas.every(f=>vector(f,5,1e7)&&f[0]<=250)||
    (d.ronda>0&&(d.div!==1||!d.copas||d.fecha!==0||d.internacionales>=d.copas))||(!d.ronda&&d.desempates>0)||
    !vector(d.entreno,3,5)||saldo(d)<0||!entero(d.debil,2)||!vector(d.bajas,5,2)||
    !Array.isArray(d.tabla)||d.tabla.length!==6||!d.tabla.every(t=>vector(t,3,1e6)&&t[0]<=3*d.fecha)||
    !Array.isArray(d.dibujo)||d.dibujo.length>80||!d.dibujo.every(t=>Array.isArray(t)&&t.length>=4&&t.length<=1804&&t.length%2===0&&
      colorOK(t[0])&&entero(t[1],30)&&t[1]>0&&t.slice(2).every(v=>entero(v,270)))||
    !Array.isArray(d.equipo)||d.equipo.length>9||!d.equipo.every(i=>entero(i,8))||
    !Array.isArray(d.otros)||d.otros.length>9||!d.otros.every(t=>vector(t,2,8)&&t[1]<5)||
    typeof d.ultimo!=='string'||d.ultimo.length>200)error();
  const ids=d.equipo.concat(d.otros.map(t=>t[0]));
  if(new Set(ids).size!==ids.length)error();
  const seguro=inicio(modo);
  for(const k of Object.keys(seguro))seguro[k]=d[k];
  return seguro;
}
function opciones(d){
  const refuerzos=d.equipo.map(i=>mercado[i]);
  const bonus=d.modo==='manager'?d.cantera*.015+juveniles(d)*.006+suma(refuerzos.map(r=>r[2]/1000)):suma(d.entreno)*.01;
  const contrarios=d.otros.filter(t=>t[1]===d.fecha).map(t=>mercado[t[0]][2]/1000);
  return {modo:d.modo,canteranos:plantel(d),nombre:d.nombre,corto:d.corto,camiseta:d.camiseta,detalle:d.detalle,
    jugador:d.jugador,numero:d.numero,bono:Math.min(.15,bonus),estadio:d.estadio,
    torneo:d.ronda?'Copa del Sur · '+etapas[d.ronda-1]:(d.torneo||'Copa de Barrio')+' · División '+d.div+' · Fecha '+(d.fecha+1)+'/5',
    rival:rival(d)[0],rivalCorto:rival(d)[1],
    bonoRival:d.ronda?.055+.015*d.ronda:Math.min(.1,(3-d.div)*.025+suma(contrarios)),jornada:sello(d)};
}
function orden(d){
  const dif=t=>t[1]-t[2];
  return d.tabla.map((_,i)=>i).sort((a,b)=>{
    const x=d.tabla[a],y=d.tabla[b];
    return y[0]-x[0]||dif(y)-dif(x)||y[1]-x[1]||a-b;
  });
}
function libres(d){
  return mercado.map((_,i)=>i).filter(i=>!d.equipo.includes(i)&&!d.otros.some(t=>t[0]===i));
}
function gastar(d,accion,n){
  if(!Number.isInteger(n))return false;
  if(accion==='entrenar'&&d.modo==='leyenda'&&d.entreno[n]<5&&saldo(d)>0){
    d.entreno[n]++;return true;
  }
  if(d.modo!=='manager')return false;
  if(accion==='fichar'&&libres(d).includes(n)&&d.creditos>=mercado[n][2]){
    d.equipo.push(n);d.creditos-=mercado[n][2];return true;
  }
  if(['cantera','estadio'].includes(accion)&&n===d[accion]&&n<2&&d.creditos>=20+n*12){
    d.creditos-=20+n*12;d[accion]++;return true;
  }
  return false;
}
// Los goles de toda la liga pesan junto a la última jornada. Las líneas que
// ya tienen un fichaje bajan en prioridad según el nivel de ese refuerzo.
function reforzar(d,club){
  const [,favor,contra]=d.tabla[club+1],partidos=d.fecha+1;
  const faltas=[contra/partidos,1,Math.max(0,2-favor/partidos)];
  faltas[d.bajas[club]]+=1;
  for(const [id,c] of d.otros)if(c===club)faltas[mercado[id][1]]-=mercado[id][2]/8;
  const oferta=libres(d).sort((a,b)=>faltas[mercado[b][1]]-faltas[mercado[a][1]]||mercado[a][2]-mercado[b][2]);
  if(oferta.length)d.otros.push([oferta[0],club]);
}
function resolver(d,goles,datos={},jugadas=null){
  const [a,b]=goles;
  const puntos=(x,y)=>x>y?3:x===y?1:0;
  function anotar(i,j,x,y){
    const ti=d.tabla[i],tj=d.tabla[j];
    ti[0]+=puntos(x,y);tj[0]+=puntos(y,x);
    ti[1]+=x;ti[2]+=y;tj[1]+=y;tj[2]+=x;
    if(i)d.bajas[i-1]=x===0?2:y>=2?0:1;
    if(j)d.bajas[j-1]=y===0?2:x>=2?0:1;
  }
  const dato=(k,i=0)=>limite(Math.round(Number(datos?.[k]?.[i])||0),0,1000);
  if(!d.ronda)anotar(0,d.fecha+1,a,b);
  // Rueda de cinco fechas. Los dos cruces restantes no reutilizan rivales.
  for(let k=1;!d.ronda&&k<=2;k++){
    const i=(d.fecha+k)%5,j=(d.fecha+5-k)%5;
    const tantos=t=>(d.temporada*17+t*13+d.fecha*7)%3+Number(d.otros.some(r=>r[1]===t));
    anotar(i+1,j+1,tantos(i),tantos(j));
  }
  const forma=[dato('Quites')*2-b*4,dato('Pases'),dato('Remates')+a*3];
  d.debil=forma.indexOf(Math.min(...forma));
  const pts=puntos(a,b);
  let frase='';
  if(d.ronda&&a===b){
    d.desempates++;
    const frase='Empate · Desempate en '+etapas[d.ronda-1].toLowerCase();
    d.ultimo=a+'–'+b+' · '+frase;
    return frase;
  }
  const premio=d.ronda&&a>b?d.ronda*10:0;
  if(d.modo==='manager'){
    const ingresos=8+pts*3+4*d.estadio+2*d.cantera+premio;
    d.creditos+=ingresos;
    frase='+'+ingresos+' créditos';
    desarrollar(d,jugadas);
    if(d.cantera&&d.xpCantera<500){
      const actual=juveniles(d);
      const acciones=dato('Pases')+2*dato('Quites')+3*dato('Remates')+2*dato('Atajadas')+4*a;
      const puntos=Math.min(500-d.xpCantera,5*d.cantera+Math.min(35,acciones)+pts*3);
      d.xpCantera+=puntos;
      frase+=juveniles(d)>actual?' · ¡Sube un juvenil!':' · Cantera +'+puntos+' XP';
    }
    if(!d.ronda&&d.fecha<4){
      reforzar(d,d.fecha+1);
      // La ventana de mitad de temporada también alcanza a quienes ya jugaron.
      if(d.fecha===2)reforzar(d,0);
    }
  }else{
    const xp=45+pts*10+premio+Math.min(60,a*10+dato('Pases')+dato('Remates')*3+dato('Quites')*2+dato('Atajadas')*2);
    const nivel=xpNivel(d);d.xp+=xp;
    frase='+'+xp+' XP'+(xpNivel(d)>nivel?' · Nivel '+(xpNivel(d)+1):'');
  }
  if(d.ronda){
    d.desempates=0;
    if(a<b){d.ronda=0;frase+=' · Fin de copa. Vuelves a primera.';}
    else if(d.ronda===3){d.internacionales++;d.ronda=0;frase+=' · ¡Ganaste la Copa del Sur!';}
    else{d.ronda++;frase+=' · A la '+etapas[d.ronda-1].toLowerCase();}
    d.ultimo=a+'–'+b+' · '+frase;
    return frase;
  }
  d.fecha++;
  if(d.fecha===5){
    const puesto=orden(d).indexOf(0)+1,div=d.div;
    if(puesto<=2&&div>1){d.div--;frase+=' · Ascenso a división '+d.div;}
    else if(puesto===1){d.copas++;d.ronda=1;frase+=' · ¡Campeón de primera! A la Copa del Sur.';}
    else if(puesto>=5&&div<3){d.div++;frase+=' · Descenso a división '+d.div;}
    else frase+=' · '+puesto+'.º en división '+div;
    d.fecha=0;d.temporada++;d.tabla=inicio(d.modo).tabla;
    d.otros=[];d.bajas=inicio(d.modo).bajas;
  }else frase+=' · '+d.tabla[0][0]+' pts en división '+d.div;
  d.ultimo=a+'–'+b+' · '+frase;
  return frase;
}

function escudo(cv,d){
  const c=cv.getContext('2d');
  c.clearRect(0,0,240,270);c.save();
  c.beginPath();c.moveTo(12,14);c.lineTo(228,14);c.lineTo(228,130);
  c.bezierCurveTo(229,195,167,239,120,258);c.bezierCurveTo(73,239,11,195,12,130);
  c.closePath();c.fillStyle=d.camiseta;c.fill();c.clip();
  c.fillStyle=d.detalle;c.globalAlpha=.21;c.beginPath();c.moveTo(0,137);c.lineTo(240,26);
  c.lineTo(240,93);c.lineTo(0,204);c.fill();c.globalAlpha=1;
  c.textAlign='center';c.fillStyle=d.detalle;c.font='bold 47px "Segoe UI", sans-serif';
  c.fillText(d.corto,120,71,168);
  if(!d.dibujo.length){
    c.font='italic 118px Impact, sans-serif';c.fillText(d.numero,115,201,130);
  }
  c.lineCap=c.lineJoin='round';
  for(const t of d.dibujo){
    c.strokeStyle=t[0];c.lineWidth=t[1];c.beginPath();c.moveTo(t[2],t[3]);c.lineTo(t[2]+.01,t[3]);
    for(let i=4;i<t.length;i+=2)c.lineTo(t[i],t[i+1]);
    c.stroke();
  }
  c.restore();
  c.beginPath();c.moveTo(12,14);c.lineTo(228,14);c.lineTo(228,130);
  c.bezierCurveTo(229,195,167,239,120,258);c.bezierCurveTo(73,239,11,195,12,130);
  c.closePath();c.strokeStyle=d.detalle;c.lineWidth=8;c.stroke();
}

function descargarCarrera(texto,nombre){
  const url=URL.createObjectURL(new Blob([texto],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=nombre;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}

export function crearCarrera(iniciar,eventos,enTemporada=()=>true){
  const registro=seguimiento(eventos,enTemporada);
  const dlg=document.createElement('dialog');
  dlg.id='carrera7';dlg.setAttribute('aria-labelledby','tituloCarrera');
  dlg.innerHTML=`<header><canvas width="240" height="270" aria-hidden="true"></canvas>
    <div><small id="modo7"></small><h2 id="tituloCarrera"></h2></div>
    <div id="saldo7"></div><button id="cerrar7" aria-label="Volver a portada">×</button></header>
    <nav aria-label="Secciones de carrera"></nav><section tabindex="-1"></section>
    <footer><div><div id="noticia7" role="status"></div><small id="local7"></small></div>
    <button id="jugar7">Jugar fecha ↗</button></footer>`;
  document.body.append(dlg);
  const $=s=>dlg.querySelector(s),zona=$('section'),cv=$('header canvas');
  let d,tab,lapiz=1,trazo=null;
  const aviso=t=>{$('#noticia7').textContent=t};
  const memoria={},guardado={};
  const sinGuardado='Sin guardado local. Exporta tu carrera en Identidad.';
  function guardar(){
    try{
      const key=clave(d.modo);
      // No escribir sobre una partida que no se pudo leer o que cambió en otra pestaña.
      if(guardado[d.modo]===undefined||localStorage.getItem(key)!==guardado[d.modo]){
        $('#local7').textContent=sinGuardado;return false;
      }
      const texto=JSON.stringify(d);
      localStorage.setItem(key,texto);
      guardado[d.modo]=texto;
      $('#local7').textContent='Guardado en este navegador';return true;
    }catch{
      $('#local7').textContent=sinGuardado;return false;
    }
  }
  function recuperar(modo,original){
    const panel=document.createElement('dialog');
    panel.id='recuperar7';
    panel.setAttribute('aria-labelledby','tituloRecuperar7');
    panel.setAttribute('aria-describedby','avisoRecuperar7');
    panel.innerHTML=`<small>${modo==='manager'?'Mánager':'Leyenda'}</small>
      <h2 id="tituloRecuperar7">No se pudo abrir tu carrera</h2>
      <p id="avisoRecuperar7" role="status">Tu partida sigue en este navegador. Descarga una copia del archivo original antes de empezar de nuevo.</p>
      <button id="copia7">Descargar original</button>
      <button id="reiniciar7">Empezar de nuevo</button>
      <button id="volver7" autofocus>Volver a portada</button>
      <button id="reemplazar7" hidden>Confirmar reinicio</button>`;
    const buscar=s=>panel.querySelector(s);
    const mensaje=buscar('p'),volver=buscar('#volver7'),confirmar=buscar('#reemplazar7');
    panel.addEventListener('keydown',e=>e.stopPropagation());
    panel.onclose=()=>panel.remove();
    volver.onclick=()=>panel.close();
    buscar('#copia7').onclick=()=>descargarCarrera(original,'Leyenda7-'+modo+'-original.json');
    buscar('#reiniciar7').onclick=e=>{
      mensaje.textContent='¿Reemplazar la partida guardada por una nueva? Perderás el progreso anterior de este modo.';
      e.currentTarget.hidden=true;confirmar.hidden=false;volver.focus();
    };
    confirmar.onclick=()=>{
      try{
        if(localStorage.getItem(clave(modo))!==original){
          mensaje.textContent='La partida cambió. Vuelve a la portada y ábrela otra vez.';
          confirmar.disabled=true;return;
        }
        localStorage.setItem(clave(modo),JSON.stringify(inicio(modo)));
      }catch{
        mensaje.textContent='No se pudo guardar la nueva carrera. El original sigue intacto.';return;
      }
      panel.close();abrir(modo);
    };
    document.body.append(panel);panel.showModal();
  }
  function abrir(modo){
    if(!perfiles.includes(modo))return;
    let texto;
    try{texto=localStorage.getItem(clave(modo))}catch{/* Solo se podrá jugar en memoria. */}
    if(!memoria[modo]||(texto!==undefined&&texto!==guardado[modo])){
      try{memoria[modo]=texto==null?inicio(modo):validar(JSON.parse(texto),modo)}
      catch{recuperar(modo,texto);return}
      guardado[modo]=texto;
    }
    d=memoria[modo];mostrar('Temporada');
    if(texto===null)guardar();
    else $('#local7').textContent=texto===undefined?sinGuardado:'Guardado en este navegador';
    dlg.showModal();
  }
  const manager=()=>d.modo==='manager';
  function cabecera(){
    escudo(cv,d);
    $('#modo7').textContent=(manager()?'Mánager':'Leyenda · '+d.jugador+' #'+d.numero)+' / Temporada '+d.temporada;
    $('#tituloCarrera').textContent=d.nombre;
    $('#saldo7').textContent=manager()?d.creditos+' créditos':'Nivel '+(xpNivel(d)+1)+' · '+d.xp+' XP';
    $('#jugar7').textContent=d.ronda?(d.desempates?'Desempate':etapas[d.ronda-1])+' ↗':'Jugar fecha '+(d.fecha+1)+' ↗';
  }
  const fichas=()=>d.otros.map(([i,c])=>[mercado[i],terceros[d.div-1][c][0]]);
  function liga(){
    const opcionesActuales=opciones(d);
    const ultimo=fichas().at(-1);
    if(d.ronda){
      const contrincantes=llave(d);
      zona.innerHTML=`<div class="proximo7 copaSur7"><small>Copa del Sur · ${etapas[d.ronda-1]}</small>
        <h3>${d.corto} <span>vs.</span> ${opcionesActuales.rivalCorto}</h3>
        <b>${opcionesActuales.rival} · ${rival(d)[2]}</b>
        <p>${d.desempates?'Desempate '+d.desempates+'. ':''}Gana para avanzar. Si empatas, vuelves a jugar. Una derrota te devuelve a primera.</p>
        <small>Premio por ganar · +${10*d.ronda} ${manager()?'créditos':'XP'}</small></div>
        <div><h3>Rumbo a la copa</h3>
        ${contrincantes.map(([club,,pais],i)=>`<div class="ronda7" ${i+1===d.ronda?'aria-current="step"':''}><small>${etapas[i]}</small>
          <b>${i+1>d.ronda?'Por definir':club}</b><span>${i+1>d.ronda?'—':i+1<d.ronda?'Ganaste':pais}</span></div>`).join('')}
        <p>Clasificaste como campeón de primera. La próxima liga comenzará al cerrar este torneo.</p>
        <b>Títulos · Liga ${d.copas} / Copa del Sur ${d.internacionales}</b></div>`;
      return;
    }
    zona.innerHTML=`<div class="proximo7"><small>${d.torneo||'Copa de Barrio'} · División ${d.div} · Fecha ${d.fecha+1} de 5</small>
      <h3>${d.corto} <span>vs.</span> ${opcionesActuales.rivalCorto}</h3>
      <b>${d.nombre} · ${opcionesActuales.rival}</b>
      <p>${manager()?estadios[d.estadio]:'Objetivo del equipo · '+['Suma tres quites','Completa cinco pases','Prueba tres remates'][d.debil]}</p>
      <p>${manager()?(ultimo?ultimo[1]+' fichó a '+ultimo[0][0]+' para reforzar '+roles[ultimo[0][1]].toLowerCase()+'.':'Mejora tu plantel en Mercado o invierte en Obras.'):('Cada 100 XP ganas un punto de entrenamiento. Suman los goles, remates, quites, atajadas y pases del equipo.')}</p>
      <small>Títulos · Liga ${d.copas} / Copa del Sur ${d.internacionales}</small>
      <small>Bonificación +${+(opcionesActuales.bono*100).toFixed(1)} %</small></div>
      <div><h3>Tabla de posiciones</h3><table><thead><tr><th>Club</th><th>DG</th><th>PTS</th></tr></thead><tbody>
      ${orden(d).map((i,n)=>`<tr class="${i?'':'mio7'}"><td>${n+1}. ${i?terceros[d.div-1][i-1][0]:d.nombre}</td><td>${d.tabla[i][1]-d.tabla[i][2]}</td><td>${d.tabla[i][0]}</td></tr>`).join('')}
      </tbody></table><p>${d.div===1?'El campeón clasifica a la Copa del Sur.':'Los dos primeros ascienden.'} ${d.div<3?'Los dos últimos descienden.':''} Desempate por diferencia de goles y goles a favor.</p></div>`;
  }
  function transferencias(){
    zona.innerHTML=`<div><h3>Agentes libres</h3>
      <p>${d.ultimo?'El equipo necesita reforzar '+roles[d.debil].toLowerCase()+'.':'Arma tu plantel. El precio indica cuánto suma el fichaje.'} Los rivales también cubren sus puntos débiles.</p>
      ${libres(d).sort((i,j)=>Number(mercado[j][1]===d.debil)-Number(mercado[i][1]===d.debil)).map(i=>{
        const [jug,rol,precio]=mercado[i];
        return `<div class="linea7"><div><b>${jug}</b><small>${roles[rol]} · +${precio/10} %</small></div>
          <button data-fichar="${i}" ${d.creditos<precio?'disabled':''}>Fichar · ${precio}</button></div>`;
      }).join('')||'<p>Mercado cerrado hasta la siguiente temporada.</p>'}</div>
      <div><h3>Tu plantel · ${d.equipo.length} fichajes</h3>
      <p>Fichajes y cantera suman hasta 15 % por jugador. Mira la evolución de tus juveniles en Obras.</p>
      ${d.equipo.map(i=>`<div class="linea7"><b>${mercado[i][0]}</b>${roles[mercado[i][1]]}</div>`).join('')||'<p>Aún no tienes fichajes.</p>'}
      <h3>Mercado rival</h3><p>Cada club evalúa goles a favor, goles en contra, su última fecha y los refuerzos contratados.</p>
      ${fichas().map(([j,c])=>`<div class="linea7"><div><b>${j[0]}</b><small>${roles[j[1]]} · +${j[2]/10} %</small></div>${c}</div>`).join('')||'<p>Al terminar la fecha, tu próximo rival buscará un refuerzo.</p>'}</div>`;
  }
  function formacion(){
    const lista=plantel(d),cantidad=juveniles(d);
    const siguiente=escuela[cantidad];
    const progreso=escuela.slice(0,cantidad).map(([,i],k)=>{
      const {nombre,rol,nivel,bono}=lista[i], [xp,q,p,r,g]=d.fichas[k];
      return `<div class="fichaJuvenil7">
        <b>${nombre} · ${rol}</b>
        <p>Nivel ${nivel} · ${xp} XP · +${(bono*100).toFixed(1).replace('.',',')} %</p>
        <progress aria-label="Nivel de ${nombre}" value="${xp}" max="250"></progress>
        <p>${q} quites · ${p} pases · ${r} remates · ${g} goles</p>
      </div>`;
    }).join('');
    return (siguiente?`<p>Próximo debut · ${siguiente[0]} (${roles[siguiente[2]]})</p>`:'')+
      (cantidad?`<h4>Rendimiento individual</h4>
        <p>Los quites pesan más en defensa y los pases en el medio. Cada 50 XP el jugador gana 0,5 % de velocidad, hasta 2,5 %. El tope total por jugador es 15 %.</p>${progreso}`:'');
  }
  function obras(){
    zona.innerHTML=['estadio','cantera'].map((tipo,i)=>{
      const n=d[tipo],precio=n*12+20;
      return `<div class="obra7"><small>${i?'Cantera':'Estadio'} · Nivel ${n}/2</small>
      <h3>${i?['Semillero','Escuela local','Academia élite'][n]:estadios[n]}</h3>
      <progress max="2" value="${n}"></progress>
      <p>${i?'Por nivel sumas 1,5 % de bonificación y 2 créditos de formación cada fecha.':'Cada nivel suma 4 créditos de taquilla por partido.'}</p>
      <b>Ingreso actual · +${n*(i?2:4)} por fecha</b>
      <button data-${tipo}="${n}" ${n===2||d.creditos<precio?'disabled':''}>${n===2?'Nivel máximo':'Mejorar · '+precio+' créditos'}</button>
      ${i?`<div class="juveniles7"><small>Juveniles promovidos · ${juveniles(d)} / 5</small>
        <progress max="500" value="${d.xpCantera}"></progress>
        <p>${d.xpCantera} / 500 XP · +${(juveniles(d)*.6).toFixed(1).replace('.',',')} %</p>
        <p>${n?'Los pases, quites, atajadas, remates, goles y puntos suman XP.':'Mejora la cantera para ganar XP durante el partido.'} Cada 100 XP sube un juvenil al primer equipo y aporta un 0,6 %.</p>${formacion()}</div>`:''}</div>`;
    }).join('');
  }
  function entrenar(){
    zona.innerHTML=`<div class="proximo7"><small>Progreso de carrera</small><h3>#${d.numero}</h3>
      <b>${d.jugador} · Nivel ${xpNivel(d)+1}</b><p>${d.xp%100} / 100 XP</p>
      <progress max="100" value="${d.xp%100}"></progress><p>Cada punto entrenado aporta 1 % al rendimiento. Máximo de cinco puntos por especialidad.</p></div>
      <div><h3>Entrenamiento</h3><p>${Math.min(saldo(d),15-suma(d.entreno))} puntos disponibles</p>
      ${tecnicas.map((tec,i)=>`<div class="linea7"><div><b>${tec}</b><small>${d.entreno[i]} / 5${d.debil===i?' · Recomendada':''}</small></div>
      <button data-entrenar="${i}" ${saldo(d)<=0||d.entreno[i]===5?'disabled':''}>Entrenar +1</button></div>`).join('')}</div>`;
  }
  function identidad(){
    zona.innerHTML=`<div class="edicion7"><h3>Tu identidad</h3>
      <label>Torneo<input id="torneo7" maxlength="22" value="${d.torneo||'Copa de Barrio'}"></label>
      <label>Club<input id="club7" maxlength="20" value="${d.nombre}"></label>
      <label>Iniciales<input id="sigla7" maxlength="3" value="${d.corto}"></label>
      <label>Jugador<input id="jugador7" maxlength="12" value="${d.jugador}"></label>
      <label>Dorsal<input id="numero7" type="number" min="1" max="99" value="${d.numero}"></label>
      <label>Camiseta<input id="base7" type="color" value="${d.camiseta}"></label>
      <label>Detalle<input id="color7" type="color" value="${d.detalle}"></label>
      <div class="archivos7"><button id="exportar7">Exportar JSON</button>
      <button id="importar7">Importar JSON</button><input id="archivo7" type="file" accept=".json,application/json" hidden></div></div>
      <div class="dibujo7"><h3>Dibuja tu escudo</h3><canvas id="lienzo7" width="240" height="270" aria-label="Lienzo del escudo"></canvas>
      <div class="paleta7">${fondos.map((f,i)=>`<button data-tinta="${i}" aria-label="${['Rojo','Blanco','Azul','Dorado'][i]}" aria-pressed="${lapiz===i}" style="background:${f}"></button>`).join('')}
      <button id="deshacer7">Deshacer</button></div><p>Dibuja con el dedo o el mouse. El primer trazo sustituye al dorsal.</p></div>`;
    const lienzo=$('#lienzo7');
    escudo(lienzo,d);
    const punto=e=>{
      const r=lienzo.getBoundingClientRect();
      return [limite(Math.round((e.clientX-r.left)/r.width*240),0,240),limite(Math.round((e.clientY-r.top)/r.height*270),0,270)];
    };
    lienzo.onpointerdown=e=>{
      if(trazo||e.button!==0)return;
      if(d.dibujo.length>=80){aviso('Límite de 80 trazos. Deshaz uno para seguir.');return}
      lienzo.setPointerCapture(e.pointerId);trazo=e.pointerId;
      d.dibujo.push([fondos[lapiz],10,...punto(e)]);escudo(lienzo,d);
    };
    lienzo.onpointermove=e=>{
      if(e.pointerId!==trazo)return;
      const t=d.dibujo.at(-1),[x,y]=punto(e);
      if(t.length<1804&&Math.hypot(x-t.at(-2),y-t.at(-1))>1.5){t.push(x,y);escudo(lienzo,d)}
    };
    lienzo.onlostpointercapture=e=>{
      if(trazo===e.pointerId){trazo=null;cabecera();guardar()}
    };
    $('#deshacer7').onclick=()=>{if(trazo!==null)return;d.dibujo.pop();escudo(lienzo,d);cabecera();guardar()};
    $('#exportar7').onclick=()=>descargarCarrera(JSON.stringify(d),'Leyenda7-'+d.modo+'-'+d.corto+'.json');
    $('#importar7').onclick=()=>$('#archivo7').click();
    $('#archivo7').onchange=async e=>{
      const f=e.target.files[0],actual=d;
      if(!f)return;
      e.target.value='';
      try{
        if(f.size>900000)throw Error();
        const nuevo=validar(JSON.parse(await f.text()),actual.modo);
        if(!dlg.open||actual!==d||!confirm('¿Reemplazar esta carrera por la de '+nuevo.nombre+'?'))return;
        d=memoria[actual.modo]=nuevo;guardar();mostrar('Identidad');aviso('Carrera importada.');
      }catch{aviso('Archivo inválido. Importa un JSON de este mismo modo.')}
    };
    zona.oninput=e=>{
      if(e.target.type==='file')return;
      const torneo=$('#torneo7').value.trim(),nombre=$('#club7').value.trim(),jugador=$('#jugador7').value.trim(),numero=Number($('#numero7').value);
      const corto=$('#sigla7').value.trim().toUpperCase(),camiseta=$('#base7').value,detalle=$('#color7').value;
      let error='';
      if(!textoOK(torneo,22)||!textoOK(nombre,20)||!textoOK(jugador,12))error='Usa nombres con letras o números.';
      else if(!/^[A-Z]{2,3}$/.test(corto))error='Elige dos o tres iniciales de A a Z.';
      else if(!(Number.isInteger(numero)&&numero>0&&numero<100))error='Dorsal de 1 a 99.';
      else if(contraste(camiseta,detalle)<3)error='Elige un detalle más claro u oscuro para que contraste.';
      $('#jugar7').disabled=$('#exportar7').disabled=!!error;
      aviso(error||'Identidad actualizada.');
      if(error)return;
      Object.assign(d,{torneo,nombre,jugador,numero,corto,camiseta,detalle});escudo(lienzo,d);cabecera();guardar();
    };
  }
  function mostrar(seccion){
    tab=seccion;cabecera();trazo=null;zona.oninput=null;
    const tabs=manager()?['Temporada','Mercado','Obras','Identidad']:['Temporada','Entrenar','Identidad'];
    $('nav').innerHTML=tabs.map(t=>`<button data-tab="${t}" aria-pressed="${t===tab}">${t}</button>`).join('');
    $('#jugar7').disabled=false;
    zona.className='seccion7 '+tab.toLowerCase();
    ({Temporada:liga,Mercado:transferencias,Obras:obras,Entrenar:entrenar,Identidad:identidad})[tab]();
    zona.scrollTop=0;
    aviso(d.ultimo||'Elige Identidad para personalizar tu club.');
  }
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  dlg.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.tab){mostrar(b.dataset.tab);return}
    if(b.dataset.tinta){
      lapiz=Number(b.dataset.tinta);
      for(const c of zona.querySelectorAll('[data-tinta]'))c.setAttribute('aria-pressed',c===b);
      return;
    }
    for(const accion of ['fichar','entrenar','estadio','cantera']){
      if(!(accion in b.dataset))continue;
      const n=Number(b.dataset[accion]),scroll=zona.scrollTop;
      if(gastar(d,accion,n)){
        guardar();mostrar(tab);zona.scrollTop=scroll;
        aviso(accion==='fichar'?'Fichaste a '+mercado[n][0]+'.':accion==='entrenar'?tecnicas[n]+' +1':'Obra terminada.');
      }
    }
  };
  $('#cerrar7').onclick=()=>dlg.close();
  $('#jugar7').onclick=()=>{
    const op={...opciones(d),escudo:cv.toDataURL('image/png')};
    registro.iniciar(op);guardar();dlg.close();iniciar(op);
  };
  return {
    abrir,
    final(op,goles,datos){
      if(op)op.titulo='';
      if(!perfiles.includes(op?.modo)||!memoria[op.modo])return '';
      d=memoria[op.modo];
      if(op.jornada&&op.jornada!==sello(d))return 'Fecha ya contabilizada';
      const {internacionales,copas}=d;
      const frase=resolver(d,goles,datos,registro.cerrar(op));
      if(d.internacionales>internacionales)op.titulo='Copa del Sur';
      else if(d.copas>copas)op.titulo='Primera';
      return frase+(guardar()?'':' · Exporta tu carrera');
    }
  };
}
