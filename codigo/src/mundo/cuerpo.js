// cuerpo.js — Jugador hecho con código: una malla con piel continua, ropa y esqueleto.
//
// No carga ningún archivo de modelo. La forma sale de anatomia.js (músculos, cráneo, cara y
// ropa esculpidos con campos de distancia). Aquí se le da a cada vértice su zona (piel, pelo,
// camiseta, short, medias, bota), sus pesos de piel (qué huesos lo mueven), una oclusión
// ambiental medida en el mismo campo y coordenadas UV para las texturas de relieve.
// Hay dos niveles de detalle: el fino para cámaras cercanas y el liviano para las lejanas.
// Los gestos en animar actúan sobre el esqueleto, sin alterar la posición de juego.

import * as THREE from 'three';
import { optimizarPiel, sombraPiel } from './piel.js';
import { mallasHorneadas } from './mallas-horneadas.js';
import { unirPiezas, texturaCanvas, mapaNormal, ruidoTile } from '../motor/geometria.js';
import { Escultura, extraer, PEINADOS, BRAZO, suave } from './anatomia.js';

// Materiales físicos: tela con trama y brillo de borde (sheen), piel con poros y un tinte
// rojizo en los bordes que imita la luz que atraviesa la piel, pelo con hebras, botas barnizadas y ojos.
// Se crean una sola vez (al primer jugador) y los comparten todos.
let MATERIALES = null;
function materiales() {
  if (MATERIALES) return MATERIALES;
  const PI2 = Math.PI * 2;
  const trama = mapaNormal(128, (x, y) => 0.55 * Math.abs(Math.sin(PI2 * 8 * x) * Math.sin(PI2 * 8 * y)) + 0.45 * ruidoTile(x, y, 32, 7), 2.2);
  trama.repeat.set(45, 45);
  const poros = mapaNormal(128, (x, y) => ruidoTile(x, y, 32, 3) * 0.7 + ruidoTile(x, y, 8, 4) * 0.3, 1.4);
  poros.repeat.set(20, 20);
  const hebras = mapaNormal(128, (x, y) => 0.5 + 0.5 * Math.sin(PI2 * 40 * x + 4 * ruidoTile(x, y, 4, 6)) * (0.6 + 0.4 * ruidoTile(x, y, 16, 8)), 1.6);
  hebras.repeat.set(9, 3);
  MATERIALES = [
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffffff'), normalMap: trama, normalScale: new THREE.Vector2(0.3, 0.3) }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color('#d8644a'), normalMap: poros, normalScale: new THREE.Vector2(0.14, 0.14), clearcoat: 0.08, clearcoatRoughness: 0.55 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, normalMap: hebras, normalScale: new THREE.Vector2(0.35, 0.35) }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.22 }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
  ];
  for(const material of MATERIALES)optimizarPiel(material);
  return MATERIALES;
}
const TELA = 0, PIEL_M = 1, PELO_M = 2, BOTA_M = 3, OJO_M = 4;

const ALTO_CADERA = 0.95;
const CODO = [Math.sin(BRAZO.abre) * BRAZO.humero, -Math.cos(BRAZO.abre) * BRAZO.humero];

// Huesos: nombre, padre, posición relativa al padre (reposo: de pie, brazos un poco abiertos, mirando a +Z).
const HUESOS = [
  ['pelvis', null, [0, ALTO_CADERA, 0]],
  ['torso', 'pelvis', [0, 0.05, 0]],
  ['cuello', 'torso', [0, 0.47, 0]],
  ['cabeza', 'cuello', [0, 0.08, 0.005]],
  ['hombroI', 'torso', [BRAZO.hombro, BRAZO.altoHombro - 1, 0]], ['codoI', 'hombroI', [CODO[0], CODO[1], 0]],
  ['hombroD', 'torso', [-BRAZO.hombro, BRAZO.altoHombro - 1, 0]], ['codoD', 'hombroD', [-CODO[0], CODO[1], 0]],
  ['caderaI', 'pelvis', [0.09, -0.05, 0]], ['rodillaI', 'caderaI', [0, -0.43, 0]], ['tobilloI', 'rodillaI', [0, -0.40, 0]],
  ['caderaD', 'pelvis', [-0.09, -0.05, 0]], ['rodillaD', 'caderaD', [0, -0.43, 0]], ['tobilloD', 'rodillaD', [0, -0.40, 0]],
];
const IDX = Object.fromEntries(HUESOS.map((h, i) => [h[0], i]));
const POS_HUESO = {};
for (const [n, padre, p] of HUESOS) { const b = padre ? POS_HUESO[padre] : [0, 0, 0]; POS_HUESO[n] = [b[0] + p[0], b[1] + p[1], b[2] + p[2]]; }

// Zonas de la superficie. Cada jugador las pinta con sus colores.
const Z = { PIEL: 0, PELO: 1, CAM: 2, DET: 3, SHORT: 4, SHORT_DET: 5, MEDIA: 6, MEDIA_DET: 7, BOTA: 8, SUELA: 9, CEJA: 10, LABIO: 11, MANO: 12 };
const MATERIAL_ZONA = [PIEL_M, PELO_M, TELA, TELA, TELA, TELA, TELA, TELA, BOTA_M, BOTA_M, PIEL_M, PIEL_M, PIEL_M];

// Pesos de piel de una forma en un punto: hueso fijo, mezcla fija o mezcla por altura.
function pesosForma(spec, y, sufijo = '') {
  if (typeof spec === 'string') return [[spec, 1]];
  if (Array.isArray(spec)) return spec;
  const t = spec.y;
  if (y <= t[0][0]) return [[t[0][1], 1]];
  for (let k = 0; k < t.length - 1; k++) {
    if (y <= t[k + 1][0]) {
      const u = suave(t[k][0], t[k + 1][0], y);
      return t[k][1] === t[k + 1][1] ? [[t[k][1], 1]] : [[t[k][1], 1 - u], [t[k + 1][1], u]];
    }
  }
  return [[t[t.length - 1][1], 1]];
}

// Niveles de detalle: tamaño de celda del cuerpo y de la cabeza (metros).
const NIVELES = [{ cuerpo: 0.0086, cabeza: 0.0036 }, { cuerpo: 0.017, cabeza: 0.008 }];
const CAJA_CUERPO = [-0.34, -0.01, -0.18, 0.34, 1.58, 0.28], CAJA_CABEZA = [-0.11, 1.53, -0.14, 0.11, 1.84, 0.15];
const CORTE = 1.555;   // altura donde se unen la malla del cuerpo y la de la cabeza

