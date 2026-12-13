import { PATROCINADORES } from '../config.js';
import { activarAudio, silenciar, estaMudo } from '../audio/mezcla.js';

function descargar(archivo, extension) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = 'Leyenda7-MARK-' + Date.now() + '.' + extension;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
}

export function conectarCompartir({nav, renderer, partido, anunciar}) {
  const [grabar, compartir, foto, sonido] = nav.querySelectorAll('button');
  const nombres = PATROCINADORES.map(x => x.nombre || x).join('   /   ');
  const logos=PATROCINADORES.filter(p=>p.imagen).map(p=>{
    const img=new Image(); img.src=p.imagen; return {img,fondo:p.fondo};
  });
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext('2d', {alpha:false});
  let sesion, pendiente = false;
  sonido.onclick = () => {
    sonido.blur();
    activarAudio();
    silenciar(!estaMudo());
    sonido.setAttribute('aria-pressed', String(estaMudo()));
    sonido.textContent = estaMudo() ? 'Activar audio' : 'Silenciar';
  };
  compartir.onclick = async () => {
    compartir.blur();
    const url = document.querySelector('link[rel=canonical]')?.href || location.href;
    const enlace = /^https?:\/\//.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)\b/.test(url) ? ' ' + url : '';
    const text = '⚽ Desde Lima, Perú, acepté el reto de LEYENDA 7. Mi marcador fue ' +
      partido.marcador.join(' – ') + '. ¿Te animas a superarlo? #FutbolPeruano #Leyenda7\n' + nombres + enlace;
    try {
      if (navigator.share) await navigator.share({title:'LEYENDA 7 · MARK', text});
      else { await navigator.clipboard.writeText(text); anunciar('Texto copiado. Adjunta tu captura PNG o tu video.'); }
    } catch (error) {
      if (error.name === 'AbortError') return;
      const campo = document.createElement('textarea');
      campo.setAttribute('aria-label', 'Copia el texto para compartir');
      campo.value = text;
      anunciar(campo); campo.focus(); campo.select();
      campo.onblur = () => campo.remove();
    }
  };
  // Capturar inmediatamente después de renderizar, antes de que WebGL descarte su búfer.
  foto.onclick = () => { foto.blur(); pendiente = true; };
  function dibujar(t) {
    const c = renderer.domElement;
    const escala = Math.min(1280 / c.width, 664 / c.height);
    const w = c.width * escala, h = c.height * escala;
    ctx.fillStyle = '#151f31'; ctx.fillRect(0,0,1280,720);
    ctx.drawImage(c,(1280-w)/2,(664-h)/2,w,h);
    ctx.fillStyle = '#c31736'; ctx.fillRect(0,664,262,56);
    ctx.fillStyle = '#fff'; ctx.font = '800 22px system-ui';
    ctx.fillText('MARK · Lima, Perú',24,700);
    ctx.fillText('LEYENDA 7',286,700);
    ctx.font = '700 21px system-ui';
    ctx.fillText(partido.marcador.join(' – ') + '   ' + partido.textoReloj,480,700,165);
    ctx.save();
    ctx.beginPath();ctx.rect(664,664,616,56);ctx.clip();
    ctx.fillStyle = '#fff';ctx.fillRect(664,664,616,56);
    ctx.fillStyle = '#151f31';
    const cadena = nombres + '   /   ', largo = Math.max(1,ctx.measureText(cadena).width);
    if(logos.length && logos.every(p=>p.img.naturalWidth)){
      const ancho = t===null ? 616/logos.length : 158;
      const desde=t===null ? 0 : Math.floor(t*.6);
      const corrimiento = t===null ? 0 : (t*.6-desde)*ancho;
      for(let i=0;i<(t===null?logos.length:6);i++){
        const {img,fondo}=logos[(desde+i)%logos.length];
        const f=Math.min(.89*ancho/img.naturalWidth,44/img.naturalHeight);
        const x=664+i*ancho-corrimiento;
        ctx.fillStyle=fondo;ctx.fillRect(x,664,ancho+1,56);
        ctx.drawImage(img,x+(ancho-img.naturalWidth*f)/2,692-img.naturalHeight*f/2,img.naturalWidth*f,img.naturalHeight*f);
      }
    }else if (t === null) ctx.fillText(nombres,680,700,580);
    else for (let x = 680 - (t*92)%largo; x<1280; x+=largo) ctx.fillText(cadena,x,700);
    ctx.restore();
  }
  function detener() {
    if (sesion?.rec.state === 'recording') {
      grabar.disabled = true;
      sesion.rec.stop();
    }
  }
  document.addEventListener('detenerGrabacion',detener);
  grabar.onclick = () => {
    grabar.blur();
    if (sesion) return detener();
    let stream;
    function limpiar() {
      stream?.getTracks().forEach(t => t.stop());
      clearTimeout(sesion?.fin);
      sesion = null;
      grabar.disabled = false;
      grabar.textContent = 'Grabar WebM';
    }
    try {
      stream = canvas.captureStream(30);
      const pista = activarAudio()?.grabacion.stream.getAudioTracks()[0];
      if (pista) stream.addTrack(pista.clone());
      const mimeType = ['video/webm;codecs=vp8,opus','video/webm'].find(s => MediaRecorder.isTypeSupported(s));
      if (!mimeType) throw new Error();
      const rec = new MediaRecorder(stream,{mimeType, videoBitsPerSecond:4500000});
      const datos = [];
      rec.ondataavailable = e => { if (e.data.size) datos.push(e.data); };
      rec.onstop = () => {
        limpiar();
        if (datos.length) descargar(new Blob(datos, {type:'video/webm'}),'webm');
        else anunciar('No hubo cuadros para guardar.');
      };
      rec.onerror = () => anunciar('Se interrumpió la grabación.');
      rec.start(1000);
      sesion = {rec, inicio:performance.now(), ultimo:0, fin:setTimeout(detener,180000)};
      grabar.textContent = '● Guardar';
      anunciar(!pista || estaMudo() ? 'Grabando sin sonido' : 'Grabando imagen y audio del juego');
    } catch {
      limpiar(); anunciar('Tu navegador no permite grabar WebM.');
    }
  };
  return () => {
    if (pendiente) {
      pendiente = false;
      dibujar(null);
      canvas.toBlob(archivo => archivo ? descargar(archivo,'png') : anunciar('No se pudo capturar la imagen.'),'image/png');
    }
    if (sesion?.rec.state === 'recording') {
      const ahora = performance.now();
      if (ahora - sesion.ultimo >= 32 || sesion.ultimo === 0) {
        dibujar((ahora-sesion.inicio)/1000);
        sesion.ultimo = ahora;
      }
    }
  };
}
