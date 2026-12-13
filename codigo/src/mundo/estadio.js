// estadio.js — Cancha, líneas, arcos con red, vallas, tribunas, torres de luz y cielo.
// Todo se dibuja con código: texturas en canvas y geometrías simples.

import * as THREE from 'three';
import { CANCHA7, PATROCINADORES } from '../config.js';
import { unirPiezas, texturaCanvas, fusionar, mapaNormal, ruidoTile } from '../motor/geometria.js';
import { Sky } from 'three/addons/objects/Sky.js';

export function crearEstadio(escena, renderer, sol, campo=CANCHA7) {
  if(!animaciones.has(escena)){
    cielo(escena, renderer, sol);
    animaciones.set(escena, { redes: [], telas: [], tiempo: 0, objetos: [], paneles: crearPaneles(),
      cespedes:new Map(), reducir: window.matchMedia('(prefers-reduced-motion: reduce)') });
  }
  cambiarCampo(escena,campo);
}

// Solo pertenecen al perfil los objetos construidos aquí. Preservar el entorno
// PMREM, los jugadores, las luces, la lluvia y la carga asíncrona de los logos.
export function cambiarCampo(escena, campo=CANCHA7) {
  const anim=animaciones.get(escena);
  if(!anim || anim.campo===campo)return false;
  const materiales=new Set(),geometrias=new Set(),texturas=new Set();
  for(const objeto of anim.objetos){
    escena.remove(objeto);
    objeto.traverse(m=>{
      if(m.geometry)geometrias.add(m.geometry);
      if(m.material && m.material!==CAJA && !m.userData.panel)materiales.add(m.material);
    });
  }
  for(const m of materiales){
    if(m.map)texturas.add(m.map);
    if(m.normalMap)texturas.add(m.normalMap);
    m.dispose();
  }
  for(const g of geometrias)g.dispose();
  for(const t of texturas)t.dispose();
  anim.redes.length=anim.telas.length=0;
  anim.campo=campo;
  escena.userData.campo=campo;
  const inicio=escena.children.length;
  cesped(escena,campo,anim);
  lineas(escena,campo);
  for (const lado of [-1, 1]) escena.add(arco(lado, anim, campo));
  vallas(escena,campo,anim);
  tribunas(escena,campo);
  torres(escena,campo);
  anim.objetos=escena.children.slice(inicio);
  // Los nudos y telas animan sus atributos, no la matriz del objeto.
  for(const objeto of anim.objetos) {
    objeto.updateMatrixWorld(true);
    objeto.traverse(m=>{m.matrixAutoUpdate=false; m.matrixWorldAutoUpdate=false;});
  }
  escena.userData.sede(escena.userData.indiceSede??0);
  return true;
}

// Cielo físico (dispersión atmosférica) y luz de ambiente sacada de ese mismo cielo:
// los colores del cielo tiñen la luz que reciben jugadores, césped y tribunas.
function cielo(escena, renderer, sol) {
  const crear = () => {
    const s = new Sky(); s.name='cielo';
    // El shader coloca el cielo al fondo. Dibujarlo al final de la pasada
    // opaca permite descartar por profundidad los píxeles ya cubiertos.
    s.renderOrder=100;
    s.scale.setScalar(2500);
    const u = s.material.uniforms;
    u.turbidity.value = 2.6; u.rayleigh.value = 1.9; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(sol).normalize();
    return s;
  };
  escena.add(crear());
  const pm = new THREE.PMREMGenerator(renderer);
  const solo = new THREE.Scene();
  solo.add(crear());
  escena.environment = pm.fromScene(solo, 0, 1, 3000).texture;
  escena.environmentIntensity = 0.38;
  pm.dispose();
  escena.fog = new THREE.Fog('#b9cad8', 180, 700);
}