const PLANTILLAS = new Map();

// El catálogo mantiene la versión geométrica original para el generador y
// como respaldo. No se reconstruye el campo de distancia al abrir el juego.
function leerMalla({n,tri,datos,grupos,ojos,num}) {
  const bytes=atob(datos);
  let p=0;
  const u8=()=>bytes.charCodeAt(p++);
  const u16=()=>u8()+(u8()<<8);
  const pos=new Float32Array(3*n), nor=new Float32Array(3*n), uv=new Float32Array(2*n);
  // Los índices vienen en un byte y WebGL los lee sin normalizar.
  const si=new Uint8Array(4*n), sw=new Float32Array(4*n);
  const zona=new Uint8Array(n), ao=new Float32Array(n), indice=new Uint16Array(3*tri);
  for(let i=0;i<pos.length;i++) pos[i]=u16()/26000-.5;
  for(let i=0;i<nor.length;i++) nor[i]=(u8()-127)/127;
  for(let i=0;i<uv.length;i++) uv[i]=u16()/26000-.5;
  for(let i=0;i<n;i++) zona[i]=u8();
  for(let i=0;i<n;i++) ao[i]=u8()/255;
  for(let i=0;i<si.length;i+=4){
    const registro=u8(), ultimo=registro>>6;
    si[i]=registro&63;
    let suma=0;
    for(let j=1;j<=ultimo;j++){
      si[i+j]=u8();
      const total=u16();
      sw[i+j-1]=(total-suma)/65535;
      suma=total;
    }
    sw[i+ultimo]=(65535-suma)/65535;
  }
  let previo=0;
  for(let i=0;i<indice.length;i++){
    let b=u8(), d=b&127, desplazamiento=7;
    while(b&128){
      b=u8();
      d|=(b&127)<<desplazamiento;
      desplazamiento+=7;
    }
    previo+=(d>>>1)^-(d&1);
    indice[i]=previo;
  }
  return {pos,nor,uv,si,sw,zona,ao,indice,grupos,ojos,num};
}


