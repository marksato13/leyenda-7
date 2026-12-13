// Preferencias comunes a los dos jugadores. Se aplican juntas al confirmar.
import { NARRADOR } from '../config.js';
import { ajustarMezcla } from '../audio/mezcla.js';
const CLAVE = 'leyenda7.controles.1';
const opciones = [
  ['asistenciaPase','Pase corto', [
    ['normal','Normal','Apunta a un compañero o suelta la dirección para buscar un pase seguro.'],
    ['guiada','Guiado','Ayuda a elegir un compañero libre aunque apuntes un poco desviado.'],
    ['manual','Manual','El pase sale en la dirección que marques. Con el ratón puedes elegir al receptor.']
  ]],
  ['cambioDefensa','Cambio en defensa', [
    ['auto','Automático','El equipo selecciona al defensor cercano. Puedes cambiar con Q o Cambiar.'],
    ['manual','Manual','Mantienes al defensor hasta pulsar Q o Cambiar. En ataque sigues al receptor.']
  ]],
  ['tiempoCarga','Carga del remate', [
    [.9,'Normal · 0,90 s','Tiempo para alcanzar la máxima potencia al mantener el tiro.'],
    [.65,'Rápida · 0,65 s','Carga antes para rematar en espacios reducidos.'],
    [1.15,'Precisa · 1,15 s','Más margen para graduar los remates y penales.']
  ]],
  ['zonaMando','Zona muerta del mando', [
    [.22,'Normal · 22 %','Ignora los movimientos pequeños de la palanca física.'],
    [.1,'Sensible · 10 %','Reacciona a toques muy cortos de la palanca física.'],
    [.32,'Amplia · 32 %','Útil si tu jugador se mueve solo con el mando en reposo.']
  ]],
  ['sprintTactil','Carrera táctil', [
    [.84,'Normal · 84 %','Corre al acercar la palanca al borde.'],
    [.65,'Temprana · 65 %','Necesitas menos recorrido del pulgar para correr.'],
    [.97,'Al borde · 97 %','Puedes driblar con más recorrido antes de acelerar.']
  ]]
];

export function conectarAjustes(partido,entrada,cancelar){
  const panel=document.getElementById('controles7');
  const form=panel.querySelector('form');
  const lista=form.querySelector('.opciones7');
  const muestra=NARRADOR.gol?.at(-1);
  let detener=()=>{};
  const campos=opciones.map(([clave,titulo,valores])=>{
    const fila=document.createElement('div');
    const id='ctrl-'+clave;
    fila.innerHTML=`<label for="${id}">${titulo}</label>
      <select id="${id}" name="${clave}" aria-describedby="${id}-ayuda"></select>
      <small id="${id}-ayuda"></small>`;
    lista.append(fila);
    const selector=fila.querySelector('select');
    for(const [v,texto] of valores)selector.add(new Option(texto,String(v)));
    const elegido=()=>valores[selector.selectedIndex]||valores[0];
    selector.onchange=()=>{fila.querySelector('small').textContent=elegido()[2]};
    return {
      mostrar(datos){
        selector.value=String(valores.find(([v])=>datos?.[clave]===v)?.[0]??valores[0][0]);
        selector.onchange();
      },
      leer(){return [clave,elegido()[0]]}
    };
  });
  if(muestra){
    const radio=document.createElement('section');
    radio.className='sonido7';
    radio.setAttribute('aria-label','Volumen del partido');
    radio.innerHTML=`<div><span><b>Voz de MARK</b><small>Clon de voz · Lima, Perú</small></span>
      <button id="oirGol7" type="button">▶ Oír gol</button></div>`;
    lista.prepend(radio);
    const boton=radio.querySelector('button');
    let audio;
    detener=()=>{
      if(audio){audio.pause();audio=null}
      boton.textContent='▶ Oír gol';
    };
    for(const [clave,nombre] of [['voz','Narración'],['cancha','Estadio']]){
      const fila=document.createElement('label');
      fila.innerHTML=`<span>${nombre}</span><input type="range" min="0" max="100" step="5"
        id="mezcla-${clave}" aria-label="${nombre}"><output for="mezcla-${clave}"></output>`;
      radio.append(fila);
      const rango=fila.querySelector('input');
      rango.oninput=()=>{
        fila.querySelector('output').value=rango.value+' %';
        if(clave!=='voz')return;
        boton.disabled=!rango.valueAsNumber;
        if(boton.disabled)detener();
        if(audio)audio.volume=.85*rango.valueAsNumber/100;
      };
      campos.push({
        mostrar(datos){
          rango.value=Number.isFinite(datos?.[clave])?datos[clave]:100;
          rango.oninput();
        },
        leer:()=>[clave,rango.valueAsNumber]
      });
    }
    boton.onclick=()=>{
      if(audio){detener();return}
      const a=audio=new Audio(muestra);
      a.volume=.85*radio.querySelector('#mezcla-voz').valueAsNumber/100;
      boton.textContent='■ Detener';
      a.onended=()=>{if(a===audio)detener()};
      a.play().catch(()=>{if(a===audio){detener();boton.textContent='Reintentar'}});
    };
    for(const id of ['personalizar7','tituloControles7','ajustarT']){
      document.getElementById(id).textContent='Controles y voz';
    }
    panel.querySelector('p').textContent='Ajusta el volumen de la voz y de la cancha por separado. Guarda los cambios para aplicarlos al partido.';
  }
  const mostrar=datos=>campos.forEach(c=>c.mostrar(datos));
  function aplicar(){
    const valores=Object.fromEntries(campos.map(c=>c.leer()));
    const {asistenciaPase,cambioDefensa,tiempoCarga,zonaMando,sprintTactil}=valores;
    Object.assign(partido,{asistenciaPase,cambioDefensa,tiempoCarga,sprintTactil});
    entrada.zonaMando=zonaMando;
    if(muestra)ajustarMezcla(valores.voz,valores.cancha);
    return valores;
  }
  let datos;
  try{datos=JSON.parse(localStorage.getItem(CLAVE))}catch{}
  mostrar(datos);
  datos=aplicar();
  const abrir=()=>{
    cancelar();
    mostrar(datos);
    panel.showModal();
    panel.scrollTop=0;
    lista.scrollTop=0;
  };
  document.getElementById('personalizar7').onclick=abrir;
  document.getElementById('ajustarT').onclick=abrir;
  form.querySelector('.predeterminado7').onclick=()=>mostrar({});
  form.querySelector('.cerrar7').onclick=()=>panel.close();
  form.onsubmit=e=>{
    e.preventDefault();
    datos=aplicar();
    try{localStorage.setItem(CLAVE,JSON.stringify(datos))}catch{}
    panel.close();
  };
  panel.onclose=()=>{detener();cancelar();document.activeElement?.blur()};
}
