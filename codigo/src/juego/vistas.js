// vistas.js — Las 6 cámaras del laboratorio. Cada una recibe la cámara de Three.js, el dt y
// el estado del partido, y decide dónde ponerse. Para agregar una cámara, agrega una entrada.

import * as THREE from 'three';
import { CAMPO } from '../config.js';
import { suavizar } from '../motor/camaras.js';

const pos = new THREE.Vector3(), mira = new THREE.Vector3();
const frente = new THREE.Vector3(), lateral = new THREE.Vector3(), altura = new THREE.Vector3();
const balon = new THREE.Vector3(), rumbo = new THREE.Vector3();
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const movimientoReducido=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

// Las dos vistas de seguimiento usan la misma lectura de la jugada.
// Cero mantiene el encuadre base. Un valor negativo abre el plano.
export function zoomDeJugada(p,campo) {
  if(p.zoomAuto===false || movimientoReducido?.matches)return 0;
  if(p.estado==='reanudar'){
    if(p.reanuda?.tipo==='penal')return .20;
    return p.reanuda?.tipo==='meta'?-.13:0;
  }
  if(p.estado!=='juego')return 0;
  const b=p.balon,j=b.dueno,once=campo.largo>64;
  if(j?.sostiene)return -.13;
  const a=j?.accion;
  if(a?.clase==='pase')return -lim((Math.hypot(a.vel.x,a.vel.z)-7)*.014,0,.16);
  const tiro=!j && !p.receptor && b.ultimo?.accion?.clase==='tiro';
  if(!j&&!tiro){
    const rapido=lim((Math.hypot(b.v.x,b.v.z)-6)/17,0,1);
    const alto=lim((b.p.y-.6)/4,0,1);
    return -(once?.17:.13)*Math.max(rapido,alto);
  }
  const ataca=(j||b.ultimo).ataca;
  const d=campo.largo*.5-ataca*b.p.x;
  const alcance=once?26:18;
  // La distancia a la portería rival evita acercarse cuando un central
  // conduce junto a su propio arco. En la banda dejamos sitio para el centro.
  const q=lim((alcance-Math.hypot(d,b.p.z*1.2))/(alcance*.7),0,1);
  const remate=tiro || a?.clase==='tiro' || (j===p.activo&&p.carga!=null) ||
      (j===p.activo2&&p.carga2!=null);
  return q*q*(3-2*q)*(remate?.24:.17);
}

function tv(cam,p,dt,estrecho,rapidezPos,rapidezMira){
  const campo=p.campo||CAMPO;
  const destino=zoomDeJugada(p,campo);
  const antes=cam.userData.zoomJugada??0;
  // Abrir antes de que salga el pase. Acercar de forma más pausada en ataque.
  const zoom=cam.userData.zoomJugada=cam.userData.primera||movimientoReducido?.matches
    ?destino:antes+(destino-antes)*(1-Math.exp(-dt*(destino<antes?4.8:2.7)));
  const penal=p.estado==='reanudar'&&p.reanuda?.tipo==='penal';
  if(penal){
    // También en vertical deben entrar el punto penal y la línea de gol.
    const x=p.balon.p.x;
    mira.set((x+Math.sign(x)*campo.largo/2)*.5,.72,0);
    pos.x=mira.x;
  }
  if(zoom>0){
    const factor=zoom*(1-.63*estrecho);
    pos.lerp(mira,factor);
  }else if(zoom<0){
    pos.y-=zoom*28;
  }
  if(penal){
    const desdePunto=Math.abs(mira.x-p.balon.p.x)+.65;
    const minimo=desdePunto/(.76*cam.aspect*Math.tan(cam.fov*Math.PI/360));
    const dz=pos.z-mira.z;
    if(dz*dz<minimo*minimo)pos.y=Math.max(pos.y,mira.y+Math.sqrt(minimo*minimo-dz*dz));
  }
  aplicar(cam,rapidezPos,rapidezMira,dt,p.balon.p);
}

