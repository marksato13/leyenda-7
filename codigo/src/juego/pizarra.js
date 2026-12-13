import {JUGADOR} from '../config.js';

// Se guardan puestos de la plantilla, no referencias de una partida anterior.
// El cero designa siempre al dueño original del balón, nunca al arquero.
const DORSALES=[1,2,4,3,8,9,7,5,6,10,11];
const COLORES=['#ffdc7f','#9ef3ff','#ffaecc'];
const clave=n=>'leyenda7.pared.v1.'+n;
const valida=(s,n)=>Array.isArray(s)&&s.length<=4&&s.every((v,i)=>
  Number.isInteger(v)&&v>=0&&v<n&&(i?v!==s[i-1]:v!==0));
function cargar(n){
  try{
    const s=JSON.parse(localStorage.getItem(clave(n)));
    if(valida(s,n))return s;
  }catch{}
  return [4,0];
}
const apto=j=>!!j&&!j.expulsado&&!j.arquero;
const lim=(x,max)=>Math.max(-max,Math.min(max,x));
const distancia=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function punto(c,x,z){
  return {x:lim(x,c.largo/2-.45),z:lim(z,c.ancho/2-.45)};
}
function copiarRuta(r,c){
  const camino=[];
  for(const v of r){
    if(!Number.isFinite(v?.x)||!Number.isFinite(v?.z))continue;
    const pos=punto(c,v.x,v.z);
    if(!camino.length||distancia(camino.at(-1),pos)>.35)camino.push(pos);
    if(camino.length===512)break;
  }
  return camino;
}