// Una extracción SDF por nivel. En reposo todas las variantes comparten
// esqueleto, índices y UV. Solo se desplazan los vértices del cabello.
function plantilla(peinado, nivel) {
  const clave = peinado + ':' + nivel;
  if (PLANTILLAS.has(clave)) return PLANTILLAS.get(clave);
  if (peinado !== 1) {
    const base = plantilla(1,nivel);
    const pos = base.pos.slice(), estilo = PEINADOS[peinado];
    for (let v=0;v<base.zona.length;v++) if (base.zona[v]===Z.PELO) {
      const i=3*v, altura=suave(1.68,1.79,pos[i+1]);
      pos[i] *= 1+(estilo.o-PEINADOS[1].o)*9;
      pos[i+1] += altura*(estilo.top-PEINADOS[1].top);
    }
    const variante={...base,pos,attrs:null};
    PLANTILLAS.set(clave,variante);
    return variante;
  }
  if (mallasHorneadas[nivel]) {
    const base=leerMalla(mallasHorneadas[nivel]);
    PLANTILLAS.set(clave,base);
    return base;
  }
  const esc=new Escultura(PEINADOS[1]), N=NIVELES[nivel];
  const cuerpo = extraer(esc, { h:N.cuerpo,caja:CAJA_CUERPO,yMax:CORTE+.008 });
  const cabeza = extraer(esc, { h:N.cabeza,caja:CAJA_CABEZA,yMin:CORTE-.008 });

  const nc = cuerpo.pos.length / 3, nv = nc + cabeza.pos.length / 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), zona = new Uint8Array(nv), ao = new Float32Array(nv);
  pos.set(cuerpo.pos); pos.set(cabeza.pos, nc * 3);
  nor.set(cuerpo.nor); nor.set(cabeza.nor, nc * 3);

  const P = esc.prims, I = esc.i, C = esc.C;
  const dist = new Float64Array(P.length);
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
    const fuente = v < nc ? cuerpo : cabeza;
    const act = fuente.actDe(x, y, z) || esc.todos;

    // Zona: la capa más cercana a la superficie en este punto
    esc.campo(x, y, z, act);
    let capa = 0;
    for (let k = 1; k < 6; k++) if (C[k] < C[capa]) capa = k;
    const ax = Math.abs(x);
    let zn = [Z.PIEL, Z.PELO, Z.CAM, Z.SHORT, Z.MEDIA, Z.BOTA][capa];
    if (zn === Z.PIEL) {
      if (y < 0.93 && ax > 0.2) zn = Z.MANO;
      // Cejas: un arco sobre cada ojo, más grueso hacia adentro
      const u = (ax - 0.012) / 0.042;
      if (u > 0 && u < 1 && z > 0.07) {
        const yc = 1.7035 + 0.0045 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.004 * u * u;
        if (Math.abs(y - yc) < 0.0042 * (1 - 0.45 * u)) zn = Z.CEJA;
      }
      const ly = (y - 1.6085) / 0.0125;
      if (z > 0.083 && Math.abs(ly) < 1 && ax < 0.0205 * Math.sqrt(1 - ly * ly) + 0.0015) zn = Z.LABIO;
    } else if (zn === Z.CAM) {
      const largo = Math.max(...[0, 1].map((s) => (x - esc.S[s][0]) * esc.dir[s][0] + (y - esc.S[s][1]) * esc.dir[s][1]));
      if (y > 1.4 && P[I.cuello].f(x, y, z) < 0.022) zn = Z.DET;                 // cuello de la camiseta
      else if (ax > 0.15 && largo > 0.148) zn = Z.DET;                          // puño de la manga
    } else if (zn === Z.SHORT) {
      if (y < 0.728) zn = Z.SHORT_DET;
    } else if (zn === Z.MEDIA) {
      if (y > 0.432) zn = Z.MEDIA_DET;
    } else if (zn === Z.BOTA) {
      if (y < 0.012) zn = Z.SUELA;
    }
    zona[v] = zn;
    if (zn===Z.PELO) {
      // Raya lateral y mechones cortos peinados hacia la sien opuesta.
      const alza=suave(1.705,1.79,y), raya=x-.034+.17*z;
      pos[v*3]-=.008*alza;
      pos[v*3+1]+=alza*(.003-.005*Math.exp(-raya*raya/.000042)-.038*x);
    }

    // Oclusión ambiental: cuánto se mete el campo al alejarse por la normal (axilas, mentón, orejas)
    let occ = 0, peso = 1;
    for (let k = 2; k <= 4; k+=2) {
      const d = 0.007 * k * k * 0.6 + 0.004;
      occ += (d - esc.campo(x + nx * d, y + ny * d, z + nz * d, act)) * peso;
      peso *= 0.37;
    }
    ao[v] = Math.min(1, Math.max(0.55, 1 - 4.7 * occ));

    // Pesos de piel: las formas más cercanas reparten sus huesos (sin cruzar al otro lado)
    if (y>1.602) {
      si[v*4]=IDX.cabeza;
      sw[v*4]=1;
    } else {
      let dmin = Infinity;
      const lado = ax < 0.004 ? 0 : Math.sign(x);
      // La tela del costado y la axila sigue al torso, no al brazo (si no, se estira al levantarlo)
      const costado = zn===Z.SHORT || zn===Z.SHORT_DET || ((zn===Z.CAM || zn===Z.DET) && ax < BRAZO.hombro-.012);
      for (const k of act.indices) {
        const p = P[k];
        dist[k] = p.soloForma || (p.lado !== 0 && p.lado !== lado) || (costado && p.grupo === 1) ? Infinity : p.f(x, y, z);
        if (dist[k] < dmin) dmin = dist[k];
      }
      const acum = new Map();
      for (const k of act.indices) {
        const e = dist[k] - dmin;
        if (e > 0.04) continue;
        const w = Math.exp(-e / 0.009);
        for (const [b, bw] of pesosForma(P[k].pesos, y)) acum.set(b, (acum.get(b) || 0) + w * bw);
      }
      const lista = [...acum].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const tot = lista.reduce((t, e) => t + e[1], 0);
      lista.forEach(([b, w], j) => { si[v * 4 + j] = IDX[b]; sw[v * 4 + j] = w / tot; });
  
    }

    // UV cilíndricas alrededor de cada miembro (para las texturas de relieve)
    const cx = y > 0.86 && ax > 0.2 ? Math.sign(x) * 0.22 : y < 0.86 && capa !== 3 ? Math.sign(x) * 0.09 : 0;
    const cz = y > 1.55 ? -0.01 : 0;
    uv[v * 2] = Math.atan2(x - cx, z - cz) * (y > 1.55 ? 0.09 : cx ? 0.06 : 0.14);
    uv[v * 2 + 1] = y;
  }

  // Triángulos: los de la cabeza van después de los del cuerpo; cada uno al material de la mayoría
  const tris = [[], [], [], [], []];
  const meter = (idx, base) => {
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] + base, b = idx[t + 1] + base, c = idx[t + 2] + base;
      const ma = MATERIAL_ZONA[zona[a]], mb = MATERIAL_ZONA[zona[b]], mc = MATERIAL_ZONA[zona[c]];
      tris[mb === mc ? mb : ma].push(a, b, c);
    }
  };
  meter(cuerpo.idx, 0); meter(cabeza.idx, nc);
  const indice = [], grupos = [];
  tris.forEach((l, m) => { if (l.length) { grupos.push([indice.length, l.length, m]); for (const i of l) indice.push(i); } });

  // Ojos: el centro del globo queda un poco detrás de la superficie de la cuenca
  const ojos = [1, -1].map((s) => {
    const x = s * 0.032, y = 1.686;
    let z = 0.13;
    while (z > 0.04 && esc.campo(x, y, z) > 0) z -= 0.0005;
    return [x, y, z - 0.0125 + 0.0032];
  });

  // Número: una rejilla pegada a la espalda (sigue la curva de la camiseta)
  const num = { pos: [], uv: [], idx: [] }, S = 8;
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const x = 0.116 - (0.232 * i) / S, y = 1.411 - (0.285 * j) / S;
    let z = -0.3;
    while (z < 0 && esc.campo(x, y, z) > 0) z += 0.0008;
    num.pos.push(x, y, z - 0.003); num.uv.push(i / S, 1 - j / S);
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; num.idx.push(a, a + 1, a + S + 2, a, a + S + 2, a + S + 1); }

  const r = { pos, nor, uv, si, sw, zona, ao, indice: new Uint32Array(indice), grupos, ojos, num };

  PLANTILLAS.set(clave, r);
  return r;
}

const PIELES = ['#e3b08a', '#c98f68', '#a8724c', '#7f4f33', '#5c3a26'];
const PELOS = ['#1b1410', '#2e1f17', '#4a3222', '#0e0e0f', '#5f4630'];

// Three.js sube cada BufferAttribute una vez. Cada peinado cambia las posiciones
// pero conserva el resto de los datos de la plantilla de su nivel de detalle.
const atributosComunes = new WeakMap();
function geometriaJugador(base, colores, local) {
  const g = new THREE.BufferGeometry();
  if (!base.attrs) {
    let comunes = atributosComunes.get(base.indice);
    if (!comunes) {
      comunes = {
        normal: new THREE.BufferAttribute(base.nor, 3), uv: new THREE.BufferAttribute(base.uv, 2),
        skinIndex: new THREE.BufferAttribute(base.si, 4), skinWeight: new THREE.BufferAttribute(base.sw, 4),
        index: new THREE.BufferAttribute(base.indice, 1),
      };
      atributosComunes.set(base.indice, comunes);
    }
    base.attrs = {position: new THREE.BufferAttribute(base.pos, 3), ...comunes};
  }
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, base.attrs[k]);
  g.setIndex(base.attrs.index);
  for (const [a, n, m] of base.grupos) g.addGroup(a, n, m);
  const col = new Float32Array(base.zona.length * 3);
  colorear(base,colores,local,col);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2);
  return g;
}
function colorear(base,colores,local,col){
  for (let v = 0; v < base.zona.length; v++) {
    const x=base.pos[3*v], y=base.pos[3*v+1], z=base.pos[3*v+2];
    const franja = local && base.zona[v]===Z.CAM && z>.04 && Math.abs(x)<.17 && Math.abs(x+.69*(y-1.22))<.054;
    const c = colores[franja ? Z.DET : base.zona[v]], ao = base.ao[v];
    col[v * 3] = c.r * ao; col[v * 3 + 1] = c.g * ao; col[v * 3 + 2] = c.b * ao;
  }
}

