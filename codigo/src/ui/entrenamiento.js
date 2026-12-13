// Un mismo acceso ejecuta la orden de teclado o la de la pantalla táctil.
export function crearEntrenamiento({partido:p,hud,entrada,previa,pausa,bucle,pizarra,talentos,instinto,estilo}){
  const $=id=>document.getElementById(id);
  const menu=$('academia7'), barra=document.createElement('div');
  barra.id='jugadas7';
  barra.innerHTML=`<div class="cortos7">
    <button id="acciones7" aria-label="Mostrar más jugadas" aria-expanded="false" aria-controls="variantes7">
      <svg viewBox="0 0 30 24" width="25" height="21" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="6" cy="18" r="4"/><path d="M3 9L9 3M3 3L9 9M14 20Q27 20 24 5M19 11L24 4L29 10"/></svg><span>Jugadas</span>
    </button>
    <button id="enganar7" title="Pedir una carrera de engaño">Engaño</button>
    <button id="mirada7" title="Ver líneas de pase · 9">Instinto</button>
  </div>
  <div id="variantes7" hidden>
    <button id="trazar7">Pizarra</button><button id="combinar7" title="Pases ensayados · Shift + J">Combo</button>
    <button id="activar7">Talento</button>
    <button id="pieIzq7" title="Pierna izquierda" aria-pressed="false">Pie izq.</button>
    <button id="pieDer7" title="Pierna derecha" aria-pressed="false">Pie der.</button>
  </div>`;
  document.body.append(barra);
  const boton=$('acciones7'),variantes=$('variantes7'),temporizador=$('mirada7');
  const ver=abierto=>{
    boton.setAttribute('aria-expanded',String(abierto));variantes.hidden=!abierto;
    boton.setAttribute('aria-label',abierto?'Cerrar jugadas':'Mostrar más jugadas');
  };
  const clic=(id,accion)=>{
    $(id).onclick=()=>{$(id).blur();accion()};
  };
  const mostrar=()=>{menu.showModal();menu.scrollTop=0};
  $('escuela7').disabled=false;
  clic('escuela7',mostrar);clic('escuelaT',mostrar);
  clic('atrasEscuela7',()=>menu.close());
  clic('ensayo7',()=>{menu.close();pizarra.abrir(true,previa.forma)});
  clic('arbol7',()=>{menu.close();talentos.abrir()});
  clic('personal7',()=>{menu.close();estilo.abrir()});
  clic('acciones7',()=>ver(variantes.hidden));
  function rutas(){
    if(!['juego','reanudar'].includes(p.estado)||p.estado==='reanudar'&&p.reanuda.tipo==='penal'){
      hud.avisar('Pizarra disponible en juego o antes de un saque','',1.6);return
    }
    ver(false);
    if(!bucle.pausa)pausa();
    pizarra.abrir();
  }
  function pie(signo){
    p.elegirPie(signo);
    hud.avisar(p.pie===1?'Pie derecho':p.pie===-1?'Pie izquierdo':'Pies automáticos','',.8);
    reflejar();
  }
  function activar(tipo){
    if(bucle.pausa||p.autopiloto)return;
    if(tipo==='combo')pizarra.combo();
    if(tipo==='engano')pizarra.engano();
    if(tipo==='instinto')instinto.activar();
    if(tipo==='talento')talentos.activar();
    ver(false);
  }
  clic('pieIzq7',()=>pie(-1));clic('pieDer7',()=>pie(1));
  clic('rutasT',rutas);clic('trazar7',rutas);
  clic('enganar7',()=>activar('engano'));clic('combinar7',()=>activar('combo'));
  clic('activar7',()=>activar('talento'));clic('mirada7',()=>activar('instinto'));
  function leer(){
    const tecla=entrada.pulsado;
    if(tecla('Digit7')||!p.dosLocal&&tecla('KeyM')){rutas();return}
    if(tecla('Digit8')||!p.dosLocal&&tecla('KeyN'))activar('engano');
    if(tecla('Digit9'))activar('instinto');
    if(tecla('Digit0'))activar('talento');
    if(tecla('Pad14')&&entrada.codigo('Pad5')||tecla('Numpad1')||!p.dosLocal&&tecla('Comma'))pie(-1);
    if(tecla('Pad15')&&entrada.codigo('Pad5')||tecla('Numpad3')||!p.dosLocal&&tecla('Period'))pie(1);
    if(tecla('KeyJ')&&(entrada.codigo('ShiftLeft')||!p.dosLocal&&entrada.codigo('ShiftRight'))){
      p.mando.pase=false;activar('combo');
    }
  }
  let anterior=null,segundos=-1,estado='',sig=0;
  function reflejar(){
    if(p.pie===anterior)return;
    anterior=p.pie;
    $('pieIzq7').setAttribute('aria-pressed',String(p.pie===-1));
    $('pieDer7').setAttribute('aria-pressed',String(p.pie===1));
    boton.lastElementChild.textContent=p.pie===1?'Pie der.':p.pie===-1?'Pie izq.':'Jugadas';
  }
  function actualizar(){
    instinto.pintar();
    const ocultar=bucle.pausa||p.autopiloto||p.estado==='gol'||p.estado==='final';
    if(ocultar!==barra.hidden)barra.hidden=ocultar;
    if(ocultar)return;
    reflejar();
    const queda=instinto.restante;
    if(queda!==segundos){
      segundos=queda;temporizador.textContent=queda?'Ver · '+queda+' s':'Instinto';
      temporizador.disabled=queda>0;
    }
    if(variantes.hidden||performance.now()<sig)return;
    sig=performance.now()+150;
    const t=talentos.estado(),txt=t.activo?'Activo':t.restante?t.restante+' s':'Talento';
    if(estado!==txt){
      estado=txt;$('activar7').textContent=txt;
    }
    $('activar7').title=t.nombre+' · 0';
  }
  const limpiar=()=>{instinto.cancelar();ver(false)};
  return {actualizar,rutas,leer,limpiar};
}