export function crearPizarra(p,{avisar=()=>{},reanudar=()=>{}}={}){
  const guardadas={7:cargar(7),11:cargar(11)};
  const equipo=()=>p.equipos[p.usuario];
  const dueno=()=>p.estado==='reanudar'?p.reanuda?.sacador:p.balon.dueno;
  const permitido=()=>!p.autopiloto&&(p.estado==='juego'||(p.estado==='reanudar'&&p.reanuda.tipo!=='penal'));
  const direccion=new Map();
  let cadena=null,anzuelo=null,espera=0,vista;
  const fallo=texto=>{avisar(texto);return false};
  function guardar(s,n=equipo().length){
    if(!(n===7||n===11)||!valida(s,n))return false;
    guardadas[n]=s.slice();
    try{localStorage.setItem(clave(n),JSON.stringify(s))}catch{}
    return true;
  }
  function soltar(j){
    if(!direccion.delete(j))return;
    if(!p.manejado(j)){j.sprint=false;j.piensa=0}
    if(anzuelo?.corredor===j)anzuelo=null;
  }
  function cancelar(){
    for(const j of direccion.keys())soltar(j);
    cadena=anzuelo=null;
    espera=0;
  }
  // Coordenadas físicas x,z en metros. El motor conserva inercia, límites,
  // energía, contacto con el balón y fuera de juego, sin teletransportes.
  function ordenar(lista){
    if(!permitido()||!Array.isArray(lista)||lista.length>3)return false;
    if(lista.length&&(p.estado==='reanudar'?p.reanuda.equipo:p.balon.dueno?.equipo)===1-p.usuario)return false;
    const nuevas=new Map();
    for(const {i,ruta} of lista){
      const j=equipo()[i];
      if(!apto(j)||j===dueno()||j===p.activo||nuevas.has(j)||!Array.isArray(ruta))return false;
      const camino=copiarRuta(ruta,p.campo);
      if(!camino.length)return false;
      nuevas.set(j,{camino,paso:0,restante:24});
    }
    cancelar();
    for(const [j,r] of nuevas)direccion.set(j,r);
    return true;
  }
  function objetivo(j){
    return apto(j)&&j.equipo===p.usuario&&equipo()[j.i]===j;
  }
  function combo(){
    if(cadena){cadena=null;return fallo('Combinación cancelada')}
    const j=dueno(), pasos=guardadas[equipo().length];
    if(!permitido()||!objetivo(j)||j!==p.activo||j.accion)
      return fallo('Activa la combinación cuando controles la pelota');
    if(!pasos.length)return fallo('Prepara los pases en Pizarra viva');
    const lista=[j,...pasos.map(i=>i===0?j:equipo()[i])];
    if(lista.some((o,k)=>!objetivo(o)||o===lista[k-1]))
      return fallo('Revisa los receptores de tu combinación');
    cadena={lista,k:0,fase:'recibir',vence:p.t+6};
    p.carga=p.primerToque=p.paseEnCola=p.destinoEnCola=null;
    avisar('Pases · '+lista.map(o=>o.numero).join(' → '));
    return true;
  }
  function paseProgramado(){
    const m=p.mando, b=p.balon, c=cadena;
    if(m.tiroMantiene||m.tiroSuelta||m.pase||m.centro||m.filtrado||m.finta||m.cambiar||m.proteger){
      cadena=null;
      return;
    }
    const j=c.lista[c.k], receptor=c.lista[c.k+1];
    if(p.t>c.vence||!objetivo(j)||!objetivo(receptor)){
      cadena=null;avisar('Combinación interrumpida');return;
    }
    if(c.fase==='golpear'){
      if(b.dueno===j && j.accion?.tipo==='patada')return;
      if(b.dueno===j){cadena=null;return}
      c.fase='viaje';
      c.vence=p.t+5;
    }
    if(c.fase==='viaje'){
      if(!b.dueno&&b.ultimo===j)return;
      if(b.dueno!==receptor){cadena=null;avisar('Pase cortado');return}
      c.k++;
      if(c.k===c.lista.length-1){
        cadena=null;avisar('Combinación completa');return;
      }
      c.fase='recibir';
      c.vence=p.t+.6;
    }
    if(c.fase!=='recibir')return;
    const origen=c.lista[c.k],destino=c.lista[c.k+1];
    if(b.dueno!==origen||!objetivo(destino)){cadena=null;return}
    if(origen.accion)return;
    if(origen.distA(destino.p.x,destino.p.z)>(p.campo.largo>70?44:34)){
      cadena=null;avisar('Receptor demasiado lejos');return;
    }
    // El mismo golpeo que en un pase manual. Las intercepciones y las faltas
    // siguen vigentes y una entrada deliberada del usuario corta la secuencia.
    p.pasar(origen,destino);
    if(origen.accion?.receptor!==destino){cadena=null;return}
    if(c.lista[c.k+2]===origen&&!direccion.has(origen))origen.accion.pared=true;
    c.fase='golpear';
  }
  function engano(){
    const j=dueno();
    if(!permitido()||!objetivo(j))return fallo('Pide la carrera cuando tu equipo tenga el balón');
    if(espera>0)return fallo('Espera a que termine la carrera');
    if(direccion.size>=3)return fallo('Ya hay tres compañeros con ruta');
    let corredor,marca,puntaje=Infinity;
    for(const o of equipo()){
      if(!apto(o)||o===j||o===p.activo||o.accion||direccion.has(o))continue;
      const r=p.rivalMasCerca(o);
      const valor=Math.abs(o.distA(j.p.x,j.p.z)-12)+r.d+(o.p.x-j.p.x)*j.ataca*-.12;
      if(valor<puntaje){corredor=o;marca=r.j;puntaje=valor}
    }
    if(!corredor)return fallo('Sin compañeros libres');
    const lado=Math.abs(corredor.p.z)>p.campo.ancho*.34?-Math.sign(corredor.p.z):
      Math.sign(corredor.p.z-j.p.z)||1;
    const avanza=corredor.p.x*j.ataca>p.campo.largo/2-6?-1:1;
    const camino=[punto(p.campo,corredor.p.x+3*j.ataca,corredor.p.z-1.6*lado),
      punto(p.campo,corredor.p.x+avanza*9*j.ataca,corredor.p.z+10*lado)];
    direccion.set(corredor,{camino,paso:0,restante:3.5});
    // Solo reacciona una marca local con visión de la carrera. El usuario
    // rival, su portero y quien va a quitar la pelota conservan su decisión.
    anzuelo={corredor,marca:apto(marca)&&marca.distA(corredor.p.x,corredor.p.z)<11?marca:null};
    espera=3.5;
    avisar('Carrera de engaño · '+corredor.numero);
    return true;
  }
  function paso(dt){
    if(!cadena&&!direccion.size&&!espera)return;
    if(!permitido()){cancelar();return}
    if(p.estado!=='juego')return;
    espera=Math.max(0,espera-dt);
    const b=p.balon;
    if(cadena)paseProgramado();
    if(!direccion.size||p.saqueCentro)return;
    if((b.dueno||b.ultimo)?.equipo===1-p.usuario){
      cancelar();return;
    }
    for(const [j,r] of direccion){
      if(!objetivo(j)||j===p.activo||j===b.dueno||j===p.receptor||(r.restante-=dt)<=0)soltar(j);
    }
  }
  function mover(j){
    if(!direccion.size||p.estado!=='juego'||j.accion||j.expulsado||p.manejado(j))return false;
    const r=direccion.get(j);
    let tx,tz,vel;
    if(r){
      let meta=r.camino[r.paso];
      while(meta&&j.distA(meta.x,meta.z)<.72)meta=r.camino[++r.paso];
      if(!meta){soltar(j);return false}
      tx=meta.x;tz=meta.z;
      j.sprint=true;
      vel=JUGADOR.sprint*(r.paso===r.camino.length-1?Math.min(1,j.distA(tx,tz)/2):1);
    }else if(anzuelo?.marca===j&&j.distA(p.balon.p.x,p.balon.p.z)>5&&
      anzuelo.corredor.distA(j.p.x,j.p.z)<12){
      const o=anzuelo.corredor;
      tx=o.p.x+o.ataca*1.6;tz=o.p.z*.96;
      vel=JUGADOR.velocidad*.93;
    }else return false;
    const dx=tx-j.p.x,dz=tz-j.p.z,d=Math.max(.8,Math.hypot(dx,dz));
    j.quiere.set(dx*vel/d,0,dz*vel/d);
    return true;
  }
  function abrir(entrenamiento=false,forma){
    if(!entrenamiento&&!permitido())return fallo('Abre la pizarra durante el juego o antes de un saque');
    vista??=crearVista(p,api,guardadas,reanudar,avisar);
    return vista.abrir(entrenamiento,[...direccion].map(([j,r])=>({i:j.i,ruta:r.camino.slice(r.paso)})),forma);
  }
  const api={paso,mover,abrir,guardar,combo,engano,cancelar,ordenar,
    get abierta(){return !!vista?.abierta},
    get secuencia(){return guardadas[equipo().length].slice()},
    get enCombo(){return !!cadena},get enEngano(){return !!anzuelo},
    get cantidad(){return direccion.size}};
  p.pizarra=api;
  return api;
}