function cesped(escena,{largo,ancho:frente},anim) {
  const margen = 9, ancho = largo + margen * 2, alto = frente + margen * 2;
  const pxm = 24;   // píxeles por metro
  const clave=ancho+'x'+alto;
  const tex = anim.cespedes.get(clave) || texturaCanvas(Math.round(ancho * pxm), Math.round(alto * pxm), (c, w, h) => {
    c.fillStyle = '#3f7d34'; c.fillRect(0, 0, w, h);
    // franjas de corte cada 4 m
    for (let x = 0, i = 0; x < w; x += 4 * pxm, i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
      c.fillRect(x, 0, 4 * pxm, h);
    }
    // Conservar la densidad original de grano por m². Reusar los 256 niveles
    // de color evita convertir cientos de miles de cadenas CSS al cambiar.
    const cantidad=Math.round(90000*ancho*alto/(82*58));
    const tonos=Array.from({length:256},(_,i)=>{
      const v=i/256;
      return v < .5 ? `rgba(20,50,15,${.08+v*.1})` : `rgba(150,190,90,${(v-.5)*.12})`;
    });
    for (let i = 0; i < cantidad; i++) {
      c.fillStyle = tonos[Math.floor(Math.random()*256)];
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
    }
    // desgaste en las áreas y el centro
    const gasto = (x, y, r) => {
      const gr = c.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(120,110,60,0.22)'); gr.addColorStop(1, 'rgba(120,110,60,0)');
      c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    gasto(w / 2, h / 2, 5 * pxm);
    gasto(margen * pxm + 2 * pxm, h / 2, 4 * pxm);
    gasto(w - margen * pxm - 2 * pxm, h / 2, 4 * pxm);
  });
  // Relieve del césped: hojas cortas en todas direcciones (se repite cada 0,5 m)
  anim.cespedes.set(clave,tex);
  const relieve = anim.relieve??=mapaNormal(256, (x, y) => ruidoTile(x, y, 64, 1) * 0.6 + ruidoTile(x, y, 16, 2) * 0.4, 3);
  relieve.repeat.set(ancho * 2, alto * 2);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, normalMap: relieve, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.6 }));
  suelo.name='cesped';
  anim.fondo={suelo,ancho,alto,cielo:escena.getObjectByName('cielo')};
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  suelo.renderOrder=10;
  escena.add(suelo);

  // Pista alrededor
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshStandardMaterial({ color: '#4a5a49', roughness: 1 }));
  pista.rotation.x = -Math.PI / 2; pista.position.y = -0.02; pista.receiveShadow = true;
  pista.renderOrder=11;pista.name='pista';anim.fondo.pista=pista;
  escena.add(pista);
}

// El césped es un rectángulo opaco y convexo. Si las cuatro esquinas
// del encuadre caen sobre él, ni el cielo ni la pista de debajo se ven.
// El entorno de iluminación sigue activo y la decisión dura una sola vista.
const rayoFondo=new THREE.Vector3();
export function ocultarFondoTapado(escena,cam){
  const f=animaciones.get(escena)?.fondo,origen=cam.position;
  if(!f?.suelo.visible||!f.cielo||origen.y<=cam.near)return null;
  for(let i=0;i<4;i++){
    const r=rayoFondo.set(i&1?1:-1,i&2?1:-1,.5).unproject(cam).sub(origen);
    if(r.y>=0)return null;
    const t=-origen.y/r.y;
    if(t*r.length()>=cam.far || Math.abs(origen.x+t*r.x)>=f.ancho*.5-.1||
      Math.abs(origen.z+t*r.z)>=f.alto*.5-.1)return null;
  }
  f.vistaCielo=f.cielo.visible;f.vistaPista=f.pista.visible;
  f.cielo.visible=f.pista.visible=false;
  return f;
}

