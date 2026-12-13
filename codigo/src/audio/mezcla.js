// Un solo bus para altavoces y vídeo. No se solicita acceso al micrófono.
let motor, mudo = false, pausado = false;
let nivelVoz=1, nivelCancha=1, narrando=false;
const clips = new Map();

export function activarAudio() {
  if (!motor) {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return;
    try {
      const ctx = new Contexto();
      const salida = ctx.createGain(), ambiente = ctx.createGain(), limite = ctx.createDynamicsCompressor();
      // Reservar compresión para picos de la mezcla, manteniendo el contraste de la voz.
      limite.threshold.value=-6;
      limite.knee.value=5;
      limite.ratio.value=5;
      limite.attack.value=.003;
      limite.release.value=.14;
      // La cabina ya filtra y nivela la voz. Reproducir el timbre de la escucha privada.
      const relato=ctx.createGain();
      relato.gain.value=nivelVoz;
      ambiente.gain.value=nivelCancha;
      relato.connect(limite);
      const grabacion = ctx.createMediaStreamDestination();
      ambiente.connect(limite);
      limite.connect(salida);
      salida.connect(ctx.destination);
      salida.connect(grabacion);
      salida.gain.value = mudo ? 0 : .85;
      // Ruido estéreo con dos bandas de voces. El bucle se mantiene en silencio hasta jugar.
      const ruido = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
      for (let canal = 0; canal < 2; canal++) {
        const muestras = ruido.getChannelData(canal);
        for (let i = 0; i < muestras.length; i++) muestras[i] = 2 * Math.random() - 1;
      }
      const publico = ctx.createGain();
      publico.gain.value = 0;
      publico.connect(ambiente);
      for (const frecuencia of [430, 1070]) {
        const fuente = ctx.createBufferSource(), filtro = ctx.createBiquadFilter();
        fuente.buffer = ruido;
        fuente.loop = true;
        filtro.type = 'bandpass';
        filtro.frequency.value = frecuencia;
        filtro.Q.value = 1.7;
        fuente.connect(filtro).connect(publico);
        fuente.start(0, frecuencia / 1000);
      }
      motor = {ctx, salida, ambiente, limite, relato, publico, ruido, grabacion};
    } catch { return; }
  }
  if (!pausado && motor.ctx.state === 'suspended') motor.ctx.resume().catch(() => {});
  return motor;
}

// Mantener el reloj de Web Audio detenido incluso si se siguen decodificando pistas.
export function pausarAudio(valor) {
  pausado = valor;
  if (!motor) {
    if (!valor) activarAudio();
    return;
  }
  if (valor) motor.ctx.suspend().catch(() => {});
  else motor.ctx.resume().catch(() => {});
}

export function silenciar(valor) {
  mudo = valor;
  if (motor) motor.salida.gain.setTargetAtTime(valor ? 0 : .85, motor.ctx.currentTime, .012);
  if (valor) {window.speechSynthesis?.cancel();document.dispatchEvent(new Event('cortarRelato'))}
}

export function estaMudo() { return mudo; }
export function volumenRelato() { return mudo ? 0 : nivelVoz; }

export function atenuar(habla) {
  narrando=habla;
  if (motor) motor.ambiente.gain.setTargetAtTime(nivelCancha*(1-.765*(habla?nivelVoz:0)), motor.ctx.currentTime, habla ? .018 : .31);
}

export function ajustarMezcla(voz,cancha){
  nivelVoz=voz/100;
  nivelCancha=cancha/100;
  if(motor){
    motor.relato.gain.setTargetAtTime(nivelVoz,motor.ctx.currentTime,.016);
    atenuar(narrando);
  }
}

export function precargar(url) {
  if (!clips.has(url)) {
    const audio = activarAudio();
    if (!audio) return;
    // El exportador embebe los clips. Durante desarrollo se admiten rutas del mismo servidor.
    if (!url.startsWith('data:audio/') && (location.protocol === 'file:' || new URL(url, location.href).origin !== location.origin)) return;
    clips.set(url, fetch(url).then(r => r.arrayBuffer()).then(bytes => audio.ctx.decodeAudioData(bytes)).catch(() => null));
  }
  return clips.get(url);
}

export function efecto(nombre) {
  const audio = activarAudio();
  if (!audio) return;
  const {ctx, ambiente, publico, ruido} = audio, t = ctx.currentTime;
  function pulso(inicio, fin, duracion, nivel, espera = 0) {
    const fuente = ctx.createOscillator(), volumen = ctx.createGain(), desde = t + espera;
    fuente.frequency.setValueAtTime(inicio, desde);
    fuente.frequency.exponentialRampToValueAtTime(fin, desde + duracion);
    volumen.gain.setValueAtTime(.0001, desde);
    volumen.gain.linearRampToValueAtTime(nivel, desde + .006);
    volumen.gain.exponentialRampToValueAtTime(.0001, desde + duracion);
    fuente.connect(volumen).connect(ambiente);
    fuente.start(desde); fuente.stop(desde + duracion);
  }
  function impacto(nivel) {
    const fuente = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), volumen = ctx.createGain();
    fuente.buffer = ruido;
    filtro.frequency.value = 1650;
    volumen.gain.setValueAtTime(nivel, t);
    volumen.gain.exponentialRampToValueAtTime(.0001, t + .095);
    fuente.connect(filtro).connect(volumen).connect(ambiente);
    fuente.start(t); fuente.stop(t + .1);
    pulso(184, 53, .19, nivel);
  }
  const grada = publico.gain;
  if (nombre === 'inicio' || nombre === 'silbato' || nombre === 'final') {
    grada.cancelScheduledValues(t);
    grada.setTargetAtTime(nombre === 'final' ? 0 : .092, t, .38);
    pulso(2080, 2380, .38, .049);
    if (nombre === 'final') pulso(2210, 2100, .59, .05, .24);
  }
  if (nombre === 'pase' || nombre === 'quite') impacto(.18);
  if (nombre === 'tiro' || nombre === 'atajada') impacto(.42);
  if (nombre === 'poste') {
    pulso(830, 800, .52, .21);
    pulso(1400, 1340, .23, .09);
  }
  if (nombre === 'gol' || nombre === 'atajada' || nombre === 'poste') {
    grada.cancelScheduledValues(t);
    grada.setTargetAtTime(nombre === 'gol' ? .62 : .36, t, .095);
    grada.setTargetAtTime(.092, t + (nombre === 'gol' ? 2.6 : .56), .84);
  }
}