function crearVista(p,api,guardadas,reanudar,avisar){
  const panel=document.createElement('dialog');
  panel.id='pizarra7';
  panel.setAttribute('aria-labelledby','pv-titulo');
  panel.innerHTML=`
    <header><div><small>MARK &nbsp; / &nbsp; LEYENDA 7</small><h2 id="pv-titulo">Pizarra viva</h2></div>
    <button id="pv-cerrar" aria-label="Cerrar sin guardar">×</button></header>
    <div class="pv-cuerpo">
      <div class="pv-izq">
        <div class="pv-encabezado"><b id="pv-formato"></b><span>ATAQUE &nbsp; →</span></div>
        <div class="pv-campo" role="group" aria-label="Cancha táctica" aria-describedby="pv-guia">
          <svg viewBox="0 0 720 468" aria-hidden="true">
            <g stroke="#ffffff85" fill="none" stroke-width="2">
              <rect x="15" y="13" width="690" height="442" rx="2"/>
              <path d="M360 13V455 M15 106H123V362H15 M705 106H597V362H705 M15 175H51V293H15 M705 175H669V293H705 M15 210H4V258H15 M705 210H716V258H705 M123 185Q164 234 123 283 M597 185Q556 234 597 283"/>
              <circle cx="360" cy="234" r="60"/>
            </g>
            <g fill="#ffffffaa"><circle cx="360" cy="234" r="3"/><circle cx="87" cy="234" r="3"/><circle cx="633" cy="234" r="3"/></g>
            <g class="pv-lineas"></g><g class="pv-uniones"></g>
          </svg>
          <div class="pv-fichas"></div><div class="pv-ensayo"></div>
        </div>
        <div class="pv-pie"><span>● &nbsp; Tu equipo</span><span id="pv-rival">◆ &nbsp; Rival</span><span>◉ &nbsp; Inicio</span></div>
      </div>
      <div class="pv-panel">
        <div class="pv-tabs" role="group" aria-label="Tipo de jugada">
          <button id="pv-rutas">Rutas</button><button id="pv-pases">Pases</button>
        </div>
        <p id="pv-guia"></p>
        <div id="pv-lista"></div>
        <p id="pv-estado" role="status" aria-live="polite"></p>
        <div class="pv-editar"><button id="pv-atras">↶ Deshacer</button><button id="pv-limpiar">Borrar</button></div>
        <button id="pv-ensayar">▷ &nbsp; Ensayar jugada</button>
        <button id="pv-aplicar"></button>
      </div>
    </div>`;
  document.body.append(panel);
  const q=sel=>panel.querySelector(sel),campo=q('.pv-campo'),fichas=q('.pv-fichas'),
    lienzo=q('.pv-lineas'),ensayo=q('.pv-ensayo'),estado=q('#pv-estado');
  let practica,n,c,local,inicio,pases,modo,rutas,historial,seleccion,lapiz,animacion=0;
  const posicion=m=>({x:15+690*(.5+m.x/c.largo),y:13+442*(.5+m.z/c.ancho)});
  const situar=(el,m)=>{
    const {x,y}=posicion(m);
    el.style.left=x/7.2+'%';
    el.style.top=y/4.68+'%';
  };
  function coordenada(e){
    const r=campo.getBoundingClientRect();
    return punto(c,((e.clientX-r.left)*720/r.width-360)*c.largo/690,
      ((e.clientY-r.top)*468/r.height-234)*c.ancho/442);
  }
  const jugador=i=>i===0?inicio:local[i];
  function ficha(j,rival=false){
    const el=document.createElement(rival||j.arquero?'span':'button');
    el.className=rival?'pv-rival':j.arquero?'pv-arq':'pv-propio';
    if(!rival){
      el.dataset.i=j.i;
      el.textContent=j.numero;
      if(!j.arquero){
        el.setAttribute('aria-label','Dorsal '+j.numero+(j===inicio?' · Inicia la jugada':''));
        el.classList.toggle('pv-inicio',j===inicio);
        el.onclick=e=>{if(!e.detail)elegir(j.i)};
      }
    }
    situar(el,j.p);
    fichas.append(el);
  }
  // Al juntarse dos jugadores (en especial en el saque de centro) separa
  // solo las fichas táctiles. El punto unido a cada ficha sigue en la
  // coordenada real del futbolista y la ruta conserva esa referencia.
  function separarFichas(){
    if(!panel.open)return;
    const ancho=campo.clientWidth;
    if(!ancho)return;
    const lista=[...fichas.querySelectorAll('button')].map(b=>{
      const {x,y}=posicion(local[Number(b.dataset.i)].p);
      return {b,x,y,ox:x,oy:y};
    });
    const radio=((lista[0]?.b.offsetWidth||18)+3)*360/ancho;
    for(let k=0;k<7;k++){
      for(let i=0;i<lista.length;i++){
        const a=lista[i];
        for(let j=i+1;j<lista.length;j++){
          const b=lista[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
          if(d>=radio*2)continue;
          const m=radio-d/2;
          const x=d?m*dx/d:0,y=d?m*dy/d:m;
          a.x-=x;b.x+=x;a.y-=y;b.y+=y;
        }
      }
      for(const a of lista){
        a.x=Math.min(720-radio,Math.max(radio,a.x));
        a.y=Math.min(468-radio,Math.max(radio,a.y));
      }
    }
    let uniones='';
    for(const {b,x,y,ox,oy} of lista){
      b.style.left=x/7.2+'%';b.style.top=y/4.68+'%';
      if(Math.hypot(x-ox,y-oy)>radio*.85){
        uniones+='<path stroke="#fff" stroke-width="2.5" d="M'+ox+' '+oy+'L'+x+' '+y+'"/>';
      }
    }
    q('.pv-uniones').innerHTML=uniones;
  }
  new ResizeObserver(separarFichas).observe(campo);
  function trazo(a,color,punteado=false){
    const puntos=a.map(m=>{const d=posicion(m);return d.x+','+d.y}).join(' ');
    if(!puntos)return '';
    const fin=posicion(a.at(-1));
    return `<polyline points="${puntos}" stroke="${color}" stroke-width="5.5" fill="none"
      stroke-linecap="round" stroke-linejoin="round" ${punteado?'stroke-dasharray="9 11"':''}/>
      <circle cx="${fin.x}" cy="${fin.y}" r="6.5" fill="${color}" stroke="#15352d" stroke-width="2"/>`;
  }
  function pintar(){
    let svg='';
    if(modo==='rutas'){
      let k=0;
      for(const {i,ruta} of rutas){
        if(lapiz?.ruta.length&&lapiz.i===i)continue;
        svg+=trazo([local[i].p,...ruta],COLORES[k++]);
      }
      if(lapiz?.ruta.length)svg+=trazo([local[lapiz.i].p,...lapiz.ruta],COLORES[k]);
    }else{
      const serie=[inicio,...pases.map(jugador)];
      for(let k=1;k<serie.length;k++)svg+=trazo([serie[k-1].p,serie[k].p],COLORES[0],true);
    }
    lienzo.innerHTML=svg;
  }
  function mostrar(){
    const r=modo==='rutas';
    panel.dataset.modo=modo;
    q('#pv-rutas').setAttribute('aria-pressed',String(r));
    q('#pv-pases').setAttribute('aria-pressed',String(!r));
    q('#pv-guia').textContent=r
      ?'Arrastra hasta tres compañeros rojos para trazar sus carreras. También puedes elegir un dorsal y tocar el destino.'
      :'Toca hasta cuatro receptores en orden. El círculo dorado devuelve la pelota a quien inició la jugada.';
    q('#pv-aplicar').textContent=practica?'Guardar combinación':'Guardar y jugar';
    q('#pv-ensayar').disabled=!(r?rutas:pases).length;
    q('#pv-atras').disabled=r?!historial.length:!pases.length;
    q('#pv-limpiar').disabled=!(r?rutas:pases).length;
    const lista=q('#pv-lista');
    lista.replaceChildren();
    function agregar(texto,color){
      const b=document.createElement('b');b.textContent=texto;
      if(color)b.style.background=color;
      lista.append(b);
    }
    if(r){
      rutas.forEach((v,k)=>agregar('N.º '+local[v.i].numero,COLORES[k]));
      if(!rutas.length)agregar('0 de 3 rutas');
    }else{
      agregar('Inicio',COLORES[0]);
      for(const i of pases)agregar('→ '+(i?local[i].numero:'Inicio'));
    }
    for(const b of fichas.querySelectorAll('button')){
      const i=Number(b.dataset.i);
      b.setAttribute('aria-pressed',String(r?i===seleccion:i===jugador(pases.at(-1))?.i));
    }
    pintar();
    estado.textContent=r
      ?seleccion!=null?'Destino del '+local[seleccion].numero+' · usa también las flechas y Enter.':'Las rutas terminan al perder el balón.'
      :'Mayús + J o Combo durante el partido. Un pase manual cancela la secuencia.';
  }
  function detener(){
    if(animacion)cancelAnimationFrame(animacion);
    animacion=0;
    ensayo.replaceChildren();
    q('#pv-ensayar').textContent='▷   Ensayar jugada';
  }
  function cambiar(tipo){
    detener();modo=tipo;lapiz=null;seleccion=null;mostrar();
  }
  function elegible(i){
    if(!apto(local[i]))return false;
    if(modo==='rutas'){
      if((p.estado==='reanudar'?p.reanuda.equipo:p.balon.dueno?.equipo)===1-p.usuario){
        estado.textContent='Recupera la pelota antes de trazar los desmarques.';return false;
      }
      if(local[i]===inicio||local[i]===p.activo){
        estado.textContent='Elige a un compañero sin balón.';return false;
      }
      if(rutas.length>=3&&!rutas.some(r=>r.i===i)){
        estado.textContent='Ya hay tres rutas. Deshaz una o redibuja un dorsal.';return false;
      }
    }
    return true;
  }
  function elegir(i){
    detener();
    if(!elegible(i))return;
    if(modo==='pases'){
      if(pases.length>=4){estado.textContent='Ya hay cuatro toques. Usa Deshacer para cambiar el último.';return}
      if(local[i]===jugador(pases.at(-1)??0)){
        estado.textContent='Elige un compañero distinto al pasador.';return;
      }
      pases.push(local[i]===inicio?0:i);
    }else seleccion=i;
    mostrar();
  }
  function confirmar(i,ruta){
    if(!elegible(i))return;
    const camino=copiarRuta(ruta,c);
    if(!camino.length)return;
    historial.push(rutas);
    if(historial.length>30)historial.shift();
    rutas=[...rutas.filter(r=>r.i!==i),{i,ruta:camino}];
    seleccion=null;mostrar();
  }
  function agregarPunto(m){
    const actual=lapiz.ruta.at(-1)||local[lapiz.i].p;
    if(distancia(m,actual)>.55&&lapiz.ruta.length<512)lapiz.ruta.push(m);
  }
  campo.onpointerdown=e=>{
    if(lapiz||e.button!==0)return;
    const b=e.target.closest('button[data-i]');
    if(!b&&(modo==='pases'||seleccion==null))return;
    const i=b?Number(b.dataset.i):seleccion;
    if(!elegible(i))return;
    e.preventDefault();detener();
    campo.setPointerCapture(e.pointerId);
    lapiz={id:e.pointerId,i,ruta:[],x:e.clientX,y:e.clientY,directo:!b};
  };
  campo.onpointermove=e=>{
    if(modo!=='rutas'||e.pointerId!==lapiz?.id)return;
    if(lapiz.ruta.length||Math.hypot(e.clientX-lapiz.x,e.clientY-lapiz.y)>4){
      agregarPunto(coordenada(e));pintar();
    }
  };
  campo.onpointerup=e=>{
    if(e.pointerId!==lapiz?.id)return;
    const {i,ruta,x,y,directo}=lapiz;
    if(modo==='rutas'&&(directo||ruta.length||Math.hypot(e.clientX-x,e.clientY-y)>4))
      agregarPunto(coordenada(e));
    lapiz=null;
    if(!ruta.length)elegir(i);else confirmar(i,ruta);
  };
  campo.onlostpointercapture=campo.onpointercancel=e=>{
    if(e.pointerId===lapiz?.id){lapiz=null;pintar()}
  };
  campo.onkeydown=e=>{
    const b=e.target.closest('button[data-i]');
    if(!b||modo!=='rutas')return;
    const i=Number(b.dataset.i),paso=e.shiftKey?5:2;
    const flechas={ArrowRight:[paso,0],ArrowLeft:[-paso,0],ArrowUp:[0,-paso],ArrowDown:[0,paso]};
    if(e.code==='Enter'&&lapiz?.id==='teclado'){
      e.preventDefault();const {i,ruta}=lapiz;lapiz=null;confirmar(i,ruta);return;
    }
    const inc=flechas[e.code];
    if(!inc||!elegible(i)||lapiz&&lapiz.id!=='teclado')return;
    e.preventDefault();detener();
    if(lapiz?.i!==i)lapiz={i,id:'teclado',ruta:[]};
    const m=lapiz.ruta.at(-1)||local[i].p;
    agregarPunto(punto(c,m.x+inc[0],m.z+inc[1]));
    estado.textContent='Enter para confirmar el recorrido del '+local[i].numero;
    pintar();
  };
  campo.addEventListener('focusout',()=>{
    if(lapiz?.id==='teclado'){lapiz=null;pintar()}
  });
  campo.oncontextmenu=e=>e.preventDefault();
  q('#pv-rutas').onclick=()=>cambiar('rutas');
  q('#pv-pases').onclick=()=>cambiar('pases');
  q('#pv-atras').onclick=()=>{
    detener();
    if(modo==='pases')pases.pop();
    else if(historial.length)rutas=historial.pop();
    seleccion=null;mostrar();
  };
  q('#pv-limpiar').onclick=()=>{
    detener();
    if(modo==='pases')pases=[];
    else{historial.push(rutas);rutas=[]}
    seleccion=null;mostrar();
  };
  q('#pv-ensayar').onclick=()=>{
    if(animacion){detener();return}
    const caminos=modo==='pases'?[[inicio.p,...pases.map(i=>jugador(i).p)]]:
      rutas.map(r=>[local[r.i].p,...r.ruta]);
    const marcas=caminos.map((a,k)=>{
      const bola=document.createElement('i');
      bola.style.background=COLORES[k];ensayo.append(bola);
      const longitudes=[0];
      for(let i=1;i<a.length;i++)longitudes.push(longitudes[i-1]+distancia(a[i-1],a[i]));
      return {bola,a,longitudes};
    });
    const inicioMs=performance.now(),ms=modo==='pases'?pases.length*720:2100;
    q('#pv-ensayar').textContent='□   Detener ensayo';
    const dibujar=t=>{
      const progreso=Math.max(0,Math.min(.99999,(t-inicioMs)/ms));
      for(const {bola,a,longitudes} of marcas){
        const x=progreso*longitudes.at(-1);
        let i=1;
        while(i<a.length-1&&longitudes[i]<x)i++;
        const f=(x-longitudes[i-1])/(longitudes[i]-longitudes[i-1]||1);
        situar(bola,{x:a[i-1].x*(1-f)+a[i].x*f,z:a[i-1].z*(1-f)+a[i].z*f});
      }
      if(t-inicioMs<ms+220)animacion=requestAnimationFrame(dibujar);
      else detener();
    };
    animacion=requestAnimationFrame(dibujar);
  };
  panel.onclose=()=>{detener();lapiz=null;document.activeElement?.blur()};
  q('#pv-cerrar').onclick=()=>panel.close();
  q('#pv-aplicar').onclick=()=>{
    if(!practica&&!api.ordenar(rutas)){estado.textContent='Revisa los corredores seleccionados.';return}
    api.guardar(pases,n);
    panel.close();
    if(!practica)reanudar();
    avisar(practica?'Combinación guardada':rutas.length?'Jugadas en marcha':'Pizarra guardada');
  };
  function abrir(entrenamiento,anteriores,forma){
    if(panel.open)return false;
    practica=entrenamiento;
    panel.classList.toggle('pv-practica',practica);
    const once=document.getElementById('once7');
    n=practica&&once?(once.getAttribute('aria-pressed')==='true'?11:7):p.equipos[p.usuario].length;
    if(practica&&['433','442','231','321','222'].includes(forma))n=['433','442'].includes(forma)?11:7;
    c=practica?n===11?{largo:105,ancho:68}:{largo:64,ancho:40}:p.campo;
    // La práctica muestra una formación extendida sin mutar la partida pausada.
    const base=forma==='442'?[[6,50],[25,36],[25,64],[52,12],[47,36],[52,88],[81,66],[25,12],[25,88],[47,64],[81,34]]:
      forma==='321'?[[7,50],[28,22],[28,78],[56,30],[25,50],[56,70],[80,50]]:
      forma==='222'?[[7,50],[28,28],[28,72],[80,27],[53,24],[53,76],[80,73]]:
      n===11?[[6,50],[25,36],[25,64],[51,26],[46,50],[76,79],[84,50],[25,12],[25,88],[51,74],[76,21]]:
      [[7,50],[30,30],[30,70],[54,18],[52,50],[54,82],[80,50]];
    local=practica?base.map(([x,z],i)=>({i,numero:DORSALES[i],arquero:i===0,p:{x:(x/100-.5)*c.largo,z:(z/100-.5)*c.ancho}})):p.equipos[p.usuario];
    const s=practica?null:p.estado==='reanudar'?p.reanuda.sacador:p.balon.dueno;
    inicio=practica?local[6]:apto(s)&&s.equipo===p.usuario?s:p.activo;
    rutas=practica?[]:anteriores;
    historial=[];
    pases=guardadas[n].slice();
    fichas.replaceChildren();
    if(!practica)for(const j of p.equipos[1-p.usuario])if(!j.expulsado)ficha(j,true);
    for(const j of local)if(!j.expulsado)ficha(j);
    q('#pv-rival').hidden=practica;
    q('#pv-formato').textContent=(practica?'Entrenamiento':'Partido')+' · '+n+' vs. '+n;
    q('#pv-rutas').hidden=practica;
    cambiar(practica?'pases':'rutas');
    panel.showModal();
    separarFichas();
    panel.scrollTop=0;
    return true;
  }
  return {abrir,get abierta(){return panel.open}};
}