function lineas(escena, {largo:L,ancho:W,arco:ARCO,area:AREA,penal,circulo,meta}) {
  const a = 0.12, piezas = [];
  const tira = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1, largo = Math.hypot(dx, dz);
    const g = new THREE.PlaneGeometry(largo + a, a);
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.atan2(dz, dx));
    g.translate((x1 + x2) / 2, 0, (z1 + z2) / 2);
    piezas.push([g, '#f3f5ef']);
  };
  const aro = (x, z, r, desde = 0, largo = Math.PI * 2) => {
    const g = new THREE.RingGeometry(r - a / 2, r + a / 2, Math.max(64,Math.ceil(64*r/6)), 1, desde, largo);
    g.rotateX(-Math.PI / 2); g.translate(x, 0, z);
    piezas.push([g, '#f3f5ef']);
  };
  const punto = (x, z, r = 0.16) => { const g = new THREE.CircleGeometry(r, 16); g.rotateX(-Math.PI / 2); g.translate(x, 0, z); piezas.push([g, '#f3f5ef']); };
  const rect = (x1, z1, x2, z2) => { tira(x1, z1, x2, z1); tira(x2, z1, x2, z2); tira(x2, z2, x1, z2); tira(x1, z2, x1, z1); };

  rect(-L / 2, -W / 2, L / 2, W / 2);
  tira(0, -W / 2, 0, W / 2);
  aro(0, 0, circulo); punto(0, 0);
  for (const s of [-1, 1]) {
    const x = s * L / 2;
    rect(x, -AREA.ancho / 2, x - s * AREA.largo, AREA.ancho / 2);
    rect(x, -ARCO.ancho / 2 - meta, x - s * meta, ARCO.ancho / 2 + meta);
    punto(x - s * penal, 0);
    // media luna
    const ang = Math.acos((AREA.largo - penal) / circulo);
    aro(x - s * penal, 0, circulo, s > 0 ? Math.PI - ang : -ang, ang * 2);
    // córners
    aro(x, -W / 2, 1, s > 0 ? Math.PI : -Math.PI / 2, Math.PI / 2);
    aro(x, W / 2, 1, s > 0 ? Math.PI / 2 : 0, Math.PI / 2);
  }
  const m = new THREE.Mesh(fusionar(piezas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.name='lineas';
  m.position.y = 0.006; m.receiveShadow = true;
  escena.add(m);
}

function arco(lado, anim, {largo:L,arco:ARCO}=CANCHA7) {
  const g = new THREE.Group();
  g.name=lado<0?'arco-izquierdo':'arco-derecho';
  const r = ARCO.poste, x = lado * (L / 2 + r), z = ARCO.ancho / 2 + r, alto = ARCO.alto + r, fondo = lado * (L / 2 + ARCO.fondo);
  const blanco = new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.35, metalness: 0.1 });
  const tubos=[];
  const tubo = (a, b, radio = r) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, va.distanceTo(vb), 12), blanco);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    m.updateMatrix();
    tubos.push(m.geometry.applyMatrix4(m.matrix));
  };
  tubo([x, 0, -z], [x, alto, -z]); tubo([x, 0, z], [x, alto, z]);
  tubo([x, alto, -z - r], [x, alto, z + r]);
  // soportes de atrás
  const fino = 0.025;
  tubo([x, alto, -z], [fondo, alto, -z], fino); tubo([x, alto, z], [fondo, alto, z], fino);
  tubo([fondo, 0, -z], [fondo, alto, -z], fino); tubo([fondo, 0, z], [fondo, alto, z], fino);
  tubo([fondo, 0, -z], [fondo, 0, z], fino);

  const marco = new THREE.Mesh(unirPiezas(tubos),blanco);
  marco.castShadow=true;
  g.add(marco);

  // Una sola malla de nudos compartidos entre fondo, techo y costados.
  const puntos = [], lineas = [], libres = [], ids = new Map();
  const D=Math.ceil(8*ARCO.fondo/1.4),H=Math.ceil(12*ARCO.alto/2),A=Math.ceil(34*ARCO.ancho/6);
  function nudo(d,h,a) {
    const clave = (d*(H+1)+h)*(A+1)+a;
    if(ids.has(clave)) return ids.get(clave);
    const id = puntos.length / 3;
    ids.set(clave,id);
    puntos.push(x+(fondo-x)*d/D,alto*h/H,z*(2*a/A-1));
    libres.push(d!==0 && h!==0 && !((a===0||a===A)&&(d===D||h===H)));
    return id;
  }
  function panel(w,h,vertice) {
    for(let i=0;i<=w;i++) for(let j=0;j<=h;j++){
      const k=vertice(i,j);
      if(i) lineas.push(k,vertice(i-1,j));
      if(j) lineas.push(k,vertice(i,j-1));
    }
  }
  panel(A,H,(a,h)=>nudo(D,h,a));
  panel(A,D,(a,d)=>nudo(d,H,a));
  for(const a of [0,A]) panel(D,H,(d,h)=>nudo(d,h,a));
  const pos = new THREE.Float32BufferAttribute(puntos,3).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry().setAttribute('position',pos).setIndex(lineas);
  const red = new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:'#fff8ee',transparent:true,opacity:.51,depthWrite:false}));
  red.name='malla-arco';
  g.add(red);
  const reposo=pos.array.slice(), u=new Float32Array(libres.length), v=u.slice(), fuerza=u.slice();
  let tiempo=0, acumulado=0, dentro=false, prev=0;
  anim.redes.push((p,dt)=>{
    const profundidad=p.x*lado-L/2;
    const toca=profundidad>0 && profundidad<=ARCO.fondo+.02 && p.y<=ARCO.alto && Math.abs(p.z)<ARCO.ancho/2 &&
      (profundidad>ARCO.fondo-.25||Math.abs(p.z)>ARCO.ancho/2-.18||p.y>ARCO.alto-.18);
    if(toca&&!dentro && prev> -3){
      const impulso=Math.min(13,5+Math.abs(profundidad-prev)/Math.max(.005,dt));
      for(let k=0;k<u.length;k++)if(libres[k]){
        const q=k*3;
        const d2=(p.x-reposo[q])**2+(p.y-reposo[q+1])**2+(p.z-reposo[q+2])**2;
        v[k]+=impulso*Math.exp(-d2/.29);
      }
      tiempo=2;
    }
    dentro=toca;prev=profundidad;
    if(tiempo<=0) return;
    // Ecuación de ondas discreta con anclajes, amortiguamiento y paso fijo.
    tiempo-=dt; acumulado+=dt;
    while(acumulado>=1/120){
      fuerza.fill(0);
      for(let i=0;i<lineas.length;i+=2){
        const a=lineas[i], b=lineas[i+1], f=(u[b]-u[a])*340;
        fuerza[a]+=f; fuerza[b]-=f;
      }
      for(let i=0;i<u.length;i++)if(libres[i]){
        v[i]+=(fuerza[i]-76*u[i]-7*v[i])/120;
        u[i]+=v[i]/120;
      }
      acumulado-=1/120;
    }
    if(tiempo<=0){u.fill(0); v.fill(0);}
    for(let i=0;i<u.length;i++){
      const q=3*i;
      pos.array[q]=reposo[q]+lado*u[i];
      pos.array[q+1]=reposo[q+1]+(reposo[q+1]>alto-.01?.52:0)*u[i];
      pos.array[q+2]=reposo[q+2]+(Math.abs(reposo[q+2])>z-.01?.64*Math.sign(reposo[q+2]):0)*u[i];
    }
    pos.needsUpdate=true;
  });
  return g;
}

