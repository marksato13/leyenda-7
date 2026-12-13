// Preferencias comunes a los dos jugadores. Se aplican juntas al confirmar.
import { NARRADOR, RELATOS } from '../config.js';
import { ajustarMezcla } from '../audio/mezcla.js';
const CLAVE = 'leyenda7.controles.1';
function leerAjustes(){
  try{return JSON.parse(localStorage.getItem(CLAVE))}catch{return null}
}
export function restaurarMezcla(){
  const datos=leerAjustes();
  const nivel=k=>Number.isFinite(datos?.[k])?Math.min(100,Math.max(0,datos[k])):100;
  ajustarMezcla(nivel('voz'),nivel('cancha'));
}
// Solo se ofrecen los audios disponibles. Los homenajes con nombres propios
// permanecen en la cabina para no atribuir una jugada a otro futbolista.
const catalogo = {
  'La jugada': {
    ajustado:'¡Un gol más va a haber!', parpadear:'¡No vale parpadear!',
    parada:'Siempre, siempre la pelotita parada', palo:'Los palos son así…',
    nada:'Aquí no pasa nada', tiempo:'El tiempo pasa y no se detiene',
    libre:'Tiro libre', madera:'Al poste', agua:'Lluvia', reflejos:'Atajada'
  },
  'Gol y cierre': {
    area:'¡Ahí, en el área, de goleador!', animas:'En el rincón de las ánimas',
    patria:'Se lo canto a mi patria', siete:'El siete de Perú',
    hora:'La hora es la hora', chile:'Acéptalo, Chile, Perú fue más'
  },
  'Clásicos · solo para escuchar': {
    ramon:'¡Era hoy, Ramón!', alturas:'Gloria al Perú en las alturas',
    farfan:'Jefferson Agustín Farfán Guadalupe…', cubillas:'Ya vienen los goles de Cubillas',
    nosganan:'¡No nos ganan!', clasificar:'Matemáticamente todavía podemos clasificar'
  },
  'Final · 1994': {anuncio:'Pragmatic y Holistec',benchips:'¡Gol Benchips!'}
};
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
    const selector=document.createElement('select');
    selector.id='frases7';
    selector.setAttribute('aria-label','Frases de MARK');
    selector.add(new Option('Gol de la tribuna',''));
    const pistas=new Map([['',muestra]]);
    for(const [titulo,frases] of Object.entries(catalogo)){
      const grupo=document.createElement('optgroup');
      grupo.label=titulo;
      for(const [clave,texto] of Object.entries(frases)){
        if(!RELATOS[clave])continue;
        pistas.set(clave,RELATOS[clave]);
        grupo.append(new Option(texto,clave));
      }
      if(grupo.childElementCount)selector.append(grupo);
    }
    const nombres={inicio:'Inicio',gol:'Gol',final:'Final',pase:'Pase',tiro:'Remate',
      atajada:'Atajada',poste:'Poste',salida:'Salida',falta:'Tiro libre',
      quite:'Recuperación',minuto:'Últimos minutos',lluvia:'Lluvia'};
    const base=document.createElement('optgroup');
    base.label='Relatos del partido';
    for(const [evento,etiqueta] of Object.entries(nombres)){
      const clips=NARRADOR[evento]||[];
      [clips.at(-1),...clips.slice(0,-1)].forEach((url,i)=>{
        if(!url||url===muestra)return;
        const clave=evento+'-'+(i+1);
        pistas.set(clave,url);
        base.append(new Option(etiqueta+(clips.length>1?' · '+(i+1):''),clave));
      });
    }
    if(base.childElementCount)selector.append(base);
    if(selector.options.length>1){
      const cabina=document.createElement('div');
      cabina.className='cabina7';
      cabina.innerHTML='<label for="frases7">Relatos peruanos</label><button type="button" aria-label="Siguiente frase">Siguiente ›</button>';
      cabina.insertBefore(selector,cabina.lastChild);
      radio.append(cabina);
      const ayuda=document.createElement('small');
      ayuda.setAttribute('aria-live','polite');
      cabina.append(ayuda);
      const describir=()=>{
        const item=selector.selectedOptions[0];
        const homenaje=item.parentElement.label==='Clásicos · solo para escuchar';
        ayuda.textContent=(selector.selectedIndex+1)+' de '+selector.options.length+' · '+
          (homenaje?'Homenaje exclusivo de este menú':item.text);
      };
      describir();
      selector.onchange=()=>{detener();describir()};
      cabina.querySelector('button').onclick=()=>{
        selector.selectedIndex=(selector.selectedIndex+1)%selector.options.length;
        detener();describir();
        boton.click();
      };
    }
    detener=()=>{
      if(audio){audio.pause();audio=null}
      boton.textContent=selector.value?'▶ Escuchar':'▶ Oír gol';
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
      const a=audio=new Audio(pistas.get(selector.value)||muestra);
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
  let datos=leerAjustes();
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
