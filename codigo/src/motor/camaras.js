// camaras.js — Director de cámaras y dibujo en varias ventanas a la vez.
//
// Cada «vista» es una función que, cuadro a cuadro, dice dónde poner la cámara y a qué mirar.
// El director dibuja una vista principal a pantalla completa y, en modo mosaico,
// otras dos en recuadros (picture-in-picture) con setViewport + setScissor.

import * as THREE from 'three';

export class Director {
  constructor(renderer, escena, vistas) {
    this.ejes = { adelante:new THREE.Vector3(), derecha:new THREE.Vector3() };
    this.renderer = renderer;
    this.escena = escena;
    this.vistas = vistas;                       // { clave: { nombre, fov, actualizar(cam, dt, estado) } }
    this.claves = Object.keys(vistas);
    this.camaras = {};
    for (const k of this.claves) {
      const cam = new THREE.PerspectiveCamera(vistas[k].fov || 45, 16 / 9, 0.1, 3000);
      cam.userData.mira = new THREE.Vector3();
      cam.userData.primera = true;
      this.camaras[k] = cam;
    }
    this.principal = this.claves[0];
    this.recuadros = [this.claves[2], this.claves[3]];
    this.mosaico = false;
    this.automatico = false;   // el director elige solo según lo que pasa
    this.forzada = null;       // { clave, hasta } — toma impuesta por un evento
    this.reloj = 0;
  }

  get activa() { return this.forzada ? this.forzada.clave : this.principal; }
  get camaraActiva() { return this.camaras[this.activa]; }

  elegir(clave) {
    if (!this.vistas[clave]) return;
    const i = this.recuadros.indexOf(clave);
    if (i >= 0) this.recuadros[i] = this.principal;   // intercambia con el recuadro
    this.principal = clave;
    this.forzada = null;
  }
  siguiente() { this.elegir(this.claves[(this.claves.indexOf(this.principal) + 1) % this.claves.length]); }

  // Toma automática durante unos segundos (tiro, gol). Solo si el modo director está activo.
  tomar(clave, segundos) {
    if (!this.automatico) return;
    const corte = this.activa !== clave;
    this.forzada = { clave, hasta: this.reloj + segundos };
    // Una atajada que prolonga el plano del tiro no debe reiniciar su barrido.
    if (corte) this.camaras[clave].userData.primera = true;
  }

  // Rectángulos en píxeles CSS: [{clave, x, y, w, h}] con y desde ARRIBA.
  rectangulos(ancho, alto) {
    const lista = [{ clave: this.activa, x: 0, y: 0, w: ancho, h: alto }];
    if (!this.mosaico) return lista;
    const vertical = alto > ancho;
    const m = 12;
    const w = Math.max(1, Math.floor(vertical
      ? Math.min(ancho * .46, (ancho - 3 * m) / 2)
      : Math.min(ancho * .24, 360, (alto - 64 - 2 * m) * 8 / 9)));
    const h = Math.round(w * 9 / 16);
    const otros = this.recuadros.filter((k) => k !== this.activa);
    if (otros.length < 2) otros.push(this.claves.find((k) => k !== this.activa && !otros.includes(k)));
    otros.slice(0, 2).forEach((clave, i) => {
      lista.push(vertical
        ? { clave, x: m + i * (w + m), y: alto - h - m - 70, w, h }
        : { clave, x: ancho - w - m, y: 64 + i * (h + m), w, h });
    });
    return lista;
  }

