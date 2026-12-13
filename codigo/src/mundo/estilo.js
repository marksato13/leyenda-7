import { acabadoPolo } from './polo.js';
import * as THREE from 'three';
import { crearCuerpo, animar, elegirDetalle } from './cuerpo.js';
import { EQUIPOS } from '../config.js';
import { optimizarPiel } from './piel.js';

const CLAVE='leyenda7.taller.v1';
const opciones={
  tela:{clasica:'Tejido clásico',retro:'Retro acanalada',metal:'Metal satinado'},
  pasto:{natural:'Natural',verde:'Verde profundo',seco:'Seco y gastado',humedo:'Recién regado'},
  luz:{natural:'De la sede',oro:'Hora dorada',fria:'Reflectores fríos'},
  gradas:{sede:'De la sede',rojo:'Rojo Perú',azul:'Azul noche',oro:'Dorado'},
  red:{blanca:'Blanca',bicolor:'Franjas de Perú',oro:'Dorada'},
  gol:{clasica:'Salto clásico',alas:'Cóndor',puno:'Puño al cielo',saludo:'Saludo a la tribuna'},
  finta:{clasica:'Bicicleta clásica',hombro:'Giro de hombros',abrazo:'Brazos abiertos'}
};
const rangos={sudor:[0,100,0],barro:[0,100,0],ritmo:[60,160,100],amplitud:[50,130,100]};
const colores={rojo:'#de1e3e',azul:'#364e85',oro:'#ffbe48'};
const pastos={verde:['#91fcc3',0],seco:['#ffd482',.09],humedo:['#b5dff9',-.34]};
const tonos={oro:'#ffae61',fria:'#cae5ff'};
export function sanearEstilo(raw){
  const x={};
  for(const [k,lista] of Object.entries(opciones))
    x[k]=Object.hasOwn(lista,raw?.[k])?raw[k]:Object.keys(lista)[0];
  for(const [k,[min,max,base]] of Object.entries(rangos))
    x[k]=Number.isFinite(raw?.[k])?Math.max(min,Math.min(max,Math.round(raw[k]))):base;
  x.humo=raw?.humo===true;
  x.imagen=typeof raw?.imagen==='string'&&raw.imagen.length<500000&&/^data:image\/png;base64,[\w+/]+=*$/.test(raw.imagen)?raw.imagen:'';
  return x;
}

function firma(x){return {gol:x.gol,finta:x.finta,ritmo:x.ritmo/100,amplitud:x.amplitud/100}}
export function aspectoEstadio(x,nivel){
  const [cesped,rugosidad]=pastos[x.pasto]||[null,0];
  return {nivel,gradas:colores[x.gradas],tinte:tonos[x.luz],cesped,rugosidad};
}
export function pintarRed(red,modo){
  if(!red)return;
  const m=red.material,g=red.geometry, franjas=modo==='bicolor';
  const color=g.attributes.color;
  if(franjas&&!color){
    const pos=g.attributes.position;
    const datos=new Float32Array(pos.count*3);
    const rojo=new THREE.Color('#de1935'),blanco=new THREE.Color('#fffdf4');
    for(let i=0;i<pos.count;i++)(Math.floor(Math.abs(pos.getZ(i))*1.25)%2?rojo:blanco).toArray(datos,3*i);
    g.setAttribute('color',new THREE.BufferAttribute(datos,3));
  }
  m.color.set(modo==='oro'?'#ffcc45':franjas?'#ffffff':'#fff8ee');
  m.opacity=modo==='blanca'?.51:.86;
  if(m.vertexColors!==franjas){m.vertexColors=franjas;m.needsUpdate=true}
}