const animaciones = new WeakMap();
export function actualizarEstadio(escena, balonPos, dt, alcance=null) {
  const anim=animaciones.get(escena);
  if(!anim || !(dt>0)) return;
  const paso=Math.min(.1,dt);
  anim.tiempo+=paso;
  for(const red of anim.redes) red(balonPos,paso);
  if(anim.reducir.matches) return;
  // La onda vertical es común a todas las banderas. La horizontal
  // solo cambia entre columnas de una misma bandera.
  // Reutilizar el volumen de la cámara principal. En mosaico se actualizan
  // todas. La fase depende del reloj común, aun al regresar desde fuera.
  let ondas;
  for(const {bandera,vertices,fase,columnas} of anim.telas){
    if(alcance&&!alcance.intersectsObject(bandera))continue;
    if(!ondas){
      ondas=anim.ondas??=new Float32Array(vertices.count);
      for(let i=0;i<vertices.count;i++){
        const u=(vertices.getX(i)+2.3)/4.6;
        ondas[i]=.065*Math.sin(15*u-7*anim.tiempo+vertices.getY(i));
      }
    }
    for(let j=0;j<columnas;j++){
      const u=(vertices.getX(j)+2.3)/4.6;
      const base=.22*Math.sin(9*u-4*anim.tiempo+fase);
      for(let i=j;i<vertices.count;i+=columnas)vertices.setZ(i,u*(base+ondas[i]));
    }
    vertices.needsUpdate=true;
  }
}

const CAJA = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.8 });

