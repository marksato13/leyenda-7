'use strict';
const guiones=[
  ['Tribuna','Gol',[
    ['Crea expectativa','Se viene el siete por la derecha…'],
    ['Acelera y haz una pausa','¡Engancha, se perfila, le pega…!'],
    ['Celebra · alarga la o sin forzar','¡Gooooool! ¡Gol del Perú! ¡Qué golazo, por favor!']
  ]],
  ['Apertura','Inicio',[
    ['Sonríe y saluda','¡Qué tal, amigos! Les habla Mark desde Lima, Perú.'],
    ['Conversa con calma','Ya están los dos equipos en la cancha.'],
    ['Sube la energía','¡Suena el silbato y arranca Leyenda siete!']
  ]],
  ['Remate','Atajada',[
    ['Empieza con calma','La juega por el medio, levanta la cabeza…'],
    ['Acelera con la jugada','¡Qué buen pase! ¡Quedó solo, remata!'],
    ['Sorpresa · frena al final','¡La sacó el arquero! ¿Cómo hizo para llegar a esa pelota?']
  ]],
  ['Cierre','Final',[
    ['Suelta el aire','¡Se acabó el partido! ¡Ganó Perú!'],
    ['Disfruta el triunfo','Qué manera de sufrir hasta el último minuto.'],
    ['Despídete con una sonrisa','Soy Mark. Gracias por acompañarnos. ¡Un abrazo y hasta la próxima!']
  ]]
];
const $=id=>document.getElementById(id);
const micro=$('rec'),etiqueta=micro.querySelector('span'),audio=$('audio'),c=$('nivel'),ctx=c.getContext('2d');
const tomas=new Map();
let indice=0, sesion=null, urlAudio=null;
const tabs=guiones.map((g,i)=>{
  const boton=document.createElement('button');
  boton.append(document.createElement('span'),g[1]);
  boton.addEventListener('click',()=>elegir(i));
  document.querySelector('nav').append(boton);
  return boton;
});
function mensaje(texto,error=false){
  $('estado').textContent=texto;
  $('estado').classList.toggle('aviso',error);
}
function limpiar(texto){return texto.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,' ').replace(/\s+/g,' ').trim()}
function dibujar(picos=[]){
  ctx.clearRect(0,0,c.width,c.height);
  for(let i=0;i<80;i++){
    const pico=picos[i+picos.length-80]||0;
    const alto=Math.max(4,Math.min(87,Math.sqrt(pico)*93));
    ctx.fillStyle=pico>.96?'#c32120':pico>.005?'#163b50':'#a3aaa8';
    ctx.fillRect(i*8+1,45-alto/2,5,alto);
  }
}
function progreso(){
  let n=0;
  tabs.forEach((b,i)=>{
    const descargada=tomas.get(i)?.descargada;
    if(descargada)n++;
    b.classList.toggle('listo',!!descargada);
    b.querySelector('span').textContent=descargada?'✓':'0'+(i+1);
    b.setAttribute('aria-pressed',String(i===indice));
    b.disabled=!!sesion;
  });
  $('avance').textContent=n+' de 4 guardadas';
  $('avanceToma').hidden=n===4;
}
function tiempo(s){$('reloj').textContent='00:'+String(Math.floor(s)).padStart(2,'0')}
function elegir(i){
  if(sesion)return;
  indice=i;
  audio.pause();
  audio.removeAttribute('src');audio.load();
  if(urlAudio){URL.revokeObjectURL(urlAudio);urlAudio=null}
  const guion=$('guion');guion.replaceChildren();
  for(const [accion,frase] of guiones[i][2]){
    const linea=document.createElement('div'),nota=document.createElement('small'),texto=document.createElement('p');
    nota.textContent=accion;texto.textContent=frase;linea.append(nota,texto);guion.append(linea);
  }
  const t=tomas.get(i);
  progreso();
  $('revision').hidden=!t;
  $('detalles').open=false;
  micro.classList.remove('activo');
  etiqueta.textContent=t?'Repetir':'Grabar';
  tiempo(t?.duracion||0);
  if(t){
    audio.src=urlAudio=URL.createObjectURL(wav(t));
    $('texto').value=t.texto;
    mensaje(t.descargada?'Descarga solicitada. Revisa tu carpeta de descargas.':t.consejo,t.alerta&&!t.descargada);
    dibujar(t.picos);
  }else{
    dibujar();
    mensaje('Habla a una palma del micrófono, sin música ni otras voces.');
  }
}
function wav(t){
  // PCM mono de 16 bits. El bloque INFO contiene únicamente las palabras de esta toma.
  const comentario=new TextEncoder().encode(limpiar(t.texto)+'\0');
  const tam=comentario.length, relleno=tam%2;
  const salida=new ArrayBuffer(44+t.pcm.byteLength+20+tam+relleno);
  const v=new DataView(salida);
  let pos=0;
  function id(cadena){for(const letra of cadena)v.setUint8(pos++,letra.charCodeAt(0))}
  function u32(n){v.setUint32(pos,n,true);pos+=4}
  function u16(n){v.setUint16(pos,n,true);pos+=2}
  id('RIFF');u32(salida.byteLength-8);id('WAVE');id('fmt ');u32(16);u16(1);u16(1);
  u32(t.hz);u32(t.hz*2);u16(2);u16(16);id('data');u32(t.pcm.byteLength);
  for(const x of t.pcm){v.setInt16(pos,x,true);pos+=2}
  id('LIST');u32(12+tam+relleno);id('INFO');id('ICMT');u32(tam);
  new Uint8Array(salida,pos,tam).set(comentario);
  return new Blob([salida],{type:'audio/wav'});
}
function soltar(s){
  clearTimeout(s.limite);clearInterval(s.cuenta);
  if(s.nodo){s.nodo.port.onmessage=null;s.nodo.disconnect()}
  s.fuente?.disconnect();
  s.stream?.getTracks().forEach(t=>t.stop());
  s.ac?.close().catch(()=>{});
}
function fin(s,error){
  if(!s||sesion!==s)return;
  sesion=null;soltar(s);
  if(s.vivo&&!error){
    const d=s.n/s.hz;
    if(d<4)error='La toma duró menos de 4 segundos. Repite las tres líneas a tu ritmo.';
    else if(s.max<.012||s.energia/s.n<.000003)error='Casi no se oye la voz. Revisa el micrófono y vuelve a grabar.';
    else{
      const pcm=new Int16Array(s.n);
      let j=0;
      for(const xs of s.partes)for(const x of xs)pcm[j++]=Math.round(Math.max(-1,Math.min(1,x))*32767);
      const picos=[];
      for(let i=0;i<80;i++){
        let pico=0;
        for(let k=Math.floor(i*s.n/80);k<(i+1)*s.n/80;k++)pico=Math.max(pico,Math.abs(pcm[k])/32768);
        picos.push(pico);
      }
      const consejo=s.recortes>s.n*.0004?'Hay saturación. Repite un poco más lejos del micrófono.':
        s.max<.07?'Se oye bajo. Prueba acercarte un poco.':d>=19.9?'Se llegó al límite de 20 segundos. Revisa el final de la toma.':'';
      tomas.set(indice,{pcm,hz:s.hz,duracion:d,picos,alerta:!!consejo,consejo:consejo||'Escucha la toma y descarga el WAV si te gusta.',texto:guiones[indice][2].map(f=>f[1]).join(' '),descargada:false});
    }
  }
  elegir(indice);
  if(error)mensaje(error+(tomas.has(indice)?' Conservamos la toma anterior.':''),true);
}
async function grabar(){
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode){
    mensaje('Abre esta página HTTPS en Chrome, Edge o Safari actualizado para grabar.',true);return;
  }
  if(tomas.has(indice)&&!tomas.get(indice).descargada&&!confirm('¿Reemplazar la toma sin descargar?'))return;
  audio.pause();
  const s=sesion={n:0,max:0,energia:0,recortes:0,partes:[],vivo:false};
  progreso();$('revision').hidden=true;
  etiqueta.textContent='Cancelar';micro.classList.add('activo');
  mensaje('Permite el micrófono en tu navegador. Espera la cuenta antes de hablar.');
  try{
    s.ac=new AudioContext();
    const inicio=s.ac.resume();
    const permiso=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,autoGainControl:false,noiseSuppression:false,echoCancellation:false},video:false});
    const preparacion=Promise.all([inicio,s.ac.audioWorklet.addModule('./pcm.js')]);
    const [stream]=await Promise.all([permiso.then(m=>{
      if(sesion!==s)m.getTracks().forEach(t=>t.stop());else s.stream=m;
      return m;
    }),preparacion]);
    if(sesion!==s)return;
    s.hz=s.ac.sampleRate;
    s.fuente=s.ac.createMediaStreamSource(stream);
    s.nodo=new AudioWorkletNode(s.ac,'captura-local',{channelCount:1,channelCountMode:'explicit'});
    stream.getAudioTracks()[0].onended=()=>fin(s,'El micrófono se desconectó.');
    s.nodo.onprocessorerror=()=>fin(s,'Falló el procesamiento de audio. Inténtalo otra vez.');
    const picos=[];let pico=0,anterior=0;
    s.nodo.port.onmessage=({data})=>{
      if(sesion!==s||!s.vivo||!data)return;
      const parte=data.subarray(0,20*s.hz-s.n);
      s.partes.push(parte);s.n+=parte.length;
      for(const x of parte){pico=Math.max(pico,Math.abs(x));s.energia+=x*x;if(Math.abs(x)>.99)s.recortes++}
      s.max=Math.max(s.max,pico);
      const seg=s.n/s.hz;
      if(seg>=20){fin(s);return}
      if(seg-anterior<.04)return;
      anterior=seg;picos.push(pico);if(picos.length>80)picos.shift();
      tiempo(seg);dibujar(picos);
      if(pico>.985)mensaje('Aléjate un poco del micrófono.',true);
      else if(seg>16)mensaje('Termina la frase. La toma se detiene a los 20 segundos.');
      else if(seg>2&&s.max<.012)mensaje('No se oye tu voz. Revisa el micrófono.',true);
      else if(seg>1.2&&s.max<.985)mensaje('Grabando · Pulsa Detener al terminar.');
      pico=0;
    };
    let cuenta=2;
    tiempo(0);dibujar();mensaje('Prepárate… 2');
    s.cuenta=setInterval(()=>{
      if(sesion!==s)return;
      if(--cuenta){mensaje('Prepárate… 1');return}
      clearInterval(s.cuenta);
      s.vivo=true;
      // El procesador entrega muestras al hilo principal y silencio a los parlantes.
      s.fuente.connect(s.nodo).connect(s.ac.destination);
      etiqueta.textContent='Detener';mensaje('¡Habla ahora!');
      s.limite=setTimeout(()=>fin(s,s.n?null:'No se recibieron muestras del micrófono.'),20600);
    },1000);
  }catch(e){
    const motivos={NotAllowedError:'Permite el micrófono desde los permisos del sitio e inténtalo otra vez.',NotFoundError:'Conecta un micrófono y vuelve a probar.',NotReadableError:'El micrófono está ocupado. Cierra la otra aplicación y vuelve a intentarlo.'};
    fin(s,motivos[e.name]||'No se pudo iniciar el grabador. Abre esta página en Chrome, Edge o Safari.');
  }
}
micro.onclick=()=>sesion?fin(sesion):grabar();
$('texto').oninput=()=>{
  const t=tomas.get(indice);if(!t)return;
  t.texto=$('texto').value;t.descargada=false;progreso();
};
$('bajar').onclick=e=>{
  const t=tomas.get(indice);
  if(!t||!limpiar(t.texto)){
    e.preventDefault();$('detalles').open=true;mensaje('Escribe las palabras de la toma antes de descargar.',true);return;
  }
  const url=URL.createObjectURL(wav(t));
  e.currentTarget.href=url;e.currentTarget.download='L7-'+guiones[indice][0]+'.wav';
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  t.descargada=true;progreso();
  mensaje($('avanceToma').hidden?'Las cuatro descargas están listas. Revisa tus WAV en Descargas.':'Revisa el WAV en Descargas y continúa con la siguiente toma.');
};
$('bajar').tabIndex=0;$('bajar').setAttribute('role','button');
$('bajar').onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();$('bajar').click()}};
$('avanceToma').onclick=()=>{
  let i=(indice+1)%4;
  while(i!==indice&&tomas.get(i)?.descargada)i=(i+1)%4;
  elegir(i);tabs[i].scrollIntoView({block:'nearest'});
};
addEventListener('pagehide',()=>{if(sesion)fin(sesion,'Se interrumpió la grabación.')});
addEventListener('beforeunload',e=>{if(sesion||[...tomas.values()].some(t=>!t.descargada)){e.preventDefault();e.returnValue=''}});
elegir(0);