// El mapa de tejido y los huesos se conservan. El estampado se proyecta
// sobre la posición de reposo y se mueve con los vértices de la camiseta.
export function crearTela(base){
  const tela=acabadoPolo(optimizarPiel(base.clone()));
  const lienzo=document.createElement('canvas');
  lienzo.width=lienzo.height=256;
  const mapa=new THREE.CanvasTexture(lienzo);mapa.colorSpace=THREE.SRGBColorSpace;
  mapa.anisotropy=4;
  const u={sello7:{value:mapa},barro7:{value:0},sudor7:{value:0},retro7:{value:0}};
  const piel=tela.onBeforeCompile;
  tela.customProgramCacheKey=()=> 'leyenda7-tejido-1';
  tela.onBeforeCompile=shader=>{
    piel(shader);
    Object.assign(shader.uniforms,u);
    shader.vertexShader='varying vec3 base7;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbase7=position;');
    shader.fragmentShader=`
      varying vec3 base7;
      uniform sampler2D sello7;
      uniform float barro7,sudor7,retro7;
      float granoTela7(vec2 coord){
        vec3 v=fract(vec3(coord.xyx)*.1031);
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 frente=vec2(base7.x,base7.y-1.285)/.237+.5;
      vec4 parche=texture2D(sello7,clamp(frente,0.,1.));
      float pecho=step(.046,base7.z)*step(max(abs(frente.x-.5),abs(frente.y-.5)),.5);
      diffuseColor.rgb*=1.-retro7*.18*step(.5,fract(base7.x*35.));
      diffuseColor.rgb=mix(diffuseColor.rgb,parche.rgb,pecho*parche.a);
      diffuseColor.rgb*=1.-sudor7*.29*smoothstep(1.,1.45,base7.y);
      vec2 q7=base7.xy+base7.z*vec2(.72,-.26);
      float mota7=granoTela7(floor(q7*38.))*.65+granoTela7(floor(q7*150.))*.35;
      float tierra7=smoothstep(.41,.87,mota7)*barro7*(1.-smoothstep(.78,1.45,base7.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.126,.057,.023),tierra7);
    `);
  };
  return {tela,u,
    configurar(x,img){
      const c=lienzo.getContext('2d');
      c.clearRect(0,0,256,256);
      if(img)c.drawImage(img,0,0,256,256);
      mapa.needsUpdate=true;
      u.retro7.value=x.tela==='retro'?1:0;
      tela.metalness=x.tela==='metal'?.67:0;
      tela.sheen=x.tela==='retro'?.34:1;
      tela.normalScale.setScalar(x.tela==='retro'?.65:.3);
    },
    desgaste(x,esfuerzo,roce){
      u.sudor7.value=x.sudor*.01*(.32+.68*esfuerzo);
      u.barro7.value=x.barro*.01*(.29+.71*roce);
      tela.roughness=Math.max(.18,(x.tela==='metal'?.38:x.tela==='retro'?.97:.80)-u.sudor7.value*.39);
    },
    liberar(){tela.dispose();mapa.dispose()}
  };
}

function asignar(c,tela){
  for(const m of c.mallas){
    m.original7??=m.material;
    if(!tela&&m.material===m.original7)continue;
    const nueva=tela?[...m.original7]:m.original7;
    if(tela)nueva[0]=tela;
    m.material=m.materialesOpacos=nueva;
  }
}

// Una nube de puntos para todo el estadio, sin luces ni sombras adicionales.
function crearHumo(escena){
  const geo=new THREE.BufferGeometry();
  const puntos=new THREE.Float32BufferAttribute(new Float32Array(60*3),3);
  geo.setAttribute('position',puntos);
  const cv=document.createElement('canvas');cv.width=cv.height=64;
  const c=cv.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffffff80');g.addColorStop(1,'#ffffff00');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  const mat=new THREE.PointsMaterial({size:7,transparent:true,map:new THREE.CanvasTexture(cv),depthWrite:false});
  const nube=new THREE.Points(geo,mat);
  nube.name='humo-hinchada';nube.frustumCulled=false;escena.add(nube);
  return (t,campo)=>{
    nube.visible=t<4;
    if(!nube.visible)return;
    mat.opacity=.32*Math.sin(Math.PI*t/4);
    mat.color.set('#ec2041').lerp(new THREE.Color('#ffffff'),t*.16);
    for(let i=0;i<60;i++){
      const lado=i%2?1:-1, sector=i%4<2?1:-1;
      const altura=2.8+Math.sin(i*3.41)*1.4+t*(1.5+i%4*.5);
      puntos.setXYZ(i,lado*(campo.largo*.23+Math.sin(i*4.35)*7)+t*.8,
        altura,sector*(campo.ancho*.5+8+Math.sin(i*2.52)));
    }
    puntos.needsUpdate=true;
  };
}

