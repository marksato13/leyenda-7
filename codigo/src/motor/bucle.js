// bucle.js — Bucle de paso fijo.
// La física avanza siempre en pasos de 1/120 s, vaya el monitor a 30, 60 o 144 Hz.
// Así el balón cae igual en todas las computadoras.

export function crearBucle({ entrada, paso, cuadro, dt = 1 / 120 }) {
  const b = { pausa: false, escala: 1, tiempo: 0, fps: 60 };
  let acumulado = 0, anterior = performance.now(), media = 1 / 60;

  function avanzar(seg) {
    acumulado += seg * b.escala;
    // No agrandar el paso de colisión. Si el dibujo tarda más de 200 ms,
    // distribuir el tiempo de partido entre los subpasos disponibles.
    const pendientes=Math.floor((acumulado+1e-10)/dt);
    const pasos=Math.min(24,pendientes);
    if(!pasos)return;
    const reloj=dt*pendientes/pasos;
    for(let n=0;n<pasos;n++){paso(dt,reloj);b.tiempo+=dt}
    acumulado=Math.max(0,acumulado-pendientes*dt);
  }

  // En una pestaña en segundo plano el navegador puede detener rAF por completo.
  // Al volver se toma un origen nuevo, incluso si nunca hubo un cuadro oculto.
  let siguiente = null;
  function reiniciarReloj() { anterior = siguiente = null; }
  function vuelta(t) {
    if (document.hidden) { reiniciarReloj(); requestAnimationFrame(vuelta); return; }
    if (anterior === null) anterior = t;
    // En batería mantenemos la cadencia respecto al siguiente instante previsto.
    // Descartar cada pequeño retraso hacía perder cuadros en pantallas de 75/144 Hz.
    if (b.limite) {
      const intervalo = 1000 / b.limite;
      siguiente ??= anterior + intervalo;
      if (t < siguiente - 1) { requestAnimationFrame(vuelta); return; }
      siguiente = (t - siguiente >= intervalo ? t : siguiente) + intervalo;
    } else siguiente = null;
    const real = Math.max(0, (t - anterior) / 1000);
    anterior = t;
    // Medir el intervalo real y limitar solo la simulación a 24 subpasos.
    // Un cuadro de 150 ms ya no pierde 50 ms de partido ni marca 10 FPS.
    const delta = Math.min(24 * dt, real);
    if (real > 0) media += (real - media) * 0.05;
    b.fps = Math.round(1 / media);
    // Muestrear los controles una vez antes de los subpasos evita un cuadro de demora.
    entrada?.();
    // Los bloqueos largos y el retorno de una pestaña no consumen un tiempo entero.
    if (!b.pausa) avanzar(Math.min(1,real));
    cuadro(delta);
    requestAnimationFrame(vuelta);
  }

  b.iniciar = () => {
    document.addEventListener('visibilitychange', reiniciarReloj);
    return requestAnimationFrame((t) => { anterior = t; vuelta(t); });
  };
  b.avanzar = avanzar;   // para pruebas: avanza N segundos de juego sin esperar
  return b;
}
