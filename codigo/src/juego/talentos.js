import { BALON, EQUIPOS } from '../config.js';

// Los puntos pertenecen al perfil local. Las duplas distinguen club y futbolistas,
// incluso si dos plantillas usan los mismos dorsales.
const CLAVE = 'leyenda7.talentos.1';
const RAMAS = [
  {id:'regate',estilo:'Regate',unidad:'fintas',nombre:'Pulmón de acero',metas:[0,3,8,16,30],
   icono:'M14 2 4 14h7l-1 8 10-12h-7z',
   detalle:n=>'Recuperas toda la energía. Durante '+(3+n)+' s puedes correr y fintar sin agotarte.'},
  {id:'pase',estilo:'Pase',unidad:'pases completos',nombre:'Pase telepático',metas:[2,6,14,26,50],
   icono:'M2 17 20 6l-4 13-5-5 9-8M11 14l-5 7M3 10l5-3',
   detalle:n=>'Tu siguiente pase evita intercepciones en los primeros '+decimal(2.5+n*.5)+' m. El arquero puede detenerlo.'},
  {id:'tiro',estilo:'Remate',unidad:'remates',nombre:'Curva imposible',metas:[2,5,10,18,30],
   icono:'M2 17Q4 2 21 7M16 2l5 5-5 5M3 21h2m3 0h2m3 0h2m3 0h2',
   detalle:n=>'Tu siguiente remate lleva '+(18+4*n)+' rad/s extra de efecto. Apunta al palo para doblar el tiro.'},
  {id:'libre',estilo:'Tiro libre',unidad:'tiros libres',nombre:'Mira fina',metas:[1,3,6,10,16],
   icono:'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 11v2',
   detalle:n=>'Cada toque de flecha mueve la mira '+decimal(10-n)+' cm. Con el dedo o el ratón, apunta directamente al arco.'}
];
const decimal=v=>String(v).replace('.',',');
const enteros=n=>Number.isSafeInteger(n)&&n>0?Math.min(999999,n):0;
const apto=j=>j&&!j.arquero&&!j.expulsado;
const nivel=(r,xp)=>r.metas.reduce((n,umbral)=>n+Number(xp>=umbral),0);
function vinculo(a,b,club){
  const par=a.i<b.i?[a,b]:[b,a];
  // Antes de abrir el vestuario todavía no se han asignado los apodos.
  // En la selección el índice es fijo. En el club sí se renueva la plantilla.
  const claves=par.map(j=>club?[j.i,String(j.apodo||'').trim().slice(0,32)]:j.i);
  return JSON.stringify([String(EQUIPOS[a.equipo].nombre).slice(0,40),...claves]);
}
function restaurar(datos){
  const xp=Object.fromEntries(RAMAS.map(r=>[r.id,enteros(datos?.xp?.[r.id])]));
  const elegido=RAMAS.find(r=>r.id===datos?.elegido&&r.id!=='libre'&&nivel(r,xp[r.id]))?.id||'regate';
  const pares=new Map();
  if(Array.isArray(datos?.pares))for(const entrada of datos.pares.slice(-250)){
    if(!Array.isArray(entrada))continue;
    const [id,registro]=entrada;
    if(typeof id==='string'&&id.length<380&&enteros(registro?.pases))
      pares.set(id,{pases:enteros(registro.pases),partidos:enteros(registro.partidos)});
  }
  return {xp,elegido,pares};
}