function cargarImagen(url){
  const img=new Image();img.src=url;
  return img.decode().then(()=>img);
}
async function procesarImagen(archivo){
  if(!archivo||!['image/png','image/jpeg','image/webp'].includes(archivo.type)||archivo.size>8*1024*1024)
    throw Error('Elige una imagen PNG, JPG o WebP de hasta 8 MB.');
  const url=URL.createObjectURL(archivo);
  try{
    const img=await cargarImagen(url);
    const cv=document.createElement('canvas');cv.width=cv.height=256;
    const k=Math.min(256/img.width,256/img.height),w=img.width*k,h=img.height*k;
    cv.getContext('2d').drawImage(img,(256-w)*.5,(256-h)*.5,w,h);
    return {url:cv.toDataURL('image/png'),img:cv};
  }finally{URL.revokeObjectURL(url)}
}

export function crearEstilo({partido:p,escena,renderer,eventos,previa}){
  let datos;
  try{datos=JSON.parse(localStorage.getItem(CLAVE))}catch{}
  let ajustes=sanearEstilo(datos);
  let completados=Number.isSafeInteger(datos?.partidos)?Math.max(0,datos.partidos):0;
  let imagen=null,tela=null,humo=null,tiempo=5,roces=0;
  const reducir=matchMedia('(prefers-reduced-motion: reduce)');
  const nivel=()=>previa?.club?.modo==='manager'?previa.club.estadio:Math.min(2,Math.floor(completados/3));
  let plantilla,campo,ultimoNivel;
  function guardar(){
    try{localStorage.setItem(CLAVE,JSON.stringify({...ajustes,partidos:completados}));return true}
    catch{return false}
  }
  function aplicar(){
    plantilla=p.todos;campo=escena.userData.campo;ultimoNivel=nivel();
    const x=ajustes;
    const cambia=x.tela!=='clasica'||x.imagen||x.barro||x.sudor;
    const gesto=x.gol==='clasica'&&x.finta==='clasica'?null:firma(x);
    for(const j of plantilla){
      if(j.equipo!==p.usuario||!j.cuerpo?.mallas||j.arquero)continue;
      const c=j.cuerpo;
      if(cambia)tela??=crearTela(c.mallas[0].original7?.[0]||c.mallas[0].material[0]);
      asignar(c,cambia?tela.tela:null);
      c.firma=gesto;
    }
    if(cambia)tela?.configurar(x,imagen);
    escena.userData.look7=aspectoEstadio(x,ultimoNivel);
    // Los modos Canvas reutilizan su fondo hasta que se cambia el estilo.
    p.estiloPlano={...escena.userData.look7,pasto:x.pasto,red:x.red};
    if(campo){
      escena.userData.sede?.(p.sede||0);
      for(const nombre of ['arco-izquierdo','arco-derecho'])
        pintarRed(escena.getObjectByName(nombre)?.getObjectByName('malla-arco'),x.red);
    }
    if(!x.humo){tiempo=5;humo?.(tiempo,campo)}
    eventos.emitir('estiloVisual',{});
  }
  function actualizar(dt){
    if(plantilla!==p.todos||campo!==escena.userData.campo||ultimoNivel!==nivel())aplicar();
    if(tela){
      const progreso=Math.min(1,p.reloj/p.duracion);
      tela.desgaste(ajustes,Math.min(1,progreso+roces*.02),Math.min(1,progreso*.55+roces*.16+p.balon.humedad*.08));
    }
    if(tiempo<4){
      tiempo+=dt;
      if(!renderer.cpu&&campo){humo??=crearHumo(escena);humo(tiempo,campo)}
    }
  }
  eventos.on('inicio',()=>{if(!p.reloj){roces=0;tiempo=5;humo?.(tiempo,campo)}});
  eventos.on('quite',()=>roces++);
  eventos.on('infraccion',()=>roces++);
  eventos.on('gol',({equipo})=>{
    if(equipo===p.usuario&&ajustes.humo&&!reducir.matches&&!renderer.cpu)tiempo=0;
  });
  eventos.on('final',()=>{if(!p.autopiloto){completados++;guardar()}});
  if(ajustes.imagen){
    const src=ajustes.imagen;
    cargarImagen(src).then(img=>{if(src===ajustes.imagen){imagen=img;aplicar()}}).catch(()=>{});
  }
  let editor;
  return {actualizar,get ajustes(){return {...ajustes}},get nivel(){return nivel()},
    abrir(){
      editor??=crearEditor(renderer,reducir,(x,img)=>{
        ajustes=sanearEstilo(x);imagen=img;aplicar();return guardar();
      });
      editor(ajustes,imagen,nivel(),completados,previa?.club?.modo==='manager');
    }
  };
}

