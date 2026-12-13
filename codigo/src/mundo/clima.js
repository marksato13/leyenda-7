import * as THREE from 'three';
import { CANCHA7 } from '../config.js';
import { frenadoCesped, reboteCesped } from '../motor/fisica.js';
import { conectarCompartir } from '../juego/compartir.js';

const ambientes = {
  Despejado: {luz:3.1, sol:'#ffe2bd', cielo:'#b9cad8', cerca:180, lejos:700, humedad:0, viento:0, cesped:'#ffffff', rugosidad:.92},
  Lluvia: {luz:1.55, sol:'#c3dcff', cielo:'#899fae', cerca:12, lejos:110, humedad:1, viento:.65, cesped:'#bddbde', rugosidad:.34},
  Noche: {luz:1.15, sol:'#c3d4ff', cielo:'#08162d', cerca:24, lejos:118, humedad:0, viento:0, cesped:'#c7d5ff', rugosidad:.73},
  Calor: {luz:4.1, sol:'#ffca87', cielo:'#f5cf9e', cerca:34, lejos:162, humedad:0, viento:-.24, cesped:'#fff4c3', rugosidad:1}
};

export function crearClima({partido,escena,renderer,sol,eventos}) {
  const nav = document.createElement('nav');
  nav.id = 'ambiente';
  nav.setAttribute('aria-label','Clima, grabación y audio');
  nav.innerHTML = `<style>
    #ambiente{position:fixed;display:flex;align-items:center;gap:4px;background:#151f31f5;padding:5px;border-radius:12px;z-index:20;color:white;font:600 13px system-ui;white-space:nowrap;max-width:calc(100vw - 32px);flex-wrap:wrap;justify-content:flex-end}
    #ambiente[hidden]{display:none}
    #ambiente :is(button,select){border:1px solid #ffffff36;background:#151f31;color:#fff;border-radius:8px;padding:8px 10px;font:inherit;cursor:pointer}
    #ambiente button:first-of-type,#ambiente button[aria-pressed=true],#ambiente :is(button,select):hover{background:#c31736}
    #ambiente :focus-visible{outline:2px solid white;outline-offset:1px}
    #ambiente output{position:absolute;top:110%;background:#151f31f5;border-left:4px solid #c31736;border-radius:6px;padding:9px 14px;right:0;pointer-events:none;white-space:normal;width:max-content;max-width:80vw}
    #ambiente output:empty{display:none}
    #ambiente textarea{width:min(400px,70vw);height:84px;pointer-events:auto;font:inherit}
    @media(max-width:980px){#ambiente :is(button,select){padding:6px 7px;font-size:12px}}
    </style><select aria-label="Clima">${Object.keys(ambientes).map(x=>'<option>'+x+'</option>').join('')}</select>
    <button>Grabar WebM</button><button>Compartir</button><button title="Descargar captura con marcador">Foto PNG</button><button aria-pressed="false">Silenciar</button><output aria-live="polite"></output>`;
  document.body.append(nav);
  const selector = nav.querySelector('select'), estado = nav.querySelector('output');
  let aviso;
  function anunciar(texto) {
    estado.replaceChildren(texto);
    clearTimeout(aviso);
    if (typeof texto === 'string') aviso=setTimeout(()=>estado.replaceChildren(),3500);
  }
  const capturar = conectarCompartir({nav,renderer,partido,anunciar});
  let cielo = escena.getObjectByName('cielo');
  let suelo = escena.getObjectByName('cesped')?.material;
  escena.background = escena.fog.color.clone();
  const tint = sol.color.clone(), bruma = escena.fog.color.clone(), pasto = new THREE.Color();
  let perfil = ambientes.Despejado;
  function aplicar() {
    perfil = ambientes[selector.value];
    tint.set(perfil.sol); bruma.set(perfil.cielo); pasto.set(perfil.cesped);
    const estilo=escena.userData.look7;
    if(estilo?.tinte)tint.lerp(new THREE.Color(estilo.tinte),.74);
    if(estilo?.cesped){
      pasto.multiply(new THREE.Color(estilo.cesped));
      perfil={...perfil,rugosidad:Math.max(.16,Math.min(1,perfil.rugosidad+estilo.rugosidad))};
    }
    if (cielo) cielo.visible = selector.value === 'Despejado' || selector.value === 'Calor';
    // No interpolar los coeficientes físicos con el tiempo de dibujo.
    partido.balon.humedad = perfil.humedad;
    partido.balon.viento = perfil.viento;
  }
  selector.onchange = () => {
    const antes=perfil.humedad;
    aplicar();
    if(!antes&&perfil.humedad)eventos.emitir('lluvia',{});
    selector.blur();
    const freno=frenadoCesped(perfil.humedad).toFixed(2).replace('.',',');
    const bote=reboteCesped(perfil.humedad).toFixed(2).replace('.',',');
    anunciar((perfil.humedad?'La pelota patina más · ':'')+'Frenado '+freno+' m/s² · Rebote '+bote);
  };
  eventos.on('inicio',aplicar);
  eventos.on('estiloVisual',aplicar);
  aplicar();

  let campo=escena.userData.campo||CANCHA7;
  function gotas(campo){
    const ancho=campo.largo+26,fondo=campo.ancho+24;
    const cantidad=Math.round(2100*ancho*fondo/(90*64));
    const datos=new Float32Array(cantidad*6);
    for(let i=0;i<datos.length;i+=6){
      const x=(Math.random()-.5)*ancho,y=Math.random()*25,z=(Math.random()-.5)*fondo;
      datos[i]=x;datos[i+3]=x+.028;
      datos[i+1]=datos[i+4]=y;datos[i+2]=datos[i+5]=z;
    }
    return new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(datos,3));
  }
  const lluvia = new THREE.LineSegments(gotas(campo),new THREE.LineBasicMaterial({color:'#d7efff',transparent:true,opacity:0,depthWrite:false}));
  // Mantener densidad constante en toda la cancha. Animar ambos extremos con
  // una sola fase GPU evita reenviar miles de vértices en cada cuadro.
  const caida={value:0};
  lluvia.name='lluvia';
  lluvia.material.onBeforeCompile=shader=>{
    shader.uniforms.caida=caida;
    shader.vertexShader='uniform float caida;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.y=mod(position.y-caida,25.0)-.37*float(gl_VertexID%2);');
  };
  lluvia.visible = false;
  escena.add(lluvia);
  const reducir = matchMedia('(prefers-reduced-motion: reduce)');

  actualizar.actualizarEscena=()=>{
    cielo=escena.getObjectByName('cielo');
    suelo=escena.getObjectByName('cesped')?.material;
    const nuevo=escena.userData.campo||CANCHA7;
    if(nuevo!==campo){
      lluvia.geometry.dispose();
      lluvia.geometry=gotas(nuevo);
      campo=nuevo;
    }
    aplicar();
    escena.fog.color.copy(bruma);
    escena.fog.near=perfil.cerca;escena.fog.far=perfil.lejos;
    if(suelo){suelo.color.copy(pasto);suelo.roughness=perfil.rugosidad}
  };
  return actualizar;
  function actualizar(dt) {
    capturar();
    const k = reducir.matches ? 1 : 1-Math.exp(-4*(dt||.016));
    sol.color.lerp(tint,k);
    sol.intensity += (perfil.luz-sol.intensity)*k;
    escena.background.lerp(bruma,k);
    escena.fog.color.lerp(bruma,k);
    escena.fog.near += (perfil.cerca-escena.fog.near)*k;
    escena.fog.far += (perfil.lejos-escena.fog.far)*k;
    if (suelo) {
      suelo.color.lerp(pasto,k);
      suelo.roughness += (perfil.rugosidad-suelo.roughness)*k;
    }
    lluvia.material.opacity += (.38*perfil.humedad-lluvia.material.opacity)*k;
    lluvia.visible = lluvia.material.opacity > .005;
    if (!renderer.cpu && lluvia.visible && !reducir.matches) {
      caida.value=(caida.value+14*(dt||0))%25;
    }
  };
}