export function crearTalentos({partido:p,eventos,libre,aviso=()=>{},almacen}){
  let memoria,guardado=false;
  try{
    almacen??=globalThis.localStorage;
    memoria=JSON.parse(almacen.getItem(CLAVE));
    guardado=true;
  }catch{}
  const perfil=restaurar(memoria), participacion=new Set();
  let poder=null, proximo=0, protegido=null, pase=null, asistencia=null, festejo=null, ventana=null;
  const propio=j=>apto(j)&&j.equipo===p.usuario;
  const humano=j=>propio(j)&&j===p.activo;
  const individual=()=>!p.autopiloto&&!p.dosLocal;
  const enJuego=()=>p.estado==='juego'&&individual()&&!libre?.activo;
  const equipado=()=>RAMAS.find(r=>r.id===perfil.elegido);
  const rango=id=>nivel(RAMAS.find(r=>r.id===id),perfil.xp[id]);
  const activo=id=>poder?.id===id&&p.t<poder.hasta&&enJuego()&&p.activo===poder.j;
  const vinculados=(registro,id)=>registro.pases>=4&&registro.partidos+Number(participacion.has(id))>=2;
  function guardar(){
    try{
      almacen.setItem(CLAVE,JSON.stringify({...perfil,pares:[...perfil.pares]}));
      guardado=true;
    }catch{guardado=false}
  }
  function sumar(id){
    const antes=rango(id);
    perfil.xp[id]=Math.min(999999,perfil.xp[id]+1);
    const ahora=rango(id);
    if(ahora>antes&&!libre?.activo){
      const rama=RAMAS.find(r=>r.id===id);
      aviso(rama.nombre+(antes?' · Nivel '+ahora:' · Desbloqueado'));
    }
    guardar();
  }
  function limpiar(){
    poder=protegido=pase=asistencia=festejo=null;
  }
  eventos.on('inicio',({trasGol})=>{
    limpiar();
    if(!trasGol){participacion.clear();proximo=0}
  });
  eventos.on('final',()=>{
    if(individual())for(const id of participacion){
      const registro=perfil.pares.get(id);
      if(registro)registro.partidos++;
    }
    if(participacion.size)guardar();
    participacion.clear();limpiar();
  });
  for(const tipo of ['salida','fueraJuego','infraccion','penal','cerrarLibre'])
    eventos.on(tipo,limpiar);
  eventos.on('quite',()=>{asistencia=pase=protegido=null});

  eventos.on('finta',({j})=>{
    if(!enJuego()||!humano(j))return;
    if(activo('regate'))j.energia=1;
    sumar('regate');
  });
  eventos.on('tiro',({j,equipo})=>{
    protegido=pase=null;
    // La práctica emite un solo disparo real antes de las tres repeticiones.
    if(libre?.activo){
      if(!j&&equipo===p.usuario)sumar('libre');
      return;
    }
    if(!enJuego()||!humano(j))return;
    if(activo('tiro')){
      const b=p.balon;
      const giro=(Math.sign(b.w.y)||j.ataca*(b.p.z>0?-1:1))*(18+4*rango('tiro'));
      // Compensar parte de la curva en la salida. Se conserva la velocidad y
      // el motor de física aplica el efecto Magnus durante todo el vuelo.
      const vuelo=Math.min(1.25,Math.abs((j.ataca*p.campo.largo/2-b.p.x)/(b.v.x||1)),2*Math.max(0,b.v.y)/9.81);
      const a=BALON.magnus*giro*vuelo*.38, c=Math.cos(a), s=Math.sin(a);
      const {x,z}=b.v;
      b.v.x=x*c-z*s;b.v.z=x*s+z*c;b.w.y+=giro;
      poder=null;
    }
    sumar('tiro');
  });
  eventos.on('pase',({de,a})=>{
    protegido=pase=asistencia=null;
    if(!enJuego()||!propio(de))return;
    pase={de,a,hasta:p.t+5};
    if(activo('pase')&&de===poder.j){
      const b=p.balon, alcance=2.5+.5*rango('pase');
      protegido={de,x:b.p.x,z:b.p.z,radio2:alcance*alcance,hasta:p.t+.48};
      poder=null;
    }
  });
  function recibir(de,a){
    const intento=pase;
    protegido=pase=asistencia=null;
    if(!intento||!enJuego()||intento.de!==de||p.t>intento.hasta||de===a||!propio(a)||
       !propio(de)||(intento.a&&intento.a!==a))return;
    if(p.fijo&&de!==p.activo&&a!==p.activo)return;
    const id=vinculo(de,a,p.cerrarTemporada);
    const registro=perfil.pares.get(id)||{pases:0,partidos:0};
    const antes=vinculados(registro,id);
    if(!perfil.pares.has(id)&&perfil.pares.size>=250)perfil.pares.delete(perfil.pares.keys().next().value);
    registro.pases++;
    perfil.pares.set(id,registro);
    participacion.add(id);
    if(vinculados(registro,id)){
      asistencia={de,a,hasta:p.t+8};
      if(!antes)aviso('Dupla · '+de.numero+' + '+a.numero+' · Celebración desbloqueada');
    }
    if(!p.fijo||de===p.activo)sumar('pase');else guardar();
  }
  eventos.on('gol',({equipo,autor})=>{
    const conexion=asistencia;
    limpiar();
    if(!individual()||libre?.activo||p.estado!=='gol'||equipo!==p.usuario||!conexion||
       conexion.a!==autor||p.t>conexion.hasta||!propio(conexion.de))return;
    festejo=conexion;
    // El asistente se reúne a la derecha o izquierda del autor, con su
    // mismo tiempo de salida. Ambos reciben la pose sincronizada en 3D.
    const meta=autor.metaGol;
    if(meta){
      conexion.de.metaGol={x:meta.x,z:meta.z+(meta.z>0?-1.25:1.25),inicio:meta.inicio};
    }
  });
  function omitir(j){
    if(!protegido||j.arquero||j.equipo===p.usuario)return false;
    const b=p.balon;
    if(p.t>=protegido.hasta||b.dueno||b.ultimo!==protegido.de||!enJuego()||
       (b.p.x-protegido.x)**2+(b.p.z-protegido.z)**2>protegido.radio2){
      protegido=null;return false;
    }
    return true;
  }
  function estado(){
    const restante=Math.max(0,Math.ceil(proximo-p.t));
    return {nombre:equipado().nombre,restante,activo:activo(perfil.elegido),
      listo:enJuego()&&restante===0&&propio(p.activo)&&
        (perfil.elegido==='regate'||p.balon.dueno===p.activo)};
  }
  function activar(){
    const {nombre,restante,listo}=estado(), id=perfil.elegido;
    if(!listo){
      aviso(!individual()?'Talentos · Solo contra la IA':!enJuego()?'Espera a que se reanude el partido':
        restante?'Recarga · '+restante+' s':'Controla el balón para usar el talento');
      return false;
    }
    const n=rango(id);
    const duracion=id==='regate'?3+n:8;
    poder={id,j:p.activo,hasta:p.t+duracion};
    if(id==='regate')p.activo.energia=1;
    proximo=p.t+24;
    aviso(nombre+' · '+duracion+' s');
    return true;
  }
  function equipar(id){
    if(!RAMAS.some(r=>r.id===id)||id==='libre'||!rango(id))return false;
    if(id!==perfil.elegido)poder=null;
    perfil.elegido=id;
    guardar();
    return true;
  }
  function socios(){
    const lista=[],plantel=p.equipos[p.usuario];
    for(let i=0;i<plantel.length;i++){
      const a=plantel[i];if(a.arquero)continue;
      for(let k=i+1;k<plantel.length;k++){
        const b=plantel[k];if(b.arquero)continue;
        const id=vinculo(a,b,p.cerrarTemporada),r=perfil.pares.get(id);
        if(!r)continue;
        lista.push({a,b,pases:r.pases,partidos:r.partidos+Number(participacion.has(id)),unidos:vinculados(r,id)});
      }
    }
    return lista.sort((a,b)=>b.unidos-a.unidos||b.pases-a.pases);
  }
  function progreso(){
    return {xp:{...perfil.xp},niveles:Object.fromEntries(RAMAS.map(r=>[r.id,rango(r.id)])),
      elegido:perfil.elegido,guardado,socios:socios()};
  }
  function abrir(){
    ventana??=crearVentana(progreso,equipar);
    ventana();
  }
  const api={abrir,estado,activar,equipar,recibir,omitir,progreso,
    dupla:j=>!!festejo&&p.estado==='gol'&&(festejo.de===j||festejo.a===j),
    pulmon:j=>poder?.j===j&&activo('regate'),
    pasoMira:()=>(10-rango('libre'))/100,
    precisionPase:()=>individual()?(activo('pase')?1:Math.min(.85,perfil.xp.pase*.017)):0};
  p.talentos=api;
  return api;
}

