// WebM de la final. El cuadro y las dos entradas de voz usan el mismo reloj.
// La repetición se dibuja en un lienzo separado sin usar cámara ni micrófono.
const utf8=new TextEncoder();
function entero(n){
  const bytes=[];
  do{bytes.unshift(n%256);n=Math.floor(n/256)}while(n);
  return Uint8Array.from(bytes);
}
function tam(n){
  // VINT de EBML. El valor con todos los bits de datos a uno está reservado.
  let base=128;
  while(n>=base-1)base*=128;
  return entero(n+base);
}
function real(n){
  const b=new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0,n);
  return b;
}
function elemento(id,...valores){
  const partes=valores.map(v=>typeof v==='number'?entero(v):typeof v==='string'?utf8.encode(v):v);
  const bytes=partes.reduce((a,b)=>a+(b.size??b.byteLength),0);
  return new Blob([entero(id),tam(bytes),...partes]);
}
function webm(paquetes,ancho,alto,duracion,opus){
  const e=elemento;
  const inicio=e(0x1a45dfa3,e(0x4286,1),e(0x42f7,1),e(0x42f2,4),e(0x42f3,8),
    e(0x4282,'webm'),e(0x4287,4),e(0x4285,2));
  const info=e(0x1549a966,e(0x2ad7b1,1000000),e(0x4489,real(duracion)),
    e(0x4d80,'LEYENDA 7'),e(0x5741,'LEYENDA 7'));
  const demora=new DataView(opus.buffer,opus.byteOffset,opus.byteLength).getUint16(10,true);
  const pistas=e(0x1654ae6b,
    e(0xae,e(0xd7,1),e(0x73c5,1),e(0x83,1),e(0x86,'V_VP8'),
      e(0xe0,e(0xb0,ancho),e(0xba,alto))),
    e(0xae,e(0xd7,2),e(0x73c5,2),e(0x83,2),e(0x86,'A_OPUS'),e(0x63a2,opus),
      e(0x56aa,Math.round(demora*1e9/48000)),e(0x56bb,80000000),
      e(0xe1,e(0xb5,real(48000)),e(0x9f,1))));
  paquetes.sort((a,b)=>a.ms-b.ms || a.id-b.id);
  const grupos=[],indice=[];
  let base=0,offset=info.size+pistas.size,bloques=[];
  function cerrar(){
    if(!bloques.length)return;
    const grupo=e(0x1f43b675,e(0xe7,base),...bloques);
    indice.push(e(0xbb,e(0xb3,base),e(0xb7,e(0xf7,1),e(0xf1,offset))));
    grupos.push(grupo);offset+=grupo.size;bloques=[];
  }
  for(const {ms,id,key,datos} of paquetes){
    if(id===1&&key){cerrar();base=ms}
    const dt=ms-base;
    bloques.push(e(0xa3,Uint8Array.of(128+id,dt>>8,dt&255,key?128:0),datos));
  }
  cerrar();
  return new File([inicio,e(0x18538067,info,pistas,...grupos,e(0x1c53bb6b,...indice))],
    'Gol-Benchips.webm',{type:'video/webm'});
}

// Son pistas de voz mono ya decodificadas. Respetar el volumen y el instante
// de reproducción en lugar de depender de pausas del dispositivo de audio.
function mezclar(entradas,segundos){
  const muestras=new Float32Array(Math.ceil(segundos*50)*960);
  for(const {audio,desde,nivel} of entradas){
    const origen=audio.getChannelData(0),inicio=Math.round(desde*48000);
    const paso=audio.sampleRate/48000;
    for(let i=0;i+inicio<muestras.length && i*paso<origen.length;i++){
      const k=i*paso,j=Math.floor(k),fraccion=k-j;
      muestras[inicio+i]+=nivel*(origen[j]*(1-fraccion)+(origen[j+1]||0)*fraccion);
    }
  }
  return muestras;
}
export async function videoPenal(canvas){
  if(!window.VideoEncoder||!window.VideoFrame||!window.AudioEncoder||!window.AudioData)return null;
  const {width,height}=canvas;
  const video={codec:'vp8',width,height,bitrate:5600000,framerate:24,
    hardwareAcceleration:'prefer-software',latencyMode:'quality'};
  const sonido={codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:96000};
  const paquetes=[],entradas=[];
  let v,a,error,opus,origenAudio,cancelado=false;
  const cancelar=()=>{
    cancelado=true;
    if(v&&v.state!=='closed')v.close();
    if(a&&a.state!=='closed')a.close();
  };
  const callbacks=id=>({
    output(chunk,meta){
      if(id===2&&meta?.decoderConfig?.description)opus=new Uint8Array(meta.decoderConfig.description);
      const datos=new Uint8Array(chunk.byteLength);
      chunk.copyTo(datos);
      if(id===2)origenAudio??=chunk.timestamp;
      paquetes.push({id,ms:Math.max(0,Math.round((chunk.timestamp-(id===2?origenAudio:0))/1000)),
        key:chunk.type==='key',datos});
    },
    error(e){error=e}
  });
  try{
    const ok=await Promise.all([VideoEncoder.isConfigSupported(video),AudioEncoder.isConfigSupported(sonido)]);
    if(ok.some(x=>!x.supported))return null;
    v=new VideoEncoder(callbacks(1));a=new AudioEncoder(callbacks(2));
    v.configure(video);a.configure(sonido);
  }catch{cancelar();return null}
  return {
    cancelar,
    voz(audio,desde,nivel){if(audio&&nivel)entradas.push({audio,desde,nivel})},
    async terminar(segundos,dibujar){
      try{
        const total=Math.ceil(segundos*24);
        segundos=total/24;
        const lienzo=document.createElement('canvas');
        lienzo.width=width;lienzo.height=height;
        const ctx=lienzo.getContext('2d',{alpha:false});
        // El codificador puede atrasarse. Mantener la cola acotada sin omitir
        // cuadros y devolver el control al navegador para poder cancelar.
        for(let i=0;i<total;i++){
          if(i%3===0)await new Promise(resolve=>requestAnimationFrame(resolve));
          while(!error&&!cancelado&&v.encodeQueueSize>6)await new Promise(resolve=>setTimeout(resolve,8));
          if(error||cancelado)throw error||new Error('Captura cancelada');
          dibujar(ctx,i/24,Math.floor(100*i/total));
          const timestamp=Math.round(i*1e6/24);
          const f=new VideoFrame(lienzo,{timestamp,duration:Math.round((i+1)*1e6/24)-timestamp,alpha:'discard'});
          try{v.encode(f,{keyFrame:i%48===0})}finally{f.close()}
        }
        const x=mezclar(entradas,segundos);
        for(let i=0;i<x.length;i+=960){
          const bloque=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,
            numberOfChannels:1,timestamp:Math.round(i*1e6/48000),data:x.subarray(i,i+960)});
          try{a.encode(bloque)}finally{bloque.close()}
        }
        await Promise.all([v.flush(),a.flush()]);
        if(error||paquetes.filter(p=>p.id===1).length!==total||!paquetes.some(p=>p.id===2))
          throw error||new Error('Video incompleto');
        // Cabecera OpusHead para mono a 48 kHz cuando el navegador omite el descriptor.
        if(!opus||opus.length<19)opus=Uint8Array.of(79,112,117,115,72,101,97,100,1,1,56,1,128,187,0,0,0,0,0);
        return webm(paquetes,width,height,Math.round(segundos*1000),opus);
      }finally{cancelar()}
    }
  };
}