function aplicar(cam, rapidezPos, rapidezMira, dt, objetivo) {
  const primera = cam.userData.primera;
  suavizar(cam.position, pos, rapidezPos, dt, primera);
  const foco = suavizar(cam.userData.mira, mira, rapidezMira, dt, primera);
  if (objetivo) {
    // Fuera de la zona segura, desplazar el foco en el plano de la imagen.
    // El resto del tiempo la cámara conserva la inercia del paneo.
    frente.subVectors(foco,cam.position);
    const distancia = frente.length();
    frente.normalize();
    lateral.crossVectors(frente,cam.up).normalize();
    altura.crossVectors(lateral,frente);
    balon.subVectors(objetivo,cam.position);
    const profundidad = balon.dot(frente), semialto = profundidad * Math.tan(cam.fov*Math.PI/360);
    const x = balon.dot(lateral), y = balon.dot(altura);
    if (profundidad<=.1) foco.copy(objetivo);
    else {
      const dx=x-lim(x,-.68*semialto*cam.aspect,.68*semialto*cam.aspect);
      const dy=y-lim(y,-.60*semialto,.64*semialto);
      if (dx||dy) foco.addScaledVector(lateral,dx*distancia/profundidad)
                     .addScaledVector(altura,dy*distancia/profundidad);
    }
  }
  cam.lookAt(foco);
}

