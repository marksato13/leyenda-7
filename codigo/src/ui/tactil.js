/** Cada dedo conserva su propia captura hasta soltar o cancelar. */
export function conectarTactil(entrada, partido, acciones) {
  const pad=document.querySelector('#tactil'), cuerpo=document.body;
  pad.innerHTML=`<div class="palanca" role="group" aria-label="Arrastra para moverte. Al borde corres."><i></i></div>
    <div class="botonera" role="group" aria-label="Acciones del jugador">
      <button data-key="KeyU">Finta</button>
      <button data-key="KeyI" aria-label="Filtrar al espacio">Filtrar</button>
      <button data-key="KeyO">Centro</button>
      <button data-key="KeyQ">Cambiar</button>
      <button data-key="Space">Pase<small>o quite</small></button>
      <button data-key="KeyK" aria-label="Tiro. Mantén para cargar y suelta para rematar">Tiro<small>Mantén</small></button>
    </div>
    <div class="atajos">
      <button id="vistaT" aria-label="Cambiar cámara"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 10 22 6V18L15 14Z"/></svg></button>
      <button id="pausaT" aria-label="Pausa">Ⅱ</button>
    </div>
    <div id="descanso" hidden>
      <strong>Pausa</strong>
      <p class="textoTacto7">Arrastra la palanca al borde para correr. Mantén Tiro y suéltalo para rematar. Desliza Pase hacia arriba para filtrar o a la derecha para centrar.</p>
      <button id="seguirT">Seguir jugando</button><button id="rutasT">Pizarra viva</button><button id="escuelaT">Entrenamiento</button><button id="ajustarT" aria-haspopup="dialog">Ajustar controles</button><button id="manoT"></button><button id="faltaT">Tiro libre guiado</button><button id="menuT">Volver al menú</button>
    </div>`;
  const q=n=>pad.querySelector(n),mando=q('.palanca'),pomo=mando.firstChild,activos=new Map();
  const mas=document.createElement('button');
  mas.id='masT';mas.textContent='•••';mas.setAttribute('aria-label','Clima, sonido y grabación');
  mas.setAttribute('aria-controls','ambiente');cuerpo.append(mas);
  const desplegar=v=>{cuerpo.classList.toggle('extras',v);mas.setAttribute('aria-expanded',String(v))};
  mas.onclick=()=>{desplegar(!cuerpo.classList.contains('extras'));mas.blur()};
  let id=null,r,corriendo=false,preferencia='auto';
  const valido=e=>!pad.hidden && q('#descanso').hidden && e.button===0;
  function mover(e){
    if(id!==e.pointerId)return;
    const x=(e.clientX-r.left)/r.width*2-1,y=1-(e.clientY-r.top)/r.height*2;
    const d=Math.hypot(x,y),escala=Math.max(1,d);
    // Dos umbrales quitan el parpadeo del sprint al girar en el borde.
    const limite=partido.sprintTactil??.84;
    corriendo=d>(corriendo?limite-.11:limite);
    entrada.tactil(d<.12?0:x/escala,d<.12?0:y/escala,corriendo);
    mando.classList.toggle('corre',corriendo);
    pomo.style.transform='translate('+x/escala*r.width*.31+'px,'+(-y/escala*r.height*.31)+'px)';
  }
  mando.onpointerdown=e=>{
    if(id!==null||!valido(e))return;
    e.preventDefault();id=e.pointerId;r=mando.getBoundingClientRect();mando.setPointerCapture(id);mover(e);
  };
  mando.onpointermove=mover;
  function soltar(e){
    if(e&&e.pointerId!==id)return;
    id=null;corriendo=false;entrada.tactil(0,0,false);pomo.style.transform='';mando.classList.remove('corre');
  }
  mando.onpointerup=mando.onpointercancel=mando.onlostpointercapture=soltar;
  const botonFinta=q('[data-key=KeyU]');
  const botonCubrir=q('[data-key=KeyQ]');
  let presion=false,proteger=false;
  function actualizar(){
    if(pad.hidden)return;
    const rival=partido.balon.dueno;
    if(mando.classList.contains('cubriendo7')!==proteger)mando.classList.toggle('cubriendo7',proteger);
    const nombre=proteger||(rival&&rival===partido.activo&&!rival.arquero&&!partido.saqueCentro)?'Cubrir':'Cambiar';
    if(botonCubrir.textContent!==nombre)botonCubrir.textContent=nombre;
    const rotulo=presion||(rival&&rival.equipo!==partido.usuario&&!rival.sostiene)?'Presión':'Finta';
    if(botonFinta.textContent!==rotulo)botonFinta.textContent=rotulo;
  }
  function terminar(b,anular){
    if(b===botonFinta)presion=false;
    if(b===botonCubrir){proteger=false;mando.classList.remove('cubriendo7')}
    activos.delete(b);b.classList.remove('pulso');
    if(b.dataset.key!=='KeyK')return;
    b.firstElementChild.textContent='Mantén';
    if(anular){
      entrada.cancelar('KeyK');
      partido.carga=null;partido.mando.tiroMantiene=partido.mando.tiroSuelta=false;
      if(partido.primerToque?.tiro)partido.primerToque=null;
    }else entrada.simular('KeyK',false);
  }
  function pulsar(codigo){
    // Los toques rápidos generan un pulso sin soltar una tecla física en uso.
    if(entrada.codigo(codigo))return;
    entrada.simular(codigo,true);entrada.simular(codigo,false);
  }
  for(const b of pad.querySelectorAll('[data-key]')){
    const tecla=b.dataset.key;
    b.onpointerdown=e=>{
      if(!valido(e)||activos.has(b)||entrada.codigo(tecla))return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);activos.set(b,e.pointerId);
      b.punto=[e.clientX,e.clientY];
      if(b===botonFinta&&b.textContent==='Presión')presion=true;
      if(b===botonCubrir&&b.textContent==='Cubrir')proteger=true;
      if(tecla==='KeyK'){entrada.simular(tecla,true);b.firstElementChild.textContent='Suelta'}
      b.classList.add('pulso');
    };
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=e=>{
      if(activos.get(b)!==e.pointerId)return;
      if(e.type==='pointerup'&&tecla!=='KeyK'&&!(b===botonFinta&&presion)){
        const dx=e.clientX-b.punto[0],dy=b.punto[1]-e.clientY;
        if(tecla==='KeyQ'){
          if(Math.hypot(dx,dy)>24)pulsar('KeyU');
          else if(!proteger)pulsar('KeyQ');
        }
        else if(tecla==='Space')pulsar(dy>22&&dy>Math.abs(dx)?'KeyI':dx>22?'KeyO':'Space');
        else pulsar(tecla);
      }
      terminar(b,e.type!=='pointerup');
    };
    b.oncontextmenu=e=>e.preventDefault();
  }
  function cancelar(){
    soltar();for(const b of activos.keys())terminar(b,true);
    desplegar(false);
  }
  function activar(v){
    if(v===!pad.hidden)return;
    cancelar();pad.hidden=!v;cuerpo.classList.toggle('conTacto',v);
  }
  function lado(izq){
    pad.classList.toggle('zurdo',izq);
    q('#manoT').textContent=izq?'Palanca a la izquierda':'Palanca a la derecha';
  }
  try{lado(localStorage.getItem('leyenda7.zurdo')==='1')}catch{lado(false)}
  q('#manoT').onclick=()=>{
    const v=!pad.classList.contains('zurdo');lado(v);
    try{localStorage.setItem('leyenda7.zurdo',v?'1':'0')}catch{}
  };
  q('#vistaT').onclick=()=>{acciones.vista();q('#vistaT').blur()};
  q('#pausaT').onclick=q('#seguirT').onclick=()=>{acciones.pausa();document.activeElement.blur()};
  q('#faltaT').onclick=()=>{acciones.pausa();acciones.libre();document.activeElement.blur()};
  q('#menuT').onclick=acciones.menu;
  function modo(v){
    if(['auto','teclado','tactil'].includes(v)){
      preferencia=v;
      activar(v==='tactil'||(v==='auto'&&matchMedia('(pointer: coarse)').matches));
    }
    return preferencia;
  }
  modo('auto');
  addEventListener('keydown',e=>{
    if(preferencia==='auto'&&!e.repeat&&!e.target.closest?.('button,input,select,dialog')&&/^(Arrow|Key[WASDJKLQUIOT]|Space)/.test(e.code))activar(false);
  });
  addEventListener('pointerdown',e=>{
    if(preferencia==='auto'){
      if(e.pointerType==='touch'||e.pointerType==='pen')activar(true);
      else if(e.pointerType==='mouse'&&(cuerpo.classList.contains('menu')||e.target.closest('#juego')))activar(false);
    }
    if(!e.target.closest('#masT,#ambiente'))desplegar(false);
  },true);
  addEventListener('blur',cancelar);addEventListener('resize',cancelar);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelar()});
  new MutationObserver(()=>{if(cuerpo.matches('.menu,.repeticion'))cancelar()}).observe(cuerpo,{attributes:true,attributeFilter:['class']});
  new MutationObserver(cancelar).observe(document.querySelector('#libre'),{attributes:true,attributeFilter:['hidden']});
  return {modo,cancelar,actualizar,get presion(){return presion},get proteger(){return proteger},pausado(valor){
    cancelar();q('#descanso').hidden=!valor;
    q('#faltaT').disabled=['gol','final'].includes(partido.estado);
    pad.classList.toggle('enPausa',valor)
  }};
}
