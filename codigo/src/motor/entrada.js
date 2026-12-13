// entrada.js — Teclado y mando (gamepad) convertidos en ACCIONES.
// El juego nunca pregunta «¿está apretada la tecla K?»: pregunta «¿quiere tirar?».
// Para cambiar los controles, cambia solo la tabla MAPA.

export const MAPA = {
  arriba: ['KeyW', 'ArrowUp'],
  abajo: ['KeyS', 'ArrowDown'],
  izquierda: ['KeyA', 'ArrowLeft'],
  derecha: ['KeyD', 'ArrowRight'],
  centro:['KeyO','Pad6'],filtrado:['KeyI','Pad8'],finta:['KeyU','Pad10'],
  pase: ['Space', 'KeyJ', 'Pad0'],          // A en el mando
  tiro: ['KeyK', 'Pad2', 'Pad1'],           // X o B
  sprint: ['ShiftLeft', 'ShiftRight', 'Pad7'],
  proteger: ['KeyT','Pad5'],
  cambiar: ['KeyQ', 'KeyL', 'Pad4'],
  camaraSiguiente: ['KeyV', 'Pad3'],         // Y
  mosaico: ['KeyC'],
  director: ['KeyX'],
  calidad: ['KeyG'],
  pausa: ['KeyP', 'Pad9'],
  reiniciar: ['KeyR'],
  ayuda: ['KeyH'],
  cam1: ['Digit1'], cam2: ['Digit2'], cam3: ['Digit3'], cam4: ['Digit4'], cam5: ['Digit5'], cam6: ['Digit6'],
};

export function crearEntrada(objetivo = window) {
  const abajo = new Set();       // teclas apretadas ahora
  const nuevas = new Set();      // apretadas en este cuadro
  const sueltas = new Set();     // soltadas en este cuadro
  const stick = { x: 0, y: 0 };
  const toque = { x: 0, y: 0, correr:false };
  let zonaMando=.22;
  let padAntes = new Set();
  const NO_SCROLL = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  objetivo.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, button, select, dialog')) return;
    if (NO_SCROLL.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    abajo.add(e.code); nuevas.add(e.code);
  });
  objetivo.addEventListener('keyup', (e) => { if(abajo.delete(e.code))sueltas.add(e.code); });
  function limpiar(){
    abajo.clear();nuevas.clear();sueltas.clear();
    stick.x=stick.y=toque.x=toque.y=0;toque.correr=false;
  }
  window.addEventListener('blur',limpiar);

  function leerMando() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find(Boolean);
    const ahora = new Set();
    stick.x = 0; stick.y = 0;
    if (pad) {
      pad.buttons.forEach((b, i) => { if (b.pressed) ahora.add('Pad' + i); });
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > zonaMando) { stick.x = ax; stick.y = -ay; }
      if (pad.buttons[12]?.pressed) stick.y = 1;
      if (pad.buttons[13]?.pressed) stick.y = -1;
      if (pad.buttons[14]?.pressed&&!pad.buttons[5]?.pressed) stick.x = -1;
      if (pad.buttons[15]?.pressed&&!pad.buttons[5]?.pressed) stick.x = 1;
    }
    for (const c of ahora) if (!padAntes.has(c)) { abajo.add(c); nuevas.add(c); }
    for (const c of padAntes) if (!ahora.has(c)&&abajo.delete(c)) sueltas.add(c);
    padAntes = ahora;
  }

  const alguna = (lista, conjunto) => lista.some((c) => conjunto.has(c));

  return {
    leerMando, limpiar,
    set zonaMando(valor){zonaMando=valor},get zonaMando(){return zonaMando},
    tactil(x,y,correr) { toque.x=x;toque.y=y;toque.correr=correr; },
    mantiene: (accion) => (accion==='sprint' && toque.correr) || alguna(MAPA[accion], abajo),
    pulso: (accion) => alguna(MAPA[accion], nuevas),
    solto: (accion) => alguna(MAPA[accion], sueltas),
    // Dirección pedida: x = derecha de la pantalla, y = arriba de la pantalla. Largo máximo 1.
    codigo:(key)=>abajo.has(key),pulsado:(key)=>nuevas.has(key),levanto:(key)=>sueltas.has(key),
    eje(local=false) {
      let x = stick.x+toque.x, y = stick.y+toque.y;
      if (local?abajo.has("KeyD"):alguna(MAPA.derecha, abajo)) x += 1;
      if (local?abajo.has("KeyA"):alguna(MAPA.izquierda, abajo)) x -= 1;
      if (local?abajo.has("KeyW"):alguna(MAPA.arriba, abajo)) y += 1;
      if (local?abajo.has("KeyS"):alguna(MAPA.abajo, abajo)) y -= 1;
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    finCuadro() { nuevas.clear(); sueltas.clear(); },
    // Para pruebas automáticas
    cancelar(code) { abajo.delete(code); nuevas.delete(code); sueltas.delete(code); },
    simular(code, apretar) { if (apretar) { abajo.add(code); nuevas.add(code); } else { abajo.delete(code); sueltas.add(code); } },
  };
}