function geometriaOjo(iris) {
  const g = new THREE.SphereGeometry(0.0125, 20, 14);
  const p = g.attributes.position, col = [];
  const esclera = new THREE.Color('#e8e1d8'), negro = new THREE.Color('#0a0807'), limbo = iris.clone().multiplyScalar(0.45);
  for (let i = 0; i < p.count; i++) {
    const a = Math.acos(Math.min(1, p.getZ(i) / 0.0125));      // ángulo desde el frente
    const c = a < 0.22 ? negro : a < 0.56 ? iris.clone().lerp(limbo, (a - 0.22) / 0.34) : a < 0.62 ? limbo : esclera;
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function texturaNumero(numero, color, borde, nombre) {
  return texturaCanvas(256,320,(c,w,h)=>{
    c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=color;
    if(nombre){
      c.font='900 54px Arial';
      c.fillText(nombre,w/2,38,232);
    }
    c.font='900 265px Arial';
    c.lineWidth=8; c.strokeStyle=borde; c.lineJoin='round';
    const y=nombre?205:175;
    c.strokeText(String(numero),w/2,y,225);
    c.fillText(String(numero),w/2,y,225);
  });
}

// Los grupos opacos comparten el mismo material de profundidad. En la pasada de
// sombras de WebGL, el primero cubre todos los triángulos. Los demás quedan
// fuera del rango de dibujo. Cada callback restaura el estado para la cámara.
function unirSombras(malla) {
  const g = malla.geometry, primero = g.groups[0];
  let total = 0;
  for (const grupo of g.groups) {
    const mat = malla.material[grupo.materialIndex];
    if (grupo.start !== total || !mat.visible || mat.transparent || mat.alphaTest ||
        mat.displacementMap || mat.side !== THREE.FrontSide || mat.shadowSide != null) return;
    total += grupo.count;
  }
  if (total !== g.index.count || g.groups.length < 2) return;
  // Solo estos cuerpos admiten una pasada de normales sin separar materiales.
  // El dorsal transparente, los ojos y cualquier material nuevo quedan aparte.
  malla.materialesOpacos = malla.material;
  const cantidad = primero.count;
  let inicio, longitud;
  malla.onBeforeShadow = (renderer, objeto, camara, luz, geometria, profundidad, grupo) => {
    if (grupo === primero) primero.count = total;
    else if (grupo) {
      inicio = g.drawRange.start;
      longitud = g.drawRange.count;
      g.setDrawRange(0, 0);
    }
  };
  malla.onAfterShadow = (renderer, objeto, camara, luz, geometria, profundidad, grupo) => {
    if (grupo === primero) primero.count = cantidad;
    else if (grupo) g.setDrawRange(inicio, longitud);
  };
}

// Una sola pose entre los pases de color, sombra y normales de Alta.
// Fuera de ese intervalo se conserva el comportamiento normal de Three.
class EsqueletoJugador extends THREE.Skeleton {
  poseFija = false;
  poseCalculada = false;
  update() {
    if(this.poseFija && this.poseCalculada)return;
    super.update();
    this.poseCalculada=this.poseFija;
  }
}

// opciones: { camiseta, detalle, short, medias, botas, guantes, numero, semilla }
export function crearCuerpo(o) {
  const sem = o.semilla, local = !!o.local;
  const mark = local && o.numero === 7;
  const peinado = mark ? 1 : (sem * 5 + 1) % PEINADOS.length;
  const C = (h) => new THREE.Color(h);
  const piel = C(mark ? '#d49b72' : PIELES[sem % PIELES.length]);
  const pelo = C(mark ? '#121114' : PELOS[(sem * 7 + 3) % PELOS.length]);
  const colores = [];
  colores[Z.PIEL] = piel;
  colores[Z.PELO] = pelo;
  colores[Z.CEJA] = pelo.clone().lerp(piel, 0.25);
  colores[Z.LABIO] = piel.clone().lerp(piel.clone().multiply(C('#c98478')), 0.55);
  colores[Z.MANO] = o.guantes ? C(o.guantes) : piel;
  colores[Z.CAM] = C(o.camiseta); colores[Z.DET] = C(o.detalle);
  colores[Z.SHORT] = C(o.short); colores[Z.SHORT_DET] = C(o.detalle).lerp(C(o.short), 0.15);
  colores[Z.MEDIA] = C(o.medias); colores[Z.MEDIA_DET] = C(o.detalle);
  colores[Z.BOTA] = C(o.botas); colores[Z.SUELA] = C('#2a2b2e');

  // Esqueleto
  const raiz = new THREE.Group();
  raiz.rotation.order = 'YXZ';
  const cuerpo = new THREE.Group();
  raiz.add(cuerpo);
  const huesos = {};
  for (const [n, padre, p] of HUESOS) {
    const h = new THREE.Bone(); h.name = n; h.position.set(...p);
    huesos[n] = h;
    (padre ? huesos[padre] : cuerpo).add(h);
  }
  cuerpo.updateMatrixWorld(true);
  const esqueleto = new EsqueletoJugador(HUESOS.map((h) => huesos[h[0]]));

  // Dos mallas sobre el mismo esqueleto: fina (cerca) y liviana (lejos)
  const mallas = [0, 1].map((nivel) => {
    const base = plantilla(peinado, nivel);
    const m = new THREE.SkinnedMesh(geometriaJugador(base, colores, local), materiales());
    m.castShadow = true;
    m.customDepthMaterial=sombraPiel;
    unirSombras(m);
    // Envolvente local conservadora para el salto, la barrida y la estirada del arquero.
    // Three.js descarta al jugador por vista sin recorrer vértices animados por CPU.
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.8);
    cuerpo.add(m);
    m.bind(esqueleto);
    return m;
  });
  mallas[0].visible = false;
  const base = plantilla(peinado, 0);

  // Ojos, pegados al hueso de la cabeza
  const IRIS = [C('#4a2c17'), C('#2b1a10'), C('#5b4126'), C('#3b4a2a')][sem % 4];
  const gOjo = geometriaOjo(IRIS);
  const pc = POS_HUESO.cabeza;
  // Los dos ojos son rígidos con respecto al mismo hueso.
  const par = base.ojos.map(([x,y,z])=>gOjo.clone().translate(x-pc[0],y-pc[1],z-pc[2]));
  huesos.cabeza.add(new THREE.Mesh(unirPiezas(par),materiales()[OJO_M]));

  // Número en la espalda, pegado al hueso del torso
  const gn = new THREE.BufferGeometry();
  const pt = POS_HUESO.torso;
  gn.setAttribute('position', new THREE.Float32BufferAttribute(base.num.pos.map((v, i) => v - pt[i % 3]), 3));
  gn.setAttribute('uv', new THREE.Float32BufferAttribute(base.num.uv, 2));
  gn.setIndex(base.num.idx); gn.computeVertexNormals();
  const num = new THREE.Mesh(gn, new THREE.MeshStandardMaterial({ map: texturaNumero(o.numero, o.detalle, o.camiseta, o.nombre), transparent: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  // El dorsal es una única lámina sobre la camiseta. No necesita dos pasadas transparentes.
  num.material.forceSinglePass=true;
  huesos.torso.add(num);

  const fis = 0.97 + ((sem * 13) % 7) / 100;                  // complexión
  const alto = 0.96 + ((sem * 37) % 9) / 100;                 // estaturas de 1,73 a 1,88 m
  cuerpo.scale.set(alto * fis, alto, alto * fis);

  let anterior='';
  function equipar(k,dorsal,nombre=''){
    const clave=[k.camiseta,k.detalle,k.short,k.medias,dorsal,nombre].join('|');
    if(anterior===clave)return;
    anterior=clave;
    colores[Z.CAM].set(k.camiseta);colores[Z.DET].set(k.detalle);
    colores[Z.SHORT].set(k.short);colores[Z.SHORT_DET].set(k.detalle).lerp(colores[Z.SHORT],.15);
    colores[Z.MEDIA].set(k.medias);colores[Z.MEDIA_DET].set(k.detalle);
    mallas.forEach((m,n)=>{
      const src=plantilla(peinado,n),attr=m.geometry.attributes.color;
      colorear(src,colores,local,attr.array);
      attr.needsUpdate=true;
    });
    num.material.map.dispose();num.material.map=texturaNumero(dorsal,k.detalle,k.camiseta,nombre);
    num.material.needsUpdate=true;
  }
  return { raiz, cuerpo, mallas, ...huesos, equipar, fase: sem * 2.39996, reloj: 0, guardia: 0 };
}

// Elige el nivel de detalle según la distancia a la cámara principal.
export function elegirDetalle(c, distancia, fino = true) {
  const cerca = fino && distancia < 16;
  c.mallas[0].visible = cerca; c.mallas[1].visible = !cerca;
}

// Decodifica las mallas precalculadas antes de empezar.
export function prepararCuerpos() {
  for (let p = 0; p < PEINADOS.length; p++) for (let n = 0; n < NIVELES.length; n++) plantilla(p, n);
}

const mezclar = (a, b, t) => a + (b - a) * t;


// Cinemática inversa de dos segmentos. La trayectoria de cada tobillo se
// resuelve respecto de su cadera para no alargar huesos ni hundir la suela.
function rodilla(z, vertical) {
  const coseno = (z*z + vertical*vertical - .43*.43 - .40*.40) / (2*.43*.40);
  return Math.acos(Math.min(.998, Math.max(-.93, coseno)));
}
function muslo(z, vertical, r) {
  return -Math.atan2(z,vertical) - Math.atan2(.40*Math.sin(r),.43+.40*Math.cos(r));
}

// Recepción y pérdida van de 1 a 0 en tiempo de partido. Entrar y salir del
// gesto con velocidad cero evita saltos al volver a la zancada normal.
function pulso(restante, pico) {
  return suave(0,pico,1-restante)*suave(0,1-pico,restante);
}

// Pose de cada cuadro. e = { vel, accion, arquero, sostiene, protegiendo, recepcion, perdida, dt, ... }
// Convención: rotation.x negativo = la pierna o el brazo van hacia adelante.
export function animar(c, e) {
  const dt = e.dt;
  if(!c.reloj)c.guardia=0;
  c.reloj += dt;
  const s = Math.min(1, e.vel / 7.6);
  // Respuesta continua al cambio de apoyo. El ángulo cruza ±π sin dar una vuelta entera.
  const yaw=c.raiz.rotation.y;
  const paso=dt>0?1-Math.exp(-dt*13):1;
  const giro=yaw-(c.rumboPrevio??yaw);
  const acel=dt>0?(e.vel-(c.velPrevia??e.vel))/dt:0;
  const curva=dt>0?(Math.abs(giro)<=Math.PI?giro:Math.atan2(Math.sin(giro),Math.cos(giro)))/dt:0;
  c.rumboPrevio=yaw;c.velPrevia=e.vel;
  const inclinar=(x,limite)=>Math.min(limite,Math.max(-limite,x));
  c.balance=mezclar(c.balance||0,inclinar(curva*s*.046,.21),paso);
  c.empuje=mezclar(c.empuje||0,inclinar(acel*.005,.091),paso);
  const zancada = .69 + .97*s;
  c.fase = e.fase ?? (c.fase + dt * e.vel * Math.PI / zancada);
  const f = c.fase, seno=Math.sin(f), coseno=Math.cos(f), doble=seno*seno;
  const mueve = suave(.06, 1.28, e.vel);
  const libre=!e.accion&&!(e.celebra>=0)&&!e.arquero;
  const amago=libre&&e.finta>0?Math.max(0,1-e.finta/.34):0;
  const pesoLateral=amago?(e.lado||1)*Math.sin(Math.PI*amago)*Math.sin((amago-.25)*Math.PI*1.8):0;
  const rodeo=amago?Math.sin(Math.PI*amago)**2:0;
  const saleI=e.lado>=0?rodeo:0,saleD=rodeo-saleI;
  const disponible=libre&&!(e.lamento>=0)&&!e.sostiene;
  const salida=disponible?1-rodeo:
    e.accion?.tipo==='patada'&&!e.arquero&&!(e.celebra>=0)?1-suave(0,e.accion.contacto,e.accion.t):0;
  const recibe=salida&&e.conBalon&&e.recepcion>0?salida*pulso(e.recepcion,.39):0;
  const pierde=disponible&&!e.conBalon&&e.perdida>0?pulso(e.perdida,.28):0;
  // Soltar la protección gradualmente, incluso al iniciar una patada.
  // Desactivar su influencia antes de que el pie llegue a la pelota.
  const protege=disponible&&e.conBalon&&!amago&&e.protegiendo;
  let guardia=0;
  if(protege||c.guardia){
    c.guardia=mezclar(c.guardia||0,protege?1:0,paso);
    if(c.guardia<.001)c.guardia=0;
    guardia=c.guardia*salida;
  }
  // El jugador puede mirar a la pelota mientras se desplaza a un costado.
  // Resolver el apoyo en los ejes del cuerpo, también al frenar y retroceder.
  let frente=1,cruce=0;
  if(e.velocidad&&e.vel>.06){
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    frente=(e.velocidad.x*sn+e.velocidad.z*cs)/e.vel;
    cruce=(e.velocidad.x*cs-e.velocidad.z*sn)/e.vel;
  }

  // En apoyo la bota retrocede a la velocidad de la cancha. En recobro sube
  // primero el talón y la rodilla conduce la pierna hacia el paso siguiente.
  const torsion=(.045+.083*s)*mueve;
  const amplitud=zancada/(Math.PI*c.cuerpo.scale.z)*mueve;
  const talon=(.07+.305*s)*mueve;
  const largo=amplitud*seno*(1+doble*(.18-.29*doble));
  const avance=largo*frente-.054*torsion*seno;
  // Rodear la pelota con el empeine antes de salir por el lado elegido.
  // Al recibir en carrera solo se ofrece el pie en recobro. A pie firme,
  // presentar el interior derecho y recogerlo para amortiguar el pase.
  const alza=coseno-.36*seno;
  const pie=e.accion?.pieElegido??e.pieElegido;
  const zurdo=pie===-1;
  const recibeI=recibe?(zurdo?recibe:pie===1?0:recibe*mueve*suave(0,.68,alza)):0;
  const recibeD=recibe?(zurdo?0:pie===1?recibe:recibe*mezclar(1,suave(0,.68,-alza),mueve)):0;
  const alcance=recibe?(.22-.14*mueve)*(.58+.55*e.recepcion):0;
  const zI=mezclar(avance-.30*talon*Math.max(0,coseno)**2,.285,saleI)+alcance*recibeI;
  const zD=mezclar(-avance-.30*talon*Math.max(0,-coseno)**2,.285,saleD)+alcance*recibeD;
  let altura=mezclar(.945,.916-.059*s+(.013+.044*s)*doble,mueve)-.036*Math.abs(pesoLateral);
  altura-=(.063*guardia+.033*recibe+.029*pierde)*(1-.56*s);
  const limite=.826-.036*mueve;
  const vI=extensionSuave(zI,altura-.12-talon*Math.max(0,alza)**2-.085*saleI-.054*recibeI,limite);
  const vD=extensionSuave(zD,altura-.12-talon*Math.max(0,-alza)**2-.085*saleD-.054*recibeD,limite);
  let rI=rodilla(zI,vI), rD=rodilla(zD,vD);
  let mI=muslo(zI,vI,rI), mD=muslo(zD,vD,rD);

  const balanceo=(.27+.48*s)*Math.sin(f+.13)*mueve;
  let hI = balanceo+.17*s, hD = -balanceo+.17*s;
  let cI = -.18-(.3+.86*s)*mueve+.17*balanceo, cD = cI-.34*balanceo;
  let abreI = .105+.055*s, abreD = -abreI;
  let inclina = .055+.185*s;
  let giroTorso = torsion*seno;
  const respira = Math.sin(c.reloj * 2.1) * 0.012 * (1 - mueve);
  inclina += respira;
  let rodar = 0;
  const vuelco=libre?(c.balance*mueve+.28*pesoLateral):0;
  if(libre){
    inclina+=c.empuje*mueve;
    giroTorso+=.18*pesoLateral;
    abreI+=Math.max(0,vuelco)*1.55;
    abreD+=Math.min(0,vuelco)*1.55;
  }
  const firma=c.firma;
  if(amago&&firma&&firma.finta!=='clasica'){
    // Variar hombros y brazos dentro de los 340 ms de la finta. Las botas
    // siguen la trayectoria del motor incluso con el ritmo al máximo.
    const onda=rodeo*firma.amplitud;
    const pulso=Math.sin(Math.PI*(amago-.15)*firma.ritmo)*(e.lado||1)*onda;
    if(firma.finta==='hombro'){
      giroTorso+=.29*pulso;
      inclina+=.16*onda;
      hI-=.66*pulso;hD+=.66*pulso;
      cI-=.34*onda;cD-=.34*onda;
    }else{
      abreI+=.73*onda;abreD-=.73*onda;
      giroTorso-=.15*pulso;
      hI-=.33*pulso;hD+=.33*pulso;
    }
  }
  let interior=0, golpeo=0;
  let mirada=0, perfil=0;
  if(libre&&e.amagoPrevio>0&&!e.conBalon&&pie){
    const anticipo=Math.min(1,e.amagoPrevio);
    perfil-=.28*pie*anticipo;
    inclina+=.085*anticipo;mirada+=.17*anticipo;
    abreI+=(zurdo?.18:.42)*anticipo;abreD-=(zurdo?.42:.18)*anticipo;
    hI+=.25*pie*anticipo;hD-=.25*pie*anticipo;
  }
  if(guardia||recibe||pierde){
    // El antebrazo izquierdo guarda distancia. Perfilar los hombros sin
    // girar la pelvis mantiene el pie de apoyo plantado durante el giro.
    perfil=.35*guardia+.12*(recibeD-recibeI)-.22*pierde;
    inclina+=.13*guardia+.10*recibe-.16*pierde;
    abreI+=.68*guardia+.21*recibe+.33*pierde;
    abreD-=.23*guardia+.17*recibe+.23*pierde;
    hI=mezclar(hI,-.24,guardia)+.19*pierde;
    hD=mezclar(hD,.31,guardia)-.29*pierde;
    cI=mezclar(cI,-.78,guardia);
    cD=mezclar(cD,-.96,guardia);
    mirada=.14*recibe+.06*guardia+.15*pierde;
  }

  // Arquero listo: rodillas flexionadas y brazos abiertos
  if (e.arquero && e.vel < 2.5 && !e.sostiene) {
    const k = 1 - suave(.35,2.5,e.vel);
    rI = mezclar(rI, 0.55, k); rD = mezclar(rD, 0.55, k);
    mI = mezclar(mI, -0.38, k); mD = mezclar(mD, -0.38, k);
    altura = mezclar(altura, 0.84, k);
    inclina = mezclar(inclina, 0.32, k);
    abreI = mezclar(abreI, 0.55, k); abreD = mezclar(abreD, -0.55, k);
    hI = mezclar(hI, -0.5, k); hD = mezclar(hD, -0.5, k);
    cI = mezclar(cI, -0.6, k); cD = cI;
  }

  // Balón en las manos (arquero)
  if (e.sostiene) {
    hI = -1.15; hD = -1.15; cI = -0.9; cD = -0.9; abreI = 0.18; abreD = -0.18;
  }

  // --- Acciones ---
  const a = e.accion;
  if (a && a.tipo === 'patada') {
    // El contacto coincide con el empeine al frente, no con la carga.
    const t = a.t, tc = a.contacto, k = a.fuerza;
    const pase=a.clase&&a.clase!=='tiro';
    const carga = suave(0, tc * .47, t);
    const tramo=tc*.53, fin=pase?.095:.12;
    const u=Math.min(1,Math.max(0,1+(t-tc)/tramo)),v=Math.min(1,Math.max(0,(t-tc)/fin));
    const golpe=u*u*(3-2*u), sigue=v*v*(3-2*v);
    const peso = carga * (1 - suave(tc + fin, tc + .32, t));
    golpeo=peso;
    interior=pase?peso*(a.tipoPase==='centro' ? .25 : .45):0;
    // Dos cúbicas de Hermite con la misma velocidad angular a ambos lados
    // del contacto. Así el pie atraviesa la pelota sin frenarse al liberarla.
    const impulso=(pase?3.6:5.5)+4*k;
    const enlace=impulso*(tramo*u*u*(1-u)-fin*v*(1-v)*(1-v));
    const arco=mezclar((pase?.18:.34)+.27*k,-.425,golpe)-sigue*((pase?.10:.19)+.56*k);
    const flexion=mezclar((pase?.72:1.04)+.28*k,.17,golpe)-.065*sigue;
    mD=mezclar(mD,zurdo?-.18:arco+enlace,peso);
    rD=mezclar(rD,zurdo?.32:flexion,peso);
    mI=mezclar(mI,zurdo?arco+enlace:-.18,peso);
    rI=mezclar(rI,zurdo?flexion:.32,peso);
    altura = mezclar(altura,.938,peso);
    // El brazo libre estabiliza el tronco cuando la pierna acelera hacia el impacto.
    const libre=-.37+.77*golpe, contrario=.41-.68*golpe;
    hI=mezclar(hI,zurdo?contrario:libre,peso);
    hD=mezclar(hD,zurdo?libre:contrario,peso);
    const extiende=(.69+.16*k*golpe)*peso;
    abreI+=zurdo?.3*peso:extiende;abreD-=zurdo?extiende:.3*peso;
    inclina = mezclar(inclina,.14-.22*sigue*k,peso);
    giroTorso = mezclar(giroTorso, (zurdo?-1:1)*(.28-.54*golpe)*k, peso);
    // Al soltar el pase, levantar la vista hacia el compañero o el centro.
    if(pase)mirada-=(a.tipoPase==='centro'?.20:.09)*suave(tc,tc+.12,t)*(1-suave(tc+.16,tc+.41,t));
  }
  if (a && a.tipo === 'estirada') {
    // Rueda sobre el eje adelante hacia a.lado, en el aire y luego tendido. Sin rebotar.
    const t = a.t;
    const sube = suave(0, 0.3, t), cae = suave(0.25, 0.55, t), vuelve = suave(1.0, 1.45, t);
    const vuelo=sube*(1-vuelve);
    rodar = a.lado * 1.48 * vuelo;
    altura = mezclar(altura,.82-.19*cae,vuelo);
    abreI=mezclar(abreI,2.64,vuelo); abreD=-abreI;
    hI*=1-vuelo; hD*=1-vuelo;
    cI=mezclar(cI,-.15,vuelo); cD=mezclar(cD,-.15,vuelo);
    mI=mezclar(mI,-.35,vuelo); mD=mezclar(mD,.1,vuelo);
    rI=mezclar(rI,.3,vuelo); rD=mezclar(rD,.2,vuelo);
    inclina=mezclar(inclina,.05,vuelo); giroTorso*=1-vuelo;
  }
  if (a && a.tipo === 'barrida') {
    const t = a.t, baja = suave(0, 0.15, t) * (1 - suave(0.5, 0.75, t));
    altura = mezclar(altura, 0.45, baja);
    mD = mezclar(mD, -1.25, baja); rD = mezclar(rD, 0.1, baja);
    mI = mezclar(mI, -0.2, baja); rI = mezclar(rI, 1.7, baja);
    inclina = mezclar(inclina, -0.45, baja);
    abreI = mezclar(abreI, 0.7, baja); abreD = mezclar(abreD, -0.7, baja);
  }

  // Al despegar, la figura recoge una rodilla. Flexiona ambas al preparar
  // el impulso y al absorber la caída, siempre antes de calcular el apoyo.
  let cabezaGol = 0;
  if (e.celebra >= 0 && (!a || a.tipo==='patada')) {
    const t=e.celebra, fase=(e.dorsal||0)*1.37;
    const k=suave(0,.42,t)*(1-suave(2.95,3.38,t));
    const sube=suave(1.12,1.62,t);
    const brazo=e.figura ? 1.58+.78*sube : 2.16+.27*Math.sin(7*t+fase);
    abreI=mezclar(abreI,brazo+.12*Math.sin(6*t+fase),k);
    abreD=mezclar(abreD,-brazo+.12*Math.cos(6*t+fase),k);
    hI=mezclar(hI,-.24,k); hD=mezclar(hD,-.18,k);
    cI=mezclar(cI,-.25-.38*sube,k); cD=mezclar(cD,-.23-.32*sube,k);
    inclina=mezclar(inclina,-.04-.08*sube,k);
    giroTorso+=.11*k*Math.sin(t*6+fase);
    cabezaGol=-.08*k;
    if(firma&&firma.gol!=='clasica'&&e.figura){
      const pulso=Math.sin(t*6*firma.ritmo);
      const a=firma.amplitud;
      if(firma.gol==='alas'){
        const ala=(.28+.36*pulso)*a;
        abreI=mezclar(abreI,1.46+ala,k);abreD=mezclar(abreD,-1.46+ala,k);
        cI=mezclar(cI,-.13,k);cD=mezclar(cD,-.13,k);
        giroTorso+=.17*k*pulso*a;
      }else if(firma.gol==='puno'){
        abreI=mezclar(abreI,.49,k);abreD=mezclar(abreD,-2.26-.44*pulso*a,k);
        cD=mezclar(cD,-.69+.47*pulso,k);
        hI=mezclar(hI,-.65,k);cI=mezclar(cI,-1.25,k);
        giroTorso+=.12*k*a*pulso;
      }else{
        abreI=mezclar(abreI,2.12+.35*pulso*a,k);abreD=mezclar(abreD,-.25,k);
        hD=mezclar(hD,-1.05,k);cD=mezclar(cD,-1.29,k);
        cabezaGol+=.11*k*pulso;
      }
    }
    if(e.dupla){
      // Doble bombeo sincronizado, con brazos opuestos para ambos socios.
      const a=suave(1.57,1.88,t)*(1-suave(2.84,3.17,t));
      const bombeo=.5-.5*Math.cos((t-1.75)*Math.PI*3.4);
      const lado=e.figura?1:-1;
      abreI=mezclar(abreI,lado>0?1.82+.86*bombeo:.57,a);
      abreD=mezclar(abreD,lado<0?-1.82-.86*bombeo:-.57,a);
      hI=mezclar(hI,-.44,a);hD=mezclar(hD,-.44,a);
      cI=mezclar(cI,-1.15+.78*bombeo,a);cD=mezclar(cD,-1.15+.78*bombeo,a);
      giroTorso+=lado*.12*a*bombeo;
    }
    if (e.figura) {
      const vuelo=suave(0,.38,e.saltoGol||0);
      const flexion=suave(1.12,1.29,t)*(1-suave(1.29,1.4,t))
        + suave(1.98,2.09,t)*(1-suave(2.09,2.35,t));
      mI=mezclar(mI,-.97,vuelo)-.33*flexion;
      rI=mezclar(rI,1.08,vuelo)+.75*flexion;
      mD=mezclar(mD,.16,vuelo)-.33*flexion;
      rD=mezclar(rD,.68,vuelo)+.75*flexion;
      inclina+=.23*flexion;
      altura-=.09*flexion;
    }
  } else if (e.lamento >= 0 && !a) {
    const k=suave(.18,.91,e.lamento)*(1-suave(2.84,3.36,e.lamento));
    cabezaGol=.37*k;
    inclina=mezclar(inclina,.24,k);
    abreI=mezclar(abreI,.18,k); abreD=mezclar(abreD,-.18,k);
    hI=mezclar(hI,-.18,k); hD=mezclar(hD,-.18,k);
  }

  // Apoyo a partir de la longitud proyectada hasta la suela.
  const plantaI=.12+.43*Math.cos(mI)+.4*Math.cos(mI+rI);
  const plantaD=.12+.43*Math.cos(mD)+.4*Math.cos(mD+rD);
  const apoyo=Math.max(plantaI,plantaD);
  if (!a || a.tipo==='patada') {
    altura = Math.max(apoyo,altura-.002);
    altura+=e.saltoGol||0;
  }

  // Restaurar la altura respecto del campo al girar sobre el eje longitudinal.
  // El anclaje de la raíz lo controla el partido, incluso en repeticiones.
  c.cuerpo.position.set(Math.sin(rodar)*Math.abs(rodar)*.126,0,0);
  c.pelvis.position.y = altura;
  c.pelvis.rotation.y = -giroTorso * 0.6;
  c.torso.rotation.set(inclina, giroTorso * 1.6+perfil, -.036*coseno*mueve-vuelco);
  c.cabeza.rotation.set(-inclina*.76+cabezaGol+mirada+(libre&&e.conBalon ? .065 : 0),-giroTorso*.68+.55*vuelco-.78*perfil,.025*coseno*mueve+.55*vuelco);
  c.raiz.rotation.z = rodar;
  const apertura=(e.arquero?.103:.038)*(1-mueve);
  // El paso interior se acorta para no cruzar las rodillas.
  const lateral=Math.max(-.036,Math.min(.22,cruce*largo*1.18))*(1-golpeo);
  const anchoI=apertura+lateral+.24*saleI-(zurdo?.064*golpeo+.044*recibeI*(1-mueve):0);
  const anchoD=-apertura-lateral-.24*saleD+(zurdo?0:.064*golpeo)+.044*recibeD*(1-mueve);
  c.caderaI.rotation.set(mI,zurdo?interior:0,anchoI);
  c.caderaD.rotation.set(mD,zurdo?0:-interior,anchoD);
  c.rodillaI.rotation.x = rI; c.rodillaD.rotation.x = rD;
  // El pie busca quedar plano cuando apoya
  c.tobilloI.rotation.set(-(mI+rI)*(1-.48*suave(.015,.2,altura-plantaI)),.34*recibeI,-anchoI);
  c.tobilloD.rotation.set(-(mD+rD)*(1-.48*suave(.015,.2,altura-plantaD)),-.34*recibeD,-anchoD);
  c.hombroI.rotation.set(hI,-.22*s,abreI-.1); c.hombroD.rotation.set(hD,.22*s,abreD+.1);   // el reposo ya tiene los brazos abiertos
  c.codoI.rotation.x = cI; c.codoD.rotation.x = cD;
}

// Cerca del límite de 83 cm, flexionar gradualmente la rodilla en vez de
// bloquearla al alcanzar la extensión máxima en mitad de la zancada.
function extensionSuave(z,vertical,limite){
  const d2=z*z+vertical*vertical;
  const margen=d2-limite*limite;
  if(margen<=0)return vertical;
  return Math.sqrt(vertical*vertical-margen*margen/(margen+.688-limite*limite));
}