function miniatura(contenedor){
  // Una sola vista WebGL de 320 px mientras esté abierto el taller.
  const lienzo=contenedor.querySelector('.modelo7');
  const gl=location.hash==='#cpu'?null:lienzo.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)return null;
  const r=new THREE.WebGLRenderer({canvas:lienzo,context:gl,alpha:true,antialias:true});
  r.setSize(360,410,false);
  const escena=new THREE.Scene(), cam=new THREE.PerspectiveCamera(32,360/410,.01,12);
  const solar=new THREE.DirectionalLight('#ffe1be',2.4);solar.position.set(1,3,4);
  const contra=new THREE.DirectionalLight('#b4d7ff',2);contra.position.set(-2,1,-3);
  const c=crearCuerpo({...EQUIPOS[0],local:true,numero:7,semilla:7,nombre:'MARK'});
  elegirDetalle(c,2,true);
  const tela=crearTela(c.mallas[0].material[0]);
  asignar(c,tela.tela);
  escena.add(c.raiz,solar,contra,new THREE.HemisphereLight('#fff','#afb2c1',1.78));
  return {preparar(x,img){
    c.firma=firma(x);
    tela.configurar(x,img);tela.desgaste(x,1,1);
    solar.color.set(tonos[x.luz]||'#ffe1be');
    solar.intensity=x.tela==='metal'?4:2.4;
  },dibujar(t,tab,gesto,angulo){
    const cerca=tab==='camiseta',finta=tab==='firma'&&gesto==='finta',gol=tab==='firma'&&!finta;
    const ciclo=t%(finta?1.48:3.6),fase=Math.min(1,ciclo/1.02);
    cam.position.set(0,cerca?1.31:1,cerca?1.78:4.22);cam.lookAt(0,cerca?1.30:1,0);
    c.raiz.rotation.y=angulo+Math.sin(t*.8)*.12;
    const salto=gol?Math.max(0,.38-3.9*(ciclo-1.69)**2):0;
    animar(c,{dt:1/24,vel:finta?1.8:0,fase:finta?fase*6.28:0,figura:true,dorsal:7,
      celebra:gol?ciclo:undefined,saltoGol:salto,conBalon:finta,finta:finta?.34*(1-fase):0,lado:1});
    r.render(escena,cam);
  }};
}

function fondo(canvas,x,tab,imagen,nivel,modelo){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const tono=colores[x.gradas]||'#bd1637';
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,x.luz==='oro'?'#ed8a50':x.luz==='fria'?'#082449':'#3374a2');
  grad.addColorStop(.55,x.luz==='oro'?'#fff0bf':'#bbdde3');
  grad.addColorStop(.56,'#243442');grad.addColorStop(1,'#243442');
  c.fillStyle=grad;c.fillRect(0,0,w,h);
  const y=h*.54-nivel*13;
  c.fillStyle='#182438';c.fillRect(0,y,w,h-y);
  c.fillStyle=tono;c.fillRect(0,y,w,8);
  for(let i=0;i<6+nivel*2;i++)for(let j=0;j<70;j++){
    c.fillStyle=(i*31+j*73)%7<4?tono:'#f4e4d0';
    c.fillRect(j*6,y+12+i*6,4,4);
  }
  c.fillStyle={natural:'#318347',verde:'#176b42',seco:'#88933f',humedo:'#285c44'}[x.pasto];
  c.fillRect(0,h*.68,w,h*.32);
  c.strokeStyle='#fff9';c.lineWidth=1.5;
  c.beginPath();c.moveTo(0,h*.76);c.lineTo(w,h*.76);c.stroke();
  if(tab==='estadio'){
    const X=72,Y=h*.575;
    c.lineWidth=1;
    for(let i=0;i<=27;i++){
      c.strokeStyle=x.red==='oro'?'#ffc655':x.red==='bicolor'&&i%6<3?'#f23856':'#fffc';
      c.beginPath();c.moveTo(X+i*8,Y);c.lineTo(X+i*8,Y+73);c.stroke();
    }
    for(let i=0;i<=9;i++){c.beginPath();c.moveTo(X,Y+i*8);c.lineTo(X+216,Y+i*8);c.stroke()}
    c.lineWidth=5;c.strokeStyle='#fff';
    c.beginPath();c.moveTo(X,Y+73);c.lineTo(X,Y);c.lineTo(X+216,Y);c.lineTo(X+216,Y+73);c.stroke();
    if(x.humo)for(const lado of [30,330]){
      const neblina=c.createRadialGradient(lado,198,0,lado,198,85);
      neblina.addColorStop(0,'#ef143dcc');neblina.addColorStop(1,'#ef143d00');
      c.fillStyle=neblina;c.fillRect(lado-90,108,180,180);
    }
  }else if(!modelo){
    c.fillStyle='#c01738';c.beginPath();
    for(const [a,b] of [[80,115],[144,90],[216,90],[280,115],[315,185],[265,216],[248,188],[248,314],[112,314],[112,188],[95,216],[45,185]])c.lineTo(a,b);
    c.closePath();c.fill();
    c.fillStyle='white';c.font='italic 900 78px system-ui';c.fillText('7',150,242);
    if(imagen)c.drawImage(imagen,128,122,104,104);
  }
}