// Las vallas y banderas reutilizan la misma textura reducida de cada marca.
function medirLogo(rgba,w,h,fondo) {
  let x0=w,y0=h,x1=-1,y1=-1,lum=0,peso=0,transparentes=0;
  for(let i=0;i<w*h;i++){
    const p=i*4,a=rgba[p+3];
    if(!a){transparentes++;continue;}
    const x=i%w,y=Math.floor(i/w);
    x0=Math.min(x0,x);x1=Math.max(x1,x);
    y0=Math.min(y0,y);y1=Math.max(y1,y);
    lum+=a*(.2126*rgba[p]+.7152*rgba[p+1]+.0722*rgba[p+2]);
    peso+=a;
  }
  if(!peso)return null;
  // Un archivo blanco transparente puede llegar sin el sufijo -oscuro.
  const claro=transparentes>0 && lum/peso>170;
  return {x:x0/w,y:y0/h,ancho:(x1+1-x0)/w,alto:(y1+1-y0)/h,
    fondo:claro&&(!fondo||fondo==='#fff')?'#14223a':(fondo||'#fff')};
}

function dibujarLogo(c,w,h,img,r) {
  const ancho=img.width*r.ancho,alto=img.height*r.alto;
  const escala=Math.min((w-24)/ancho,(h-12)/alto);
  const dx=ancho*escala,dy=alto*escala;
  const copias=Math.min(4,Math.max(1,Math.floor(w/(dx+50))));
  c.fillStyle=r.fondo;c.fillRect(0,0,w,h);
  c.imageSmoothingQuality='high';
  for(let j=0;j<copias;j++){
    c.drawImage(img,img.width*r.x,img.height*r.y,ancho,alto,
      w*(j+.5)/copias-dx/2,(h-dy)/2,dx,dy);
  }
}

function crearPaneles() {
  const bases = ['#c31736','#151c2c','#a10b28','#291724','#c31736'];
  return PATROCINADORES.map((item,id)=>{
    const tex=texturaCanvas(1024,116,(c,w,h)=>{
      c.fillStyle=bases[id%bases.length]; c.fillRect(0,0,w,h);
      c.fillStyle='#fff5eb'; c.fillRect(0,110,w,6);
      c.save(); c.translate(102,56); c.rotate(Math.PI/4);
      for(let i=0;i<=id;i++){ c.fillRect(i*12-31,-29,8,58); }
      c.restore();
      c.fillStyle='white';c.font='italic 900 78px Arial';
      c.textAlign='center';c.textBaseline='middle';c.fillText(item.nombre||item,551,60,776);
    });
    const mat=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,toneMapped:false});
    // Una sola placa, legible también desde la cámara a espaldas de la valla.
    mat.onBeforeCompile=shader=>{
      const caras=THREE.ShaderChunk.map_fragment.replace('vMapUv','vec2(gl_FrontFacing ? vMapUv.x : 1.0-vMapUv.x, vMapUv.y)');
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',caras);
    };
    const tela=mat.clone();
    tela.onBeforeCompile=mat.onBeforeCompile;
    if(item.imagen){
      const img=new Image();
      img.onload=()=>{
        const cv=document.createElement('canvas');
        const k=Math.min(1,512/Math.max(img.width,img.height));
        cv.width=Math.max(1,Math.round(img.width*k));
        cv.height=Math.max(1,Math.round(img.height*k));
        const ctx=cv.getContext('2d');
        ctx.drawImage(img,0,0,cv.width,cv.height);
        const r=medirLogo(ctx.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height,item.fondo);
        if(!r){console.warn('Logo sin píxeles visibles',item.nombre);return;}
        dibujarLogo(tex.image.getContext('2d'),1024,116,cv,r);
        tex.needsUpdate=true;
        // La tela mide 4,6 × 0,89 m. Reutilizar el dibujo de 7,92 × 0,9 m aplastaba la marca.
        tela.map=texturaCanvas(600,116,(c,w,h)=>dibujarLogo(c,w,h,cv,r));
      };
      img.onerror=()=>console.warn('No se pudo leer el logo',item.nombre);
      img.src=item.imagen;
    }
    return {mat,tela};
  });
}