export const VISTAS = {
  tv: {
    nombre: 'TV', fov: 30,
    actualizar(cam, dt, { partido: p }) {
      const {largo:L,ancho:W}=p.campo||CAMPO;
      const b = p.balon.p;
      const estrecho=lim((1.25-cam.aspect)/.86,0,1);
      if(L>64){
        // Cámara de transmisión a distancia constante de la jugada. Con un
        // balón largo anticipa el recorrido y abre el plano de forma gradual.
        const v=p.balon.dueno?.v||p.balon.v;
        const x=lim(b.x+v.x*(.24-.15*estrecho),-L/2+5,L/2-5);
        const z=lim(b.z+v.z*.13,-W/2+2,W/2-2);
        const altura=18+estrecho*11;
        // Al acercarnos a la banda, ganar altura sin atravesar la cubierta.
        const fondo=z+32-estrecho*6;
        const exceso=Math.max(0,fondo-W/2-6);
        mira.set(x,.7,z-exceso*.06);
        pos.set(x*.96,altura+exceso*.51,fondo-exceso);
        tv(cam,p,dt,estrecho,3.4+estrecho*3,5+estrecho*4);
        return;
      }
      if(estrecho>0){
        const x=lim(b.x+p.balon.v.x*.1,-L/2+2,L/2-2);
        mira.set(x,.5,b.z*(.35+.57*estrecho));
        pos.set(x,12+20*estrecho,W/2+8.5);
        tv(cam,p,dt,estrecho,4+6*estrecho,5+8*estrecho);
        return;
      }
      const cerca = lim(b.z/(W/2),0,1);
      const margen = 9 - 5*cerca;
      mira.set(lim(b.x + p.balon.v.x*.12, -L/2+margen, L/2-margen), .5, b.z*(.35+.56*cerca*cerca));
      pos.set(mira.x * .92, 12 + 3*cerca*cerca, W / 2 + 8.5);
      tv(cam,p,dt,estrecho,2.2,3);
    },
  },
  jugador: {
    nombre: 'Jugador', fov: 52,
    actualizar(cam, dt, { partido: p }) {
      const j = p.activo, a = j.ataca;
      const b = p.balon.p;
      mira.set(j.p.x + a * 7, 0.9, j.p.z * 0.85 + b.z * 0.15);
      pos.set(j.p.x - a * 7.5, 3.4, j.p.z * 0.92);
      aplicar(cam, 4, 5, dt);
    },
  },
  tactica: {
    nombre: 'Táctica', fov: 38,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      const {largo:L,ancho:W}=p.campo||CAMPO;
      const alturaCampo=L>64?(W/2+4.5)/Math.tan(cam.fov*Math.PI/360):66;
      cam.up.set(0, 0, -1);
      // Cenital sin inclinación. En vertical acompaña la banda en vez de
      // alejarse hasta que los jugadores parezcan puntos.
      const extremo = Math.max(0,L/2-alturaCampo*Math.tan(cam.fov*Math.PI/360)*cam.aspect*.75);
      mira.set(b.x * Math.max(L>64?0:.25,extremo/(L/2)), 0, b.z * (L>64?0:.1));
      pos.set(mira.x, alturaCampo, mira.z + 0.01);
      aplicar(cam, 2, 2, dt);
      const radio = (cam.position.y-b.y)*Math.tan(cam.fov*Math.PI/360)*cam.aspect*.79;
      const x=lim(cam.position.x,b.x-radio,b.x+radio);
      if(x!==cam.position.x){
        cam.position.x=x;
        cam.userData.mira.x=x;
        cam.lookAt(cam.userData.mira);
      }
    },
  },
  arco: {
    nombre: 'Detrás del arco', fov: 44,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      // Mira desde detrás del arco al que va el balón (o al que ataca quien lo tiene)
      const L=(p.campo||CAMPO).largo;
      const due = p.balon.dueno || p.balon.ultimo;
      let lado = Math.sign(b.x) || 1;
      if (due && Math.abs(b.x) < 12) lado = due.ataca;
      if (Math.abs(b.x) > 14 || cam.userData.primera) {
        // Un corte entre cabeceras evita que la cámara atraviese el campo.
        if (lado !== cam.userData.lado) cam.userData.primera = true;
        cam.userData.lado = lado;
      }
      const s = cam.userData.lado;
      pos.set(s * (L / 2 + 8), 3.6, lim(b.z * 0.25, -4, 4));
      mira.set(b.x, Math.max(0.6, b.y), b.z);
      aplicar(cam, 3, 5, dt, b);
    },
  },
  balon: {
    nombre: 'Balón', fov: 58,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon;
      const v = rumbo.set(b.v.x, 0, b.v.z);
      if (v.lengthSq() < 4) { const j = b.dueno || p.activo; v.set(j.ataca, 0, 0); }
      v.normalize();
      const d = cam.userData.dir || v.clone();
      if (cam.userData.primera) d.copy(v);
      else {
        // El lerp normalizado se bloquea si una atajada devuelve la pelota a 180°.
        const giro = Math.atan2(d.x*v.z-d.z*v.x,d.dot(v)) * (1-Math.exp(-2.5*dt));
        const c=Math.cos(giro),s=Math.sin(giro);
        d.set(d.x*c-d.z*s,0,d.x*s+d.z*c);
      }
      cam.userData.dir = d;
      pos.set(b.p.x - d.x * 5.5 + d.z * 1.2, 2.5 + b.p.y * 0.6, b.p.z - d.z * 5.5 - d.x * 1.2);
      mira.set(b.p.x + d.x * 2.5, 0.3 + b.p.y * 0.8, b.p.z + d.z * 2.5);
      aplicar(cam, 7, 9, dt, b.p);
    },
  },
  dron: {
    nombre: 'Dron', fov: 48,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      if(p.estado==='gol' && p.festejo){
        // Orbitar alrededor del grupo y dejar aire para el salto del goleador.
        const j=p.festejo.figura,s=j.ataca,t=p.t-p.tGol;
        const d=cam.aspect<1?8.5:5.9;
        const a=.52+.23*(t-1.2);
        mira.set(j.p.x,1.25,j.p.z);
        pos.set(j.p.x-s*d*Math.sin(a),2.55,j.p.z+Math.sign(p.festejo.z||1)*Math.cos(a)*d);
        aplicar(cam,8,10,dt,mira);
        return;
      }
      cam.userData.ang = (cam.userData.ang ?? 0.6) + dt * 0.18;
      const a = cam.userData.ang;
      mira.set(b.x, 0.5, b.z);
      const {largo:L,ancho:W}=p.campo||CAMPO;
      const x=b.x+Math.cos(a)*20,z=b.z+Math.sin(a)*20;
      const bordeX=L/2+6,bordeZ=W/2+6;
      const cx=lim(x,-bordeX,bordeX),cz=lim(z,-bordeZ,bordeZ);
      pos.set(cx,11+.62*Math.hypot(x-cx,z-cz),cz);
      aplicar(cam, 2.5, 3, dt, b);
    },
  },
};