function crearEditor(renderer,reducir,guardar){
  const panel=document.createElement('dialog');
  panel.id='taller7';panel.setAttribute('aria-labelledby','tituloTaller7');
  const select=(k,id,nombre)=>`<label>${nombre}<select id="${id}" name="${k}">${Object.entries(opciones[k]).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const rango=(k,id,nombre)=>`<label class="desliza7">${nombre}<output></output><input name="${k}" id="${id}" type="range" min="${rangos[k][0]}" max="${rangos[k][1]}"></label>`;
  panel.innerHTML=`<form>
    <header><div><small>MARK &nbsp; / &nbsp; LIMA, PERÚ</small><h2 id="tituloTaller7">Taller visual</h2></div>
    <button type="button" id="cerrarTaller7" aria-label="Cerrar sin guardar">×</button></header>
    <div class="cuerpoT7"><div class="ensayoT7">
      <div class="vistaT7"><canvas width="360" height="410" class="fondoT7"></canvas><canvas class="modelo7"></canvas>
      <span class="selloT7"></span></div><button type="button" id="girarTaller7">Ver dorsal</button></div>
      <div class="panelT7"><div class="tabsT7">
      <button type="button" data-taller="camiseta">Camiseta</button>
      <button type="button" data-taller="estadio">Estadio</button>
      <button type="button" data-taller="firma">Firma</button></div>
      <div data-pagina="camiseta">${select('tela','tela7','Acabado de la tela')}
      <label class="archivoT7">Estampado del pecho<input type="file" id="imagenTela7" accept="image/png,image/jpeg,image/webp"></label>
      <button type="button" id="quitarTela7">Quitar imagen</button>
      ${rango('barro','barro7','Barro')}${rango('sudor','sudor7','Sudor')}
      <p>El desgaste aumenta con los minutos, la lluvia y los quites. La vista previa muestra la intensidad máxima. Solo se guarda una copia local de la imagen.</p></div>
      <div data-pagina="estadio">
      ${select('pasto','pasto7','Césped')}${select('luz','luz7','Iluminación')}${select('gradas','gradas7','Gradas')}${select('red','red7','Red de los arcos')}
      <label class="casillaT7"><input id="humo7" type="checkbox" name="humo"> Humo de la hinchada al anotar</label>
      <p class="progresoT7"></p></div>
      <div data-pagina="firma">
      ${select('gol','golFirma7','Celebración')}${select('finta','fintaFirma7','Regate')}
      ${rango('ritmo','ritmoFirma7','Ritmo')}${rango('amplitud','amplitudFirma7','Amplitud')}
      <button type="button" id="alternarFirma7">Ver regate</button>
      <p>El ritmo y la amplitud se aplican a los gestos personalizados. Los movimientos clásicos mantienen su animación original.</p></div>
      </div>
    </div>
    <div class="avisoT7" role="status"></div>
    <footer><button type="button" id="reiniciarTaller7">Restablecer</button><button id="guardarTaller7" type="submit">Guardar estilo</button></footer>
  </form>`;
  document.body.append(panel);
  const q=s=>panel.querySelector(s),form=q('form'),campos=form.elements;
  const estado=q('.avisoT7'),girar=q('#girarTaller7'),alternar=q('#alternarFirma7');
  let x,img,nivel,modelo,raf,prev=0,tab,gesto,angulo,version=0,inicio;
  function dibujar(t){
    if(!panel.open||!modelo||tab==='estadio')return;
    modelo.dibujar(t,tab,gesto,angulo);
  }
  function animarVista(t){
    if(!panel.open||!modelo||reducir.matches)return;
    if(t-prev>=40){dibujar((t-inicio)/1000);prev=t}
    raf=requestAnimationFrame(animarVista);
  }
  function refrescar(){
    for(const k of Object.keys(rangos))campos[k].previousElementSibling.textContent=x[k]+' %';
    q('#quitarTela7').hidden=!x.imagen;
    modelo?.preparar(x,img);
    fondo(q('.fondoT7'),x,tab,img,nivel,modelo);
    q('.modelo7').hidden=tab==='estadio'||!modelo;
    girar.hidden=tab==='estadio'||!modelo;
    girar.textContent=angulo?'Ver frente':'Ver dorsal';
    alternar.textContent=gesto==='gol'?'Ver regate':'Ver celebración';
    q('.selloT7').textContent=tab==='estadio'?'Tribuna · Nivel '+nivel:tab==='firma'?opciones[gesto][x[gesto]]:'MARK 7';
    inicio=performance.now();
    dibujar(gesto==='gol'?1.74:.5);
  }
  function abrirTab(nombre){
    tab=nombre;angulo=0;
    for(const b of panel.querySelectorAll('[data-taller]'))b.setAttribute('aria-pressed',String(tab===b.dataset.taller));
    for(const pagina of panel.querySelectorAll('[data-pagina]'))pagina.hidden=tab!==pagina.dataset.pagina;
    refrescar();
  }
  function rellenar(){
    for(const k of [...Object.keys(opciones),...Object.keys(rangos)])campos[k].value=x[k];
    campos.humo.checked=x.humo;
    q('#imagenTela7').value='';
    q('#guardarTaller7').disabled=false;
    estado.textContent='Los cambios se ven en el partido 3D. Tu rival conserva su camiseta.';
  }
  for(const b of panel.querySelectorAll('[data-taller]'))b.onclick=()=>abrirTab(b.dataset.taller);
  girar.onclick=()=>{angulo=angulo?0:Math.PI;refrescar()};
  alternar.onclick=()=>{gesto=gesto==='gol'?'finta':'gol';refrescar()};
  form.oninput=e=>{
    const k=e.target.name;if(!k)return;
    x[k]=k==='humo'?e.target.checked:rangos[k]?+e.target.value:e.target.value;
    if(k==='finta'||k==='gol')gesto=k;
    refrescar();
  };
  q('#imagenTela7').onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    const solicitud=++version;
    q('#guardarTaller7').disabled=true;
    try{
      const contenido=await procesarImagen(file);
      if(solicitud!==version)return;
      x.imagen=contenido.url;img=contenido.img;angulo=0;
      estado.textContent='Imagen lista para guardar en este navegador.';
      refrescar();
    }catch{
      if(solicitud===version)estado.textContent='Usa una imagen PNG, JPG o WebP de hasta 8 MB.';
    }finally{if(solicitud===version)q('#guardarTaller7').disabled=false}
  };
  q('#quitarTela7').onclick=()=>{version++;x.imagen='';img=null;rellenar();refrescar()};
  q('#cerrarTaller7').onclick=()=>panel.close();
  q('#reiniciarTaller7').onclick=()=>{version++;x=sanearEstilo();img=null;rellenar();refrescar()};
  form.onsubmit=e=>{
    e.preventDefault();
    if(guardar(x,img))panel.close();
    else estado.textContent='Aplicado durante esta sesión. El navegador no permitió guardar. Cierra con ×.';
  };
  panel.onclose=()=>{version++;cancelAnimationFrame(raf);document.activeElement?.blur()};
  return (datos,imagen,n,partidos,manager)=>{
    x={...datos};img=imagen;nivel=n;gesto='gol';
    if(modelo===undefined){
      try{modelo=miniatura(panel)}catch{modelo=null}
    }
    q('.progresoT7').textContent=manager?'El tamaño de la tribuna y el techo siguen las mejoras de tu club.':
      nivel===2?'Tribuna máxima con el techo completo.':`Completa ${3-partidos%3} partidos para ampliar la tribuna. En Mánager, usa las mejoras de estadio.`;
    rellenar();panel.showModal();abrirTab('camiseta');
    if(!modelo)estado.textContent='Vista previa plana. Para ver materiales y animaciones, usa 3D con WebGL.';
    animarVista(performance.now());
  };
}