function vallas(escena,{largo:L,ancho:W},anim) {
  const {paneles}=anim;
  if(!paneles.length)return;
  const tramo = 8, alto = 0.9, sep = 3.2;
  const placas=paneles.map(()=>[]),palos=[];
  const placa=new THREE.PlaneGeometry(tramo-.08,alto);
  const asta=new THREE.CylinderGeometry(.03,.04,4.5,6);
  const tela=new THREE.PlaneGeometry(4.6,.89,18,3);
  // Envolvente de toda la oscilación. La geometría inicial solo ondula 14 cm.
  tela.boundingSphere=new THREE.Sphere(new THREE.Vector3(),Math.hypot(2.3,.445,.22+.065)+.001);
  const vertices=tela.attributes.position;
  for(let k=0;k<vertices.count;k++)vertices.setZ(k,.14*Math.sin(vertices.getX(k)*4));
  let i=0;
  const poner=(x,z,ry)=>{
    const id=i++%paneles.length;
    placas[id].push(placa.clone().rotateY(ry).translate(x,alto/2,z));
    if(i%2===1 && Math.abs(z)>W/2){
      const bandera=new THREE.Mesh(tela.clone(),paneles[id].tela);
      bandera.userData.panel=true;
      anim.telas.push({bandera,vertices:bandera.geometry.attributes.position,fase:i*.8,columnas:tela.parameters.widthSegments+1});
      bandera.rotation.y=ry;bandera.position.set(x,4,z+Math.sign(z)*2);
      palos.push(asta.clone().translate(x-2.3*Math.cos(ry),2.25,bandera.position.z));
      escena.add(bandera);
    }
  };
  for (const s of [-1, 1]) {
    const horizontal=Math.floor((L+8.8)/tramo),vertical=Math.floor((W+6.4)/tramo);
    for(let n=0;n<horizontal;n++)poner((n-(horizontal-1)/2)*tramo,s*(W/2+sep),s>0?Math.PI:0);
    for(let n=0;n<vertical;n++)poner(s*(L/2+sep+1.2),(n-(vertical-1)/2)*tramo,s>0?-Math.PI/2:Math.PI/2);
  }
  // Una llamada por marca en los cuatro lados y otra para todas las astas.
  for(let id=0;id<paneles.length;id++)if(placas[id].length){
    const m=new THREE.Mesh(unirPiezas(placas[id]),paneles[id].mat);
    m.userData.panel=true;
    escena.add(m);
  }
  if(palos.length)escena.add(new THREE.Mesh(unirPiezas(palos),CAJA));
}

function texturaPublico() {
  return texturaCanvas(512, 256, (c, w, h) => {
    c.fillStyle = '#2b3036'; c.fillRect(0, 0, w, h);
    const colores = ['#c31736','#f02c41','#fcf6ea','#e6e5df','#a2132d','#872030','#fefefe','#1c2c42'];
    for (let fila = 0; fila < 16; fila++) {
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(0, fila * 16 + 13, w, 2);
      for (let x = 2; x < w; x += 8) {
        if (Math.random() < 0.12) continue;
        const y = fila * 16 + 3 + Math.random() * 2;
        c.fillStyle = colores[(Math.random() * colores.length) | 0];
        c.fillRect(x, y + 4, 6, 6);
        c.fillStyle = ['#f1c7a4', '#b77c55', '#6a4129', '#d9a77f'][(Math.random() * 4) | 0];
        c.fillRect(x + 1.5, y, 3, 4);
      }
    }
  });
}