function crearVentana(progreso,equipar){
  const el=document.createElement('dialog');
  el.id='talentos7';
  el.setAttribute('aria-labelledby','tituloTalento7');
  el.innerHTML=`<header>
    <div><small>LEYENDA 7 &nbsp; / &nbsp; MARK</small><h2 id="tituloTalento7">Árbol de talentos</h2></div>
    <button type="button" aria-label="Cerrar talentos" class="salirTal7" autofocus>×</button>
  </header>
  <nav aria-label="Progreso personal">
    <button type="button" aria-pressed="true" aria-controls="ramas7">Habilidades</button>
    <button type="button" aria-pressed="false" aria-controls="duplas7">Duplas</button>
  </nav>
  <div class="cuerpoTal7">
    <section id="ramas7">
      <p class="guiaTal7">Cada acción entrena su propia rama. Equipa un talento y actívalo en partido con <kbd>0</kbd> o <b>Talento</b>. La recarga dura 24 s.</p>
      <div class="talArbol7"></div>
      <p class="talNota7">En Pase y Remate tienes 8 s para ejecutar la jugada con el futbolista que la activó. Los talentos se usan contra la IA.</p>
    </section>
    <section id="duplas7" hidden>
      <p class="guiaTal7">Completa <b>4 pases</b> entre los mismos dos jugadores en <b>2 partidos</b>. Termina el primero para que cuente. Si uno asiste al otro y marca en 8 s, celebrarán juntos en 3D.</p>
      <div class="listaTal7"></div>
    </section>
  </div>
  <footer><span role="status"></span><button type="button" class="finTal7">Listo</button></footer>`;
  document.body.append(el);
  const q=sel=>el.querySelector(sel);
  const barra=q('.cuerpoTal7'),arbol=q('.talArbol7');
  for(const r of RAMAS){
    const tarjeta=document.createElement('article');
    tarjeta.dataset.rama=r.id;
    tarjeta.innerHTML=`<div class="cabTal7"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${r.icono}"/></svg>
      <div><small>${r.estilo}</small><h3>${r.nombre}</h3></div></div>
      <div class="nodosTal7" aria-hidden="true">${r.metas.map((meta,i)=>`<i>${i+1}</i>`).join('')}</div>
      <div class="xpTal7"><span></span><b></b></div>
      <p class="efectoTal7"></p>
      ${r.id==='libre'?'<span class="pasivoTal7">Pasivo · siempre activo</span>':
        `<button type="button" aria-label="Equipar ${r.nombre}" data-equipar="${r.id}"></button>`}`;
    arbol.append(tarjeta);
  }
  function pintar(){
    const datos=progreso();
    for(const r of RAMAS){
      const card=q('[data-rama='+r.id+']');
      const xp=datos.xp[r.id],n=datos.niveles[r.id],tope=n===r.metas.length,elegido=r.id===datos.elegido;
      card.classList.toggle('equipado7',elegido);
      card.querySelectorAll('i').forEach((e,i)=>e.classList.toggle('alcanzado7',i<n));
      card.querySelector('.xpTal7 span').textContent=(tope?xp:xp+' / '+r.metas[n])+' '+r.unidad;
      card.querySelector('.xpTal7 b').textContent=tope?'Máximo':n?'Nivel '+n:r.id==='libre'?'Inicial':'Bloqueado';
      card.querySelector('.efectoTal7').textContent=r.detalle(Math.max(1,n));
      const boton=card.querySelector('button');
      if(boton){
        boton.disabled=!n;
        boton.setAttribute('aria-pressed',String(elegido));
        boton.textContent=elegido?'✓ Equipado':n?'Equipar':'Falta practicar';
      }else if(!n){
        card.querySelector('.efectoTal7').textContent='Mueve la mira 10 cm por toque de flecha. Practica para afinarla hasta 5 cm.';
      }
    }
    const lista=q('.listaTal7');
    lista.replaceChildren();
    if(!datos.socios.length){
      const vacio=document.createElement('p');
      vacio.className='talVacio7';
      vacio.textContent='Tu primera dupla aparecerá aquí cuando completes un pase con un compañero de campo.';
      lista.append(vacio);
    }
    for(const dupla of datos.socios){
      const fila=document.createElement('div');
      const {a,b,pases,partidos,unidos}=dupla;
      fila.innerHTML=`<div class="dorsalesTal7" aria-hidden="true"><i></i><i></i></div>
        <div><strong></strong><span>${pases} ${pases===1?'pase':'pases'} · ${partidos} ${partidos===1?'partido':'partidos'}</span></div>
        <b>${unidos?'✓ Festejo':'En progreso'}</b>`;
      fila.classList.toggle('lista7',unidos);
      fila.querySelectorAll('i').forEach((e,i)=>e.textContent=[a,b][i].numero);
      fila.querySelector('strong').textContent=[a,b].map(j=>(j.apodo||'Dorsal')+' '+j.numero).join(' + ');
      lista.append(fila);
    }
    const nombre=RAMAS.find(r=>r.id===datos.elegido).nombre;
    q('[role=status]').textContent=nombre+' · '+(datos.guardado?'Guardado local':'Solo en esta sesión');
  }
  function seleccionar(btn){
    for(const b of el.querySelectorAll('nav button')){
      b.setAttribute('aria-pressed',String(b===btn));
      q('#'+b.getAttribute('aria-controls')).hidden=b!==btn;
    }
    barra.scrollTop=0;
  }
  el.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.equipar){
      if(equipar(b.dataset.equipar))pintar();
    }else if(b.hasAttribute('aria-controls'))seleccionar(b);
    else el.close();
  });
  el.onclose=()=>document.activeElement?.blur();
  return ()=>{
    pintar();seleccionar(q('nav button'));
    if(!el.open)el.showModal();
    barra.scrollTop=0;
  };
}