  actualizar(dt, estado) {
    this.reloj += dt;
    if (this.forzada && this.reloj > this.forzada.hasta) this.forzada = null;
    const cv = this.renderer.domElement;
    const w = cv.clientWidth, h = cv.clientHeight;
    const visibles = this.mosaico ? this.rectangulos(w,h) : null;
    for (const k of this.claves) {
      const cam = this.camaras[k];
      const rect = visibles?.find(r=>r.clave===k);
      if (visibles ? !rect : k!==this.activa) { cam.userData.primera = true; continue; }
      // Calcular el encuadre con las dimensiones de este cuadro, incluso al girar el móvil.
      const aspecto = rect ? rect.w / rect.h : w / h;
      if (aspecto > 0 && Number.isFinite(aspecto) && cam.aspect !== aspecto) {
        if ((cam.aspect<1)!==(aspecto<1)) cam.userData.primera = true;
        cam.aspect = aspecto;
        cam.updateProjectionMatrix();
      }
      this.vistas[k].actualizar(cam, dt, estado);
      cam.userData.primera = false;
    }
  }

  // cine (opcional): posproceso para la vista principal; los recuadros se dibujan directo.
  dibujar(dt = 0) {
    const r = this.renderer, cv = r.domElement;
    const ancho = cv.clientWidth, alto = cv.clientHeight;
    // En el plano general la sombra puede reutilizarse durante un cuadro.
    // Las cámaras cercanas y el modo cine siempre reciben la pose actual.
    const general = !this.cine && !this.mosaico && (this.activa==='tv'||this.activa==='tactica');
    if(!general || this.ultimaSombra==null || this.reloj-this.ultimaSombra>=.029 || this.vistaSombra!==this.activa){
      r.shadowMap.needsUpdate=true;
      this.ultimaSombra=this.reloj;this.vistaSombra=this.activa;
    }
    // La vista única ocupa el lienzo completo y no necesita recortes.
    if(!this.mosaico){
      const cam=this.camaraActiva;
      const aspecto=ancho/alto;
      if(aspecto>0&&isFinite(aspecto)&&cam.aspect!==aspecto){
        cam.aspect=aspecto;cam.updateProjectionMatrix();
      }
      r.setViewport(0,0,ancho,alto);
      if(this.cine)this.cine.dibujar(cam,dt);
      else r.render(this.escena,cam);
      return;
    }
    const rects = this.rectangulos(ancho, alto);
    rects.forEach((rect, i) => {
      const cam = this.camaras[rect.clave];
      const aspecto = rect.w / rect.h;
      if(cam.aspect!==aspecto){cam.aspect=aspecto;cam.updateProjectionMatrix()}
      if (i === 0 && this.cine) {
        r.setScissorTest(false);
        r.setViewport(0, 0, ancho, alto);
        this.cine.dibujar(cam, dt);
        return;
      }
      r.setScissorTest(true);
      const y = alto - rect.y - rect.h;      // WebGL cuenta desde abajo
      r.setViewport(rect.x, y, rect.w, rect.h);
      r.setScissor(rect.x, y, rect.w, rect.h);
      r.render(this.escena, cam);
    });
    r.setScissorTest(false);
  }

  // Dirección «arriba de la pantalla» y «derecha» proyectadas en el césped (para mover al jugador).
  ejesPantalla() {
    if(this.renderer.cpu){
      const arriba=this.renderer.vertical;
      this.ejes.adelante.set(arriba?1:0,0,arriba?0:-1);
      this.ejes.derecha.set(arriba?0:1,0,arriba?1:0);
      return this.ejes;
    }
    const cam = this.camaraActiva;
    const e = cam.matrixWorld.elements;
    const adelante = this.ejes.adelante.set(-e[8], 0, -e[10]);
    if (adelante.lengthSq() < 0.05) adelante.set(e[4], 0, e[6]);   // cámara cenital: usa su «arriba»
    adelante.normalize();
    this.ejes.derecha.set(-adelante.z, 0, adelante.x);
    return this.ejes;
  }
}

// Ayudante de suavizado: acerca «actual» a «meta» sin depender de los fps.
export function suavizar(actual, meta, rapidez, dt, primera) {
  if (primera) return actual.copy(meta);
  return actual.lerp(meta, 1 - Math.exp(-rapidez * dt));
}