function tribunas(escena,{largo:L,ancho:W}) {
  const tex = texturaPublico();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const estructura = new THREE.MeshStandardMaterial({ color: '#59626b', roughness: 0.9 });
  const techo = new THREE.MeshStandardMaterial({ color: '#c9cfd4', roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });

  const lona = texturaCanvas(2048,128,(c,w,h)=>{
    c.fillStyle='#c31736';c.fillRect(0,0,w,h);
    c.fillStyle='#fff'; c.font='italic 900 92px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText('MARK   /   LIMA, PERÚ',w/2,h/2+3);
    for(const lado of [-1,1]){
      c.save();c.translate(lado===1?0:w,0);c.scale(lado,1);
      for(let i=0;i<4;i++){c.fillRect(i*95,0,58,h);}
      c.restore();
    }
  });
  const hinchada = new THREE.MeshBasicMaterial({map:lona,toneMapped:false});
  const gradas=[],cubiertas=[];
  escena.userData.sede=indice=>{
    escena.userData.indiceSede=indice;
    const estilo=escena.userData.look7;
    const nivel=estilo?.nivel||0;
    estructura.color.set(estilo?.gradas||['#59626b','#964a38','#876641'][indice]);
    techo.color.set(['#c9cfd4','#f5d0bf','#e5b244'][indice]);
    gradas.forEach((g,i)=>{
      const base=indice===1?(i<2?1.3:.62):indice===2?(i<2?.75:1.35):1;
      g.scale.y=base*(1+.13*nivel);
      // Más filas reales de espectadores en la textura, sin estirar las caras.
      const hinchas=g.children[0].material;
      hinchas.map.repeat.y=-2-nivel*.5;
      hinchas.color.set('#ffffff');
      if(estilo?.gradas)hinchas.color.lerp(estructura.color,.52);
      cubiertas[i].scale.z=1+nivel*.13;
      cubiertas[i].updateMatrix();
      g.updateMatrix();g.traverse(m=>m.matrixWorldAutoUpdate=true);
      g.updateMatrixWorld(true);g.traverse(m=>m.matrixWorldAutoUpdate=false);
    });
    cubiertas.forEach((g,i)=>g.visible=nivel===2||indice===0||indice===1&&i<2||indice===2&&i>=2);
    hinchada.color.set(['#ffffff','#ffd6ae','#fff6e6'][indice]);
  };
  const tribuna = (largo, prof, alto, x, z, ry) => {
    const g = new THREE.Group();
    g.name='tribuna-'+gradas.length;
    const incl = Math.atan2(alto, prof), lado = Math.hypot(alto, prof);
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(largo / 16, -2);   // negativo: las cabezas quedan arriba
    const m = new THREE.Mesh(new THREE.PlaneGeometry(largo, lado), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    m.rotation.x = -Math.PI / 2 - incl; m.position.set(0, alto / 2 + 1.2, prof / 2);
    m.receiveShadow = true;
    g.add(m);
    const frente = new THREE.Mesh(new THREE.BoxGeometry(largo, 1.2, 0.3), estructura); frente.position.set(0, 0.6, 0); g.add(frente);
    const fondo = new THREE.Mesh(new THREE.BoxGeometry(largo, alto + 4, 0.6), estructura); fondo.position.set(0, (alto + 4) / 2, prof + 0.3); g.add(fondo);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(largo + 2, 0.25, prof * 0.8), techo);
    t2.position.set(0, alto + 4.5, prof * 0.62); t2.rotation.x = -0.08; t2.castShadow = true; g.add(t2);gradas.push(g);cubiertas.push(t2);
    for(const x0 of [-largo*.31,0,largo*.31]){
      const barra=new THREE.Mesh(new THREE.PlaneGeometry(largo*.29,largo*.29/16),hinchada);
      barra.rotation.y=Math.PI;
      barra.position.set(x0,alto*.57+1.35,prof*.51);
      g.add(barra);
    }
    g.position.set(x, 0, z); g.rotation.y = ry;
    escena.add(g);
  };
  tribuna(L + 20, 14, 9, 0, W / 2 + 6.5, 0);
  tribuna(L + 20, 14, 9, 0, -W / 2 - 6.5, Math.PI);
  tribuna(W + 14, 9, 6, L / 2 + 8.5, 0, Math.PI / 2);
  tribuna(W + 14, 9, 6, -L / 2 - 8.5, 0, -Math.PI / 2);
}

function torres(escena,{largo:L,ancho:W}) {
  const metal = new THREE.MeshStandardMaterial({ color: '#7d868f', roughness: 0.5, metalness: 0.5 });
  const foco = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff7e0', emissiveIntensity: 0.9 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const g = new THREE.Group();
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 30, 10), metal); poste.position.y = 15; g.add(poste);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.5), metal); panel.position.y = 31; g.add(panel);
    const luz = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 0.1), foco); luz.position.set(0, 31, 0.3); g.add(luz);
    const x = sx * (L / 2 + 14), z = sz * (W / 2 + 20);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z);   // el panel mira al centro de la cancha
    escena.add(g);
  }
}

