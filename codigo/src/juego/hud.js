// hud.js — Marcador, reloj, nombre de la cámara, barra de potencia, avisos y ayuda.
// Es HTML encima del canvas: más nítido y más fácil de cambiar que dibujarlo en 3D.

import * as THREE from 'three';
import { EQUIPOS } from '../config.js';

const TEXTO_SALIDA = { banda: 'Saque de banda', corner: 'Tiro de esquina', meta: 'Saque de meta' };

export function crearHud(raiz, { partido, director, eventos }) {
  raiz.innerHTML = `
    <div class="marcador">
      <span class="eq"><i style="background:${EQUIPOS[0].camiseta}"></i>${EQUIPOS[0].corto}</span>
      <b class="goles" id="goles">0 – 0</b>
      <span class="eq">${EQUIPOS[1].corto}<i style="background:${EQUIPOS[1].camiseta}"></i></span>
      <span class="reloj" title="Minuto de partido y tiempo efectivo restante">
        <span id="parte7">1T</span><span id="reloj" title="Minuto de TV">00:00</span><span id="restante7" title="Tiempo efectivo restante"></span>
      </span>
    </div>
    <div class="camara"><span id="cam"></span><span class="pill" id="dir">Director</span></div>
    <div class="marcos" id="marcos"></div>
    <div class="potencia" id="potencia"><div></div></div>
    <div class="aviso" id="aviso"></div>
    <div class="ayuda" id="ayuda">
      <span><kbd>WASD</kbd> mover</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espacio</kbd> pase / quitar</span>
      <span><kbd>K</kbd> cargar tiro</span><span><kbd>Q</kbd> cambiar</span>
      <span class="mouse7">Ratón · Izq. pase / Der. tiro</span>
      <span class="cicloCamara"><kbd>V</kbd> cámara</span><span class="atajoPlano"><kbd>B</kbd> 2D / 3D</span><span><kbd>Z</kbd> zoom</span>
      <span><kbd>P</kbd> pausa</span>
    </div>`;
  const $ = (id) => raiz.querySelector('#' + id);
  const goles = $('goles'), reloj = $('reloj'), cam = $('cam'), dir = $('dir'), marcos = $('marcos');
  const potencia = $('potencia'), barra = potencia.firstElementChild, aviso = $('aviso'), ayuda = $('ayuda');
  const restante=$('restante7'),parte=$('parte7');
  let ultimoGol='', ultimoSegundo=-1, ultimaCamara='', faltaba=-1;
  let avisoHasta = 0, marcosAntes = '';

  const avisar = (texto, clase = '', seg = 1.8) => {
    aviso.textContent = texto; aviso.className = 'aviso visible ' + clase;
    avisoHasta = performance.now() + seg * 1000;
  };
  eventos.on('gol', ({ equipo, minuto }) => {
    if(partido.festejo){avisoHasta=0;aviso.className='aviso'}
    else avisar(`¡GOL! ${EQUIPOS[equipo].nombre} · ${minuto}'`, 'gol', 3);
  });
  eventos.on('salida', ({ tipo }) => avisar(TEXTO_SALIDA[tipo] || '', '', 1.4));
  eventos.on('atajada', () => avisar('¡Atajada!', '', 1.2));
  eventos.on('poste', () => avisar('¡Al palo!', '', 1.2));
  eventos.on('final', ({ marcador }) => avisar(`Final ${marcador[0]} – ${marcador[1]} · ${document.body.classList.contains('conTacto')?'☰ para volver':'R para jugar otra vez'}`, 'gol', 9999));
  // La charla se puede omitir antes del primer cuadro de juego.
  function actualizarMarcador() {
    const marcador = `${partido.marcador[0]} – ${partido.marcador[1]}`;
    if(ultimoGol!==marcador)goles.textContent=ultimoGol=marcador;
    const faltan=Math.max(0,Math.ceil(partido.duracion-partido.reloj-1e-8));
    if(faltan!==faltaba){
      faltaba=faltan;
      restante.textContent='−'+String(Math.floor(faltan/60)).padStart(2,'0')+':'+String(faltan%60).padStart(2,'0');
    }
    const tiempo=partido.estado==='final'?'FIN':partido.segundaParte?'2T':'1T';
    if(parte.textContent!==tiempo)parte.textContent=tiempo;
    const segundo=Math.floor(partido.minuto*60);
    if(segundo!==ultimoSegundo){reloj.textContent=partido.textoReloj;ultimoSegundo=segundo}
  }
  actualizarMarcador();
  eventos.on('inicio', () => {
    avisoHasta = 0; aviso.className = 'aviso';
    actualizarMarcador();
  });

  const v = new THREE.Vector3();
  return {
    alternarAyuda() { ayuda.classList.toggle('oculta'); },
    avisar,
    actualizar() {
      actualizarMarcador();
      const rotulo=director.renderer.arcade?'arcade':director.renderer.cpu?'plano2d':director.activa;
      if(ultimaCamara!==rotulo){ultimaCamara=rotulo;cam.textContent = director.renderer.arcade?'2D · Arcade':director.renderer.cpu?'2D · Táctica': `Cámara ${director.claves.indexOf(director.activa) + 1} · ${director.vistas[director.activa].nombre}`;
      }
      dir.classList.toggle('on', director.automatico);
      if (performance.now() > avisoHasta) aviso.classList.remove('visible');

      // Marcos y nombres de los recuadros del mosaico
      const cv = director.renderer.domElement;
      const rects = director.mosaico ? director.rectangulos(cv.clientWidth, cv.clientHeight).slice(1) : null;
      const html = !rects ? '' : rects.map((r) => `<div class="marco" data-clave="${r.clave}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"><span>${director.vistas[r.clave].nombre}</span></div>`).join('');
      if (html !== marcosAntes) { marcos.innerHTML = html; marcosAntes = html; }

      // Barra de potencia sobre el jugador activo
      const j = partido.activo;
      if (!director.renderer.cpu && partido.carga !== null && j) {
        v.set(j.p.x, 2.15, j.p.z).project(director.camaraActiva);
        potencia.style.left = ((v.x + 1) / 2) * cv.clientWidth + 'px';
        potencia.style.top = ((1 - v.y) / 2) * cv.clientHeight + 'px';
        barra.style.width = Math.round(partido.carga * 100) + '%';
        potencia.classList.add('visible');
      } else potencia.classList.remove('visible');
    },
  };
}
