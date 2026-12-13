import { sembrar, aleatorio } from '../motor/rng.js';
// partido.js — Reglas, jugadores, inteligencia simple de equipo y control del usuario.
//
// Flujo de cada paso (1/120 s):
//   decidir (IA) → control del usuario → mover jugadores → acciones (patadas, estiradas)
//   → conducción → física del balón → posesión y atajadas → reglas (gol, salidas) → cambio de jugador

import * as THREE from 'three';
import { CANCHA7, CANCHA11, JUGADOR, FORMACION, EQUIPOS, DURACION_MIN, BALON } from '../config.js';
import { Balon, velocidadPaseRaso, velocidadAlPie } from '../motor/fisica.js';
import { crearCuerpo, animar, elegirDetalle } from '../mundo/cuerpo.js';
import { crearBalon3d } from '../mundo/balon3d.js';

const R = BALON.radio, G = 9.81;
const NUMEROS = [1, 2, 4, 3, 8, 9, 7, 5, 6, 10, 11];
// Los ocho suplentes adicionales se crean al elegir once por primera vez.
const defensa=[FORMACION[0],{x:.19,z:.35},{x:.19,z:.65}];
const bandas=[{x:.23,z:.12},{x:.23,z:.88}];
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + aleatorio() * (b - a);
const V = () => new THREE.Vector3();
const BONO_REMONTADA = .10;
const TIEMPO_CONTROL = .18;
const VENTANA_PRIMER_TOQUE = .30;
// Ángulos de salida desde la línea hacia el arco, con el más directo primero.
const SALIDAS = [0,.52,-.52,1,-1].map(angulo=>[Math.cos(angulo),Math.sin(angulo)]);
// Desplazamientos en metros respecto del puesto táctico, en sentido de ataque.
const APOYOS = [[0,0],[.8,-3.6],[.8,3.6],[-2.5,-2],[-2.5,2],[3.2,0],[2.6,-2.8],[2.6,2.8]];
// Mismos índices de plantilla en todas las formaciones, sin alterar dorsales.
const FORMACIONES = {
  '231': FORMACION,
  '433': [...defensa,{x:.41,z:.24},{x:.35,z:.5},{x:.59,z:.83},{x:.63,z:.5},
          ...bandas,{x:.41,z:.76},{x:.59,z:.17}],
  '442': [...defensa,{x:.43,z:.12},{x:.37,z:.37},{x:.43,z:.88},{x:.62,z:.63},
          ...bandas,{x:.37,z:.63},{x:.62,z:.37}],
  '321': [FORMACION[0], {x:.21,z:.2}, {x:.21,z:.8}, {x:.43,z:.28}, {x:.17,z:.5}, {x:.43,z:.72}, FORMACION[6]],
  '222': [FORMACION[0], FORMACION[1], FORMACION[2], {x:.61,z:.33}, {x:.39,z:.29}, {x:.39,z:.71}, {x:.61,z:.67}],
};

class Jugador {
  constructor(equipo, i, escena) {
    this.equipo = equipo;
    this.i = i;
    this.numero = NUMEROS[i];
    this.rol = FORMACION[i]?.rol||(['DEF','DEF','MED','DEL'][i-7]);
    this.arquero = this.rol === 'ARQ';
    this.ataca = equipo === 0 ? 1 : -1;          // hacia qué lado del eje X ataca
    this.p = V(); this.v = V(); this.quiere = V();
    this.yaw = this.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.mira = null;            // punto al que mira cuando va despacio
    this.accion = null;          // { tipo: 'patada' | 'estirada' | 'barrida', t, ... }
    this.enfriar = 0;            // tiempo sin poder tocar el balón
    this.sprint = false;
    this.protegiendo = false;
    this.recibio = this.perdio = -Infinity;
    this.sostiene = false;       // arquero con el balón en las manos
    this.conduce = 0;            // segundos con el balón
    this.esperaPase = 0;
    this.piensa = aleatorio() * 0.15;
    this.plan = null;
    const k = EQUIPOS[equipo], a = this.arquero ? k.arquero : k;
    this.cuerpo = crearCuerpo({
      camiseta: a.camiseta, short: a.short, medias: a.medias, detalle: k.detalle, botas: k.botas,
      guantes: this.arquero ? (equipo === 0 ? '#c8ef4a' : '#f6a33a') : null,
      local: equipo===0 && !this.arquero, nombre: equipo===0 && NUMEROS[i]===7?'MARK':'',
      numero: NUMEROS[i], semilla: equipo * 7 + i * 3 + 1,
    });
    escena.add(this.cuerpo.raiz);
  }
  get adelante() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
  distA(x, z) { return Math.hypot(this.p.x - x, this.p.z - z); }
}

export class Partido {
  constructor(escena, eventos) {
    this.ev = eventos;
    this.campo = CANCHA7;
    this.balon = new Balon(this.campo);
    this.velDeseada = V();
    this.ejeBalon = V(); this.giroBalon = new THREE.Quaternion();
    this.balon3d = crearBalon3d();
    escena.add(this.balon3d);
    this.escena=escena;
    this.equipos = [0, 1].map((e) => FORMACION.map((_, i) => new Jugador(e, i, escena)));
    this.todos = this.equipos.flat();
    this.plantel=this.equipos.map(eq=>eq.slice());
    this.usuario = 0;                // equipo que maneja el usuario
    this.autopiloto = false;         // true = la IA juega también por el usuario (modo demostración)
    this.marcador = [0, 0];
    this.reloj = 0;                  // segundos reales jugados
    this.duracion = DURACION_MIN * 60;
    this.fijo = 0; this.titular = 6;
    this.mentalidad = 0; this.formacion = '231'; this.carta='sprint'; this.bono = 0; this.bonoRival = 0;
    this.reglasPro = false;
    this.estado = 'reanudar';
    this.t = 0;
    this.carga = null;               // 0..1 mientras se mantiene «tiro»
    this.asistenciaPase = 'normal';
    this.cambioDefensa = 'auto';
    this.tiempoCarga = .9;           // segundos para la potencia máxima, incluidos penales
    this.mando = { dir: V(), sprint: false, pase: false, tiroMantiene: false, tiroSuelta: false, cambiar: false,
      filtrado:false, centro:false, finta:false, proteger:false };
    this.receptor = null;
    this.marca = crearMarca(escena, EQUIPOS[this.usuario].camiseta);
    this.dosLocal = false;
    this.segundo = {...this.mando,dir:V()};
    this.control2 = {mando:this.segundo,usuario:1,activo:this.equipos[1][6],carga:null,fijo:0};
    this.marca2 = crearMarca(escena, '#60c9ff');
    this.marca2.visible = false;
    this.activo = this.equipos[this.usuario][6];
    this.reiniciar();
  }

  // ------------------------------------------------------------ reloj y estados
  alinear(forma) {
    if(!Object.hasOwn(FORMACIONES,forma))throw new RangeError('Formación inválida');
    this.formacion=forma;
    const n=FORMACIONES[forma].length;
    this.campo = n === 11 ? CANCHA11 : CANCHA7;
    this.balon.campo = this.campo;
    if(this.fijo>=n)this.fijo=6;
    if(this.titular>=n)this.titular=6;
    if(n!==this.equipos[0].length){
      this.equipos=this.plantel.map((equipo,i)=>{
        while(equipo.length<n)equipo.push(new Jugador(i,equipo.length,this.escena));
        for(const j of equipo)j.cuerpo.raiz.visible=j.i<n;
        return equipo.slice(0,n);
      });
      this.todos=this.equipos.flat();
    }
    for(const j of this.todos){
      const f=this.puesto(j);
      j.rol=j.arquero?'ARQ':f.x<=.25?'DEF':f.x>=.55?'DEL':'MED';
    }
  }
  get activo2(){return this.control2.activo}
  set activo2(j){this.control2.activo=j}
  get carga2(){return this.control2.carga}
  set carga2(v){this.control2.carga=v}
  get minuto() { return Math.min(90, (this.reloj / this.duracion) * 90); }
  get remontadaRestante() {
    if (!this.remontadaHasta || this.dosLocal || this.autopiloto ||
        this.marcador[this.usuario]>=this.marcador[1-this.usuario] || this.estado==='final') return 0;
    return Math.max(0,this.remontadaHasta-this.reloj);
  }
  get porcentajes(){
    const [a,b]=this.posesionSegundos;
    if(a+b<=0)return [0,0];
    const local=Math.round(100*a/(a+b));return [local,100-local];
  }
  get textoReloj() { const s = Math.floor(this.minuto * 60); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

  reiniciar() {
    this.pizarra?.cancelar();
    this.pie=0;this.amagoHasta=0;
    sembrar();
    this.marcador = [0, 0]; this.reloj = 0;this.segundaParte=false;
    this.posesionSegundos=[0,0];this.mando.presion=this.segundo.presion=false;
    this.mando.proteger=this.segundo.proteger=false;
    this.remontadaUsada=false; this.remontadaHasta=0;
    this.pared = null;
    this.t = 0; this.tGol = -Infinity; this.equipoGol = null;
    this.balon.ultimo = null; this.balon3d.quaternion.identity();
    this.activo = this.equipos[this.usuario][this.fijo || this.titular] || this.equipos[this.usuario][6];
    this.mando.dir.set(0,0,0);
    this.segundo.dir.set(0,0,0);
    this.segundo.sprint=this.segundo.tiroMantiene=false;
    this.control2.usuario=1-this.usuario;
    this.activo2=this.equipos[this.control2.usuario][6];
    this.marca2.visible=false;
    this.mando.pase = this.mando.cambiar = this.mando.tiroMantiene = this.mando.tiroSuelta = this.mando.sprint = false;
    this.limpiarPulsos();
    for(const j of this.todos){
      j.energia=1; j.amarillas=j.faltas=0; j.expulsado=false; j.zancada=0;
      j.cuerpo.raiz.visible=true;
      j.zancada=j.cuerpo.fase=(j.equipo*7+j.i*3+1)*2.39996;
      j.cuerpo.rumboPrevio=undefined;j.cuerpo.velPrevia=undefined;
      j.cuerpo.balance=j.cuerpo.empuje=0;
      j.cuerpo.reloj=0;
    }
    this.saqueInicial(0);
  }

  saqueInicial(equipo) {
    this.pizarra?.cancelar();
    const { largo: L, ancho: W } = this.campo;
    for (const j of this.todos) {
      const f = this.puesto(j);
      if (this.campo===CANCHA11) {
        // Los extremos pueden abrirse hasta la mitad. El punta queda un
        // paso por fuera del círculo, incluso si no es quien saca.
        const z=(f.z-.5)*W*.79;
        const retirada=Math.sqrt(Math.max(0,(this.campo.circulo+1.1)**2-z*z));
        const x=Math.min(-retirada, -L/2 + f.x*L*.73);
        j.p.set(j.ataca*x,0,z);
      } else j.p.set(j.ataca * (-L / 2 + f.x * L * 0.55), 0, (f.z - 0.5) * W * 0.75);
      if (j.ataca * j.p.x > -1.5) j.p.x = -j.ataca * 1.5;
      j.quiere.set(0,0,0); j.mira=null; j.sprint=false;
      j.plan=null; j.falla=0; j.esperaPase=0; j.conduce=0;
      j.piensa=aleatorio()*.15; j.yawPatada=0;
      j.v.set(0, 0, 0); j.accion = null; j.sostiene = false; j.enfriar = 0;
      j.yaw = j.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const once = this.equipos[equipo];
    const titular = once[equipo === this.usuario ? this.fijo || this.titular : 6];
    const sacador = titular && !titular.expulsado ? titular : once.find(j=>!j.arquero && !j.expulsado);
    sacador.p.set(-sacador.ataca * 0.45, 0, 0);
    const apoyo = once[4] !== sacador && !once[4].expulsado ? once[4] : once.find(j=>!j.arquero && !j.expulsado && j!==sacador);
    if (apoyo) apoyo.p.set(-apoyo.ataca * 1.2, 0, 3.5);
    this.reanudar('inicio', equipo, 0, 0, sacador);
    this.ev.emitir('inicio', { equipo, trasGol: this.reloj>0 });
  }

  reanudar(tipo, equipo, x, z, sacador = null) {
    this.remateArea=null;
    this.pizarra?.cancelar();
    this.festejo = null;
    this.pared = null;
    const b = this.balon;
    b.colocar(x, z); b.quieto = true; b.dueno = null;
    for (const j of this.todos) j.sostiene = false;
    if (!sacador) {
      const lista = this.equipos[equipo].filter((j) => !j.expulsado && (tipo === 'meta' ? j.arquero : !j.arquero));
      sacador = lista.reduce((m, j) => (j.distA(x, z) < m.distA(x, z) ? j : m));
    }
    this.carga = null;
    this.paseEnCola = this.destinoEnCola = null;
    this.primerToque = null;
    this.cambioManualHasta = 0;
    this.recepcionHasta = 0;
    this.caidaPase = null;
    this.adelantado = this.exento = this.paseEspecial = null;
    Object.assign(this.control2,{paseEnCola:null,primerToque:null,paseEspecial:null,carga:null,cambioManualHasta:0});
    for (const j of this.todos) {
      j.tiroVisto = false; j.fintaHasta = j.otraFinta = 0;
      j.protegiendo = false;
      j.recibio = j.perdio = -Infinity;
      j.saltoGol = 0; j.metaGol = null;
      j.accion = null; j.enfriar = j.esperaPase = 0;
    }
    this.saqueCentro = tipo==='inicio' && (this.campo===CANCHA11 || this.dosTiempos) ? sacador : null;
    this.reanuda = { tipo, equipo, x, z, t: 0, sacador };
    this.estado = 'reanudar';
    this.receptor = null;
    if (this.fijo) this.activo = this.equipos[this.usuario][this.fijo];
    else if (equipo === this.usuario) this.activo = sacador;
    if (this.dosLocal && equipo === this.control2.usuario) this.activo2=sacador;
    if (tipo==='penal') this.colocarPenal();
    if (['banda','corner','meta'].includes(tipo)) this.ev.emitir('salida', { tipo, equipo });
  }

  // ------------------------------------------------------------ paso principal
  limpiarPulsos() {
    const m=this.mando;
    m.pase=m.tiroSuelta=m.cambiar=m.filtrado=m.centro=m.finta=false;
    m.apunte=m.destinatario=null;
    const m2=this.segundo;
    m2.pase=m2.tiroSuelta=m2.cambiar=m2.filtrado=m2.centro=m2.finta=false;
  }
  actualizarRemontada() {
    // Solo cuenta el tiempo con el balón en juego. Una igualada termina la carta.
    if (this.marcador[this.usuario]>=this.marcador[1-this.usuario]) {
      this.remontadaHasta=0;
      return;
    }
    if (this.carta==='sin' || this.remontadaUsada || this.dosLocal || this.autopiloto || this.minuto<75 || this.reloj>=this.duracion) return;
    this.remontadaUsada=true;
    this.remontadaHasta=Math.min(this.duracion,this.reloj+8);
    this.ev.emitir('remontada',{equipo:this.usuario,segundos:this.remontadaRestante,bono:BONO_REMONTADA});
  }
  paso(dt,segundos=dt) {
    if (this.estado==='final') { this.limpiarPulsos(); return; }
    this.t += dt;
    const b = this.balon;
    if (this.saqueCentro && this.estado==='juego' && b.dueno!==this.saqueCentro) this.saqueCentro=null;
    if (this.estado === 'juego' && !this.saqueCentro) {
      const antes=this.minuto;
      const limite=this.dosTiempos&&!this.segundaParte&&this.reloj<this.duracion/2?this.duracion/2:this.duracion;
      const inicio=this.reloj;
      this.reloj = inicio+segundos>=limite-1e-8?limite:inicio+segundos;
      if(b.dueno)this.posesionSegundos[b.dueno.equipo]+=this.reloj-inicio;
      this.actualizarRemontada();
      if(antes<80 && this.minuto>=80)this.ev.emitir('minuto',{marcador:[...this.marcador]});
      if (this.reloj >= this.duracion) { this.estado = 'final'; this.carga=this.carga2=null; this.limpiarPulsos(); this.ev.emitir('final', { marcador: [...this.marcador] }); return; }
    }
    if (this.estado === 'gol' && this.t - this.tGol > 3.4) this.saqueInicial(1 - this.equipoGol);
    if (this.estado === 'gol' && this.festejo) {
      this.celebrarGol(dt);
      this.limpiarPulsos();
      return;
    }
    if (this.estado === 'reanudar' && this.reanuda.tipo==='penal') {
      this.pasoPenal(dt);
      this.limpiarPulsos();
      return;
    }
    if (this.estado === 'reanudar') this.pasoReanudar(dt);
    this.pizarra?.paso(dt);

    // Al habilitar los controles el sacador puede apuntar o cargar el tiro.
    // Los otros 21 esperan hasta que el balón se pone en movimiento.
    if (this.saqueCentro) {
      if (this.estado==='reanudar') { this.limpiarPulsos(); return; }
      const s=this.saqueCentro;
      if (this.manejado(s)) this.controlUsuario(dt,s.equipo===this.usuario ? this : this.control2);
      else {
        if ((s.piensa-=dt)<=0) { this.decidir(s); s.piensa=.16; }
        this.seguirPlan(s,dt);
      }
      this.mover(s,dt);
      this.acciones(s,dt);
      this.conducir();
      for (const choque of b.paso(dt)) this.ev.emitir(choque,{});
      if (b.dueno!==s || b.p.x*b.p.x+b.p.z*b.p.z>.03*.03) this.saqueCentro=null;
      this.limpiarPulsos();
      return;
    }

    const pared = this.pared;
    if (pared && (this.t >= pared.hasta || this.estado !== 'juego' ||
        (b.dueno ? b.dueno !== pared.apoyo : b.ultimo !== pared.corredor) ||
        pared.corredor.expulsado || pared.apoyo.expulsado)) this.pared = null;

    for (const j of this.todos) {
      if(j.expulsado) continue;
      j.enfriar = Math.max(0, j.enfriar - dt);
      j.piensa -= dt;
      if (j.piensa <= 0) { j.piensa = 0.14 + aleatorio() * 0.06; this.decidir(j); }
      this.seguirPlan(j, dt);
    }
    this.controlUsuario(dt);
    if(this.dosLocal)this.controlUsuario(dt,this.control2);
    for (const j of this.todos) if(!j.expulsado) this.mover(j, dt);
    this.separar();
    for (const j of this.todos) if(!j.expulsado) this.acciones(j, dt);

    this.conducir();
    for (const choque of b.paso(dt)) this.ev.emitir(choque, {});
    if (this.estado === 'juego' || this.estado === 'reanudar') this.posesion();
    if (this.estado === 'juego') this.reglas();
    this.cambioAutomatico();
    if(this.dosLocal)this.cambioAutomatico(this.control2);
    this.limpiarPulsos();
  }

  colocarPenal() {
    const { largo: L } = this.campo;
    const r=this.reanuda;
    // En Leyenda cobra el futbolista elegido aunque la falta sea a otro.
    if (this.fijo && r.equipo===this.usuario && !this.activo.expulsado && !this.activo.arquero)
      r.sacador=this.activo;
    const s=r.sacador, lado=s.ataca;
    for (const j of this.todos) {
      if (j.expulsado) continue;
      j.quiere.set(0,0,0); j.v.set(0,0,0);
      j.plan=null; j.piensa=0; j.sprint=false; j.falla=0;
      j.conduce=0; j.mira=this.balon.p;
      if (j===s) j.p.set(r.x-lado*.4,0,0);
      else if (j.arquero) j.p.set(j.equipo===r.equipo ? -lado*(L/2-2) : lado*L/2,0,0);
      else if (this.campo===CANCHA11) {
        const ataca=j.equipo===r.equipo;
        // Dos centrales guardan el medio y un delantero espera la contra.
        if (ataca && j.i<=2) j.p.set(-lado*(3+j.i*2),0,j.i===1?-11:10);
        else if (!ataca && j.i===6) j.p.set(lado*2.5,0,-2.5);
        else {
          // Escalonar la disputa del rebote por fuera del área y de la medialuna.
          const k=ataca ? j.i-3 : j.i-(j.i>6 ? 2 : 1);
          const z=(k-(ataca?3.5:4))*4.6;
          const arco=Math.sqrt(Math.max(0,this.campo.circulo**2-z*z));
          const borde=Math.max(arco,this.campo.area.largo-this.campo.penal);
          const margen=(ataca?2.3:.75)+(k*5%7)*.27;
          j.p.set(r.x-lado*(borde+margen),0,z);
        }
      } else {
        const ataca=j.equipo===r.equipo;
        j.p.set(r.x-lado*(ataca?7:5.5),0,(j.i-this.equipos[0].length/2)*3.2+(ataca ? .8 : -.8));
      }
      j.yaw=Math.atan2(r.x-j.p.x,-j.p.z);
    }
    this.ev.emitir('penal',{equipo:r.equipo});
  }

  pasoPenal(dt) {
    const r=this.reanuda, s=r.sacador, b=this.balon;
    const ctl=r.equipo===this.usuario?this:this.control2;
    r.t+=dt;
    if (!s.accion) {
      if (this.manejado(s)) {
        const m=ctl.mando;
        if (m.tiroMantiene) ctl.carga=Math.min(1,(ctl.carga??0)+dt/this.tiempoCarga);
        if (!m.tiroSuelta) return;
        this.tirar(s,m.lateral??lim(m.dir.z*1.2,-1,1),ctl.carga??0);
      } else {
        if (r.t<1.4) return;
        this.tirar(s,(aleatorio()<.5?-1:1)*azar(.62,.94),azar(.52,.79));
      }
      ctl.carga=null;
    }
    // El resto espera hasta el contacto del pie. El remate, el arquero,
    // los postes y los rebotes usan la física normal desde ese instante.
    if (s.accion.t+dt>=s.accion.contacto) {
      b.quieto=false;
      this.estado='juego';
    }
    this.acciones(s,dt);
  }

  pasoReanudar(dt) {
    const r = this.reanuda, s = r.sacador, b = this.balon;
    r.t += dt;
    // Espacio durante la colocación no se pierde antes del primer paso jugable.
    const ctl=r.equipo===this.usuario?this:this.dosLocal?this.control2:null;
    if (!this.autopiloto && ctl && (!ctl.fijo || s===ctl.activo || s.arquero) &&
        (ctl.mando.pase || ctl.mando.centro || ctl.mando.filtrado)) {
      ctl.paseEnCola = (ctl.mando.apunte||ctl.mando.dir).clone();
      ctl.destinoEnCola=ctl.mando.destinatario;
      ctl.paseEspecial = ctl.mando.centro ? 'centro' : ctl.mando.filtrado ? 'filtrado' : null;
    }
    // El sacador se para detrás del balón mirando al arco rival
    const tx = r.x - s.ataca * 0.4, tz = r.z;
    const llego = s.distA(tx, tz) < 0.35;
    if (r.t > (r.tipo === 'inicio' ? 1.2 : 4) || (llego && r.t > 0.9)) {
      s.p.set(tx, 0, tz); s.v.set(0, 0, 0);
      s.yaw = s.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
      b.quieto = false;
      if (r.tipo === 'meta' && s.arquero) { b.dueno = s; s.sostiene = true; s.conduce = 0; }
      else { b.dueno = s; s.conduce = 0; }
      b.ultimo = s;
      this.exento = ['meta','banda','corner'].includes(r.tipo) ? s : null;
      s.esperaPase = this.manejado(s) || s.arquero ? 0 : 0.45;
      this.estado = 'juego';
    }
  }

  // ------------------------------------------------------------ IA
  decidir(j) {
    const b = this.balon;
    if (this.manejado(j) && this.estado !== 'reanudar') return;
    j.sprint = false; j.mira = b.p;

    if (this.estado === 'gol' || this.estado === 'final') { j.plan = { tipo: 'quieto' }; return; }
    if (this.estado === 'juego' && b.dueno === j) { this.decidirConBalon(j); return; }
    if (j.arquero && !(this.estado === 'reanudar' && this.reanuda.sacador === j)) { j.plan = { tipo: 'arquero' }; return; }
    if (this.estado === 'reanudar') {
      const r = this.reanuda;
      j.plan = j === r.sacador ? { tipo: 'ir', x: r.x - j.ataca * 0.4, z: r.z, rapido: true } : { tipo: 'formacion' };
      return;
    }
    if (b.dueno === j) { this.decidirConBalon(j); return; }

    const mio = b.dueno ? b.dueno.equipo === j.equipo : false;
    if (this.receptor === j && !b.dueno) { j.plan = { tipo: 'balon' }; j.sprint = true; return; }
    if (mio) { j.plan = this.buscarApoyo(j); return; }

    // Un presionante y hasta dos coberturas. Basta contar compañeros más cercanos.
    const dx=j.p.x-b.p.x, dz=j.p.z-b.p.z, d2=dx*dx+dz*dz;
    let rango=0;
    for (const o of this.equipos[j.equipo]) {
      if (o===j || o.arquero || o.expulsado) continue;
      const x=o.p.x-b.p.x,z=o.p.z-b.p.z, otra=x*x+z*z;
      if (otra<d2 || (otra===d2 && o.i<j.i)) rango++;
      if (rango>=3) break;
    }
    if (rango === 0) {
      j.plan = { tipo: 'balon' };
      j.sprint = j.energia>.16 && j.distA(b.p.x, b.p.z) > (j.equipo===this.usuario ? 3-this.mentalidad : 3);
      const d = j.distA(b.p.x, b.p.z);
      if (b.dueno && !b.dueno.sostiene && d < 1.4 && j.enfriar <= 0 && !j.amarillas) {
        // Llegar de frente o de costado. Si el rival cubre el balón, presionar de pie.
        const rival=b.dueno, f=rival.adelante;
        const frente=(j.p.x-rival.p.x)*f.x+(j.p.z-rival.p.z)*f.z;
        const riesgo=this.duracion>=1200 ? .05 : .13;
        if (frente>=-.08 && aleatorio()<riesgo) this.barrer(j);
      }
    } else if (rango<=2 && b.dueno) {
      j.plan = this.cerrarPase(j,rango) || {tipo:rango===1?'cubrir':'formacion'};
    } else if (rango===1) {
      j.plan = {tipo:'cubrir'};
    } else j.plan = { tipo: 'formacion' };
  }

  // Se evalúa al decidir (cada 0,14 a 0,20 s), no en cada paso de física.
  // Priorizar una línea de pase limpia y separación tanto del marcador como del
  // compañero más próximo. Penalizar cambiar de carril por diferencias mínimas.
  buscarApoyo(j) {
    const { largo: L, ancho: W } = this.campo;
    const b=this.balon.p, base=this.posicion(j,true), a=j.ataca;
    const limite=this.reglasPro ? this.lineaDefensiva(j.equipo)-.8 : L/2-1;
    if(this.campo===CANCHA11 && j.rol==='DEL') {
      // Los extremos mantienen amplitud al salir. Al acercarse al área,
      // el del lado opuesto ataca el segundo palo y el otro ofrece apoyo.
      const entrada=lim((a*b.x-5)/25,0,1);
      const cierre=base.z*b.z<0 ? .60 : .36;
      base.z*=1-entrada*cierre;
    }
    // El mediocentro situado justo detrás ofrece una descarga corta y lateral.
    // Así el conductor puede girar sin que su compañero le cierre el camino.
    const f=this.puesto(j), retraso=(b.x-j.p.x)*a;
    if (f.x<.5 && Math.abs(f.z-.5)<.1 && retraso>0 && retraso<8 &&
        Math.abs(j.p.z-b.z)<5.5 && (base.x-b.x)*a>-2) {
      base.x=b.x-5*a;
      base.z=lim(b.z+(j.p.z>=b.z?4:-4),-W/2+2,W/2-2);
    }
    const apertura = this.campo === CANCHA11 ? 1.35 : 1;
    let mejor=-Infinity, indice=0;
    for (let i=0;i<APOYOS.length;i++) {
      const [ax,az]=APOYOS[i];
      const x=a*Math.min(limite,a*base.x+ax*apertura), z=base.z+az*apertura;
      if (Math.abs(z)>W/2-1.2 || Math.abs(x)>L/2-1) continue;
      const dx=x-b.x, dz=z-b.z, d2=dx*dx+dz*dz;
      let libre=25, espacio=25, paso=6.25;
      for (const o of this.todos) {
        if (o===j || o.expulsado) continue;
        const ox=o.p.x-x, oz=o.p.z-z, dist=ox*ox+oz*oz;
        if (o.equipo===j.equipo) { espacio=Math.min(espacio,dist); continue; }
        libre=Math.min(libre,dist);
        const u=-(ox*dx+oz*dz)/(d2||1);
        if (u>0 && u<.93) {
          const cx=ox+dx*u, cz=oz+dz*u;
          paso=Math.min(paso,cx*cx+cz*cz);
        }
      }
      // Si ya se ofrece a un lado del balón, evitar cruzar la conducción.
      const cruza=(j.p.z-b.z)*dz<0 && Math.abs(j.p.x-b.x)<7;
      const valor=.09*libre+.065*espacio+.48*paso-.075*(ax*ax+az*az)
        -(d2<18?2:0)-(cruza?1.25:0)+(j.plan?.carril===i ? .55 : 0);
      if (valor>mejor) { mejor=valor; indice=i; }
    }
    return {tipo:'apoyo',carril:indice,x:a*Math.min(limite,a*base.x+APOYOS[indice][0]*apertura),z:base.z+APOYOS[indice][1]*apertura};
  }

  cerrarPase(j,rango) {
    const b=this.balon, a=j.ataca, local=this.posicion(j,false);
    const alcance = this.campo === CANCHA11 ? 1.3 : 1;
    const linea=this.reglasPro && b.dueno!==this.exento ? this.lineaDefensiva(1-j.equipo)+.1 : Infinity;
    let mejor=-Infinity, marca=null, x=0,z=0;
    for (const rival of this.equipos[1-j.equipo]) {
      if (rival===b.dueno || rival.expulsado || rival.arquero || rival.p.x*rival.ataca>linea) continue;
      const dx=rival.p.x-b.p.x, dz=rival.p.z-b.p.z, d2=dx*dx+dz*dz;
      if (d2<12 || d2>27*27*alcance*alcance || a*dx>4) continue;
      // Cortar el segmento en su punto más accesible, evitando perseguir
      // al pasador o abandonar el sector por una opción alejada.
      const u=lim(((j.p.x-b.p.x)*dx+(j.p.z-b.p.z)*dz)/d2,.38,.78);
      const tx=b.p.x+dx*u, tz=b.p.z+dz*u;
      const coste=j.distA(tx,tz), desvio=Math.hypot(tx-local.x,tz-local.z);
      if (coste>(rango===1?9:6)*alcance || desvio>(rango===1?16:9)*alcance) continue;
      let cubierto=false;
      for (const o of this.equipos[j.equipo]) {
        if (o===j || o.expulsado || o.arquero) continue;
        if ((o.plan?.marca===rival && !this.manejado(o)) || o.distA(tx,tz)<1.65) { cubierto=true;break; }
      }
      if (cubierto) continue;
      const valor=-.35*a*dx-.12*Math.abs(rival.p.z)-.72*coste-.16*desvio+(j.plan?.marca===rival?1.1:0);
      if (valor>mejor) { mejor=valor;marca=rival;x=tx;z=tz; }
    }
    return marca ? {tipo:'corte',marca,x,z} : null;
  }

  decidirConBalon(j) {
    const { largo: L } = this.campo;
    const b = this.balon;
    if (j.sostiene) {
      if (j.conduce > 1.3 && !j.accion) this.saqueArquero(j);
      j.plan = { tipo: 'quieto' };
      return;
    }
    if (j.esperaPase > 0) { j.plan = { tipo: 'quieto' }; return; }
    const gx = j.ataca * L / 2;
    const dArco = j.distA(gx, 0);
    const presion = this.rivalMasCerca(j);
    const arquero = this.equipos[1-j.equipo][0];
    // En partidos largos, buscar el pase extra antes de tirar desde lejos o en ángulo cerrado.
    const paciente=this.duracion>=1200;
    const rango=paciente ? 19 : this.campo===CANCHA11 ? 23 : 22;
    const ancho=paciente ? 10 : this.campo===CANCHA11 ? 16 : 14;
    const ventana = this.campo!==CANCHA11 || (Math.abs(j.p.z)<Math.max(4,Math.abs(gx-j.p.x)*1.1) &&
      (dArco<18 || presion.d<3.5));
    if (ventana && dArco < rango && Math.abs(j.p.z) < ancho && aleatorio() < (paciente && dArco>11 ? .26 : .55)) {
      // Ataca el palo largo si el portero está claramente desplazado.
      const lado=Math.abs(arquero.p.z)>.65 ? -Math.sign(arquero.p.z)*azar(.47,.82) : azar(-.85,.85);
      this.tirar(j, lado, azar(.45, dArco<11?.66:.85));
    } else if (this.campo===CANCHA11 && !j.arquero) {
      this.atacarOnce(j,gx,dArco,presion);
    } else if (paciente ? (presion.d<1.9 && j.conduce>.4 && aleatorio()<.5) || j.conduce>4.2
                         : (presion.d < 2.6 && aleatorio() < 0.6) || j.conduce > azar(2.2, 4.5)) {
      const m = this.mejorCompanero(j, null);
      if (m) this.pasar(j, m); else j.plan = { tipo: 'conducir' };
    } else j.plan = { tipo: 'conducir' };
  }

  // Elegir el carril al tomar la decisión, no en cada paso de física.
  atacarOnce(j,gx,dArco,presion) {
    if (j.accion) return;
    const frenteX=(gx-j.p.x)/(dArco||1), frenteZ=-j.p.z/(dArco||1);
    let mejor=-Infinity, x=0, z=0, espacio=0;
    for(const [cos,sin] of SALIDAS) {
      const dx=frenteX*cos-frenteZ*sin, dz=frenteZ*cos+frenteX*sin;
      if (dx*j.ataca<-.12 || Math.abs(j.p.z+dz*5)>this.campo.ancho/2-1) continue;
      let libre=16;
      for(const o of this.equipos[1-j.equipo]) {
        if(o.expulsado) continue;
        const rx=o.p.x-j.p.x+.23*o.v.x, rz=o.p.z-j.p.z+.23*o.v.z;
        const t=rx*dx+rz*dz;
        if(t<0 || t>10) continue;
        const ox=rx-dx*Math.min(t,6), oz=rz-dz*Math.min(t,6);
        libre=Math.min(libre,ox*ox+oz*oz);
      }
      const valor=cos*4+Math.sqrt(libre)+.45*(dx*j.v.x+dz*j.v.z)/JUGADOR.sprint;
      if(valor>mejor) {mejor=valor;x=dx;z=dz;espacio=libre}
    }
    // Si el marcador ya quedó atrás, seguir la carrera. Al cerrarse el
    // carril, descargar antes de que el defensor pueda alcanzar el balón.
    const paciente=this.duracion>=1200;
    const bloqueado=(espacio<4 && presion.d<4.5) || (paciente && presion.d<2);
    if (bloqueado || (j.conduce>2 && espacio<9)) {
      const m=this.mejorCompanero(j,null);
      if(m && (bloqueado || (m.p.x-j.p.x)*j.ataca>5)) {this.pasar(j,m);return}
    }
    j.sprint=espacio>3 && presion.d>(paciente?5:2) && j.energia>.32;
    j.plan={tipo:'ir',x:j.p.x+x*5,z:j.p.z+z*5};
  }

  seguirPlan(j, dt) {
    const { largo: L } = this.campo;
    if (this.manejado(j) && this.estado !== 'reanudar') return;
    if(this.pizarra?.mover(j))return;
    const b = this.balon, plan = j.plan || { tipo: 'quieto' };
    const vel = j.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    let tx = j.p.x, tz = j.p.z, rapidez = vel;
    if (j.esperaPase > 0) {
      j.esperaPase -= dt;
      if (j.esperaPase <= 0 && b.dueno === j) { const m = this.mejorCompanero(j, null); if (m) this.pasar(j, m); }
    }
    if (b.dueno === j) j.conduce += dt;

    // Al tocar en carrera, seguir por el carril libre para ofrecer la devolución.
    // Con el delantero seleccionado manualmente tiene prioridad la palanca.
    if (this.pared?.corredor === j) {
      const limite = this.reglasPro ? this.lineaDefensiva(j.equipo)-.85 : L/2-1;
      tx = j.ataca * Math.min(this.pared.avance,limite);
      tz = this.pared.z;
      j.sprint = true;
      rapidez = JUGADOR.sprint;
    } else switch (plan.tipo) {
      case 'quieto': rapidez = 0; break;
      case 'ir': tx = plan.x; tz = plan.z; break;
      case 'apoyo': {
        const limite=this.reglasPro ? this.lineaDefensiva(j.equipo)-.8 : L/2-1;
        tx=j.ataca*Math.min(limite,plan.x*j.ataca);
        tz=plan.z; rapidez=vel*.8; break;
      }
      case 'corte': tx=plan.x; tz=plan.z; rapidez=vel*.89; break;
      case 'balon': {
        const adel = Math.min(0.6, j.distA(b.p.x, b.p.z) / 12);
        tx = b.p.x + b.v.x * adel; tz = b.p.z + b.v.z * adel;
        break;
      }
      case 'cubrir': {
        const ox = -j.ataca * L / 2;
        const dx = ox - b.p.x, dz = -b.p.z, d = Math.hypot(dx, dz) || 1;
        tx = b.p.x + (dx / d) * 6; tz = b.p.z + (dz / d) * 6;
        rapidez = vel * 0.85; break;
      }
      case 'conducir': {
        const gx = j.ataca * L / 2;
        let dx = gx - j.p.x, dz = (j.p.z * 0.4) - j.p.z;
        const r = this.rivalMasCerca(j);
        if (r.d < 4.5) { dx += (j.p.x - r.j.p.x) * 0.9; dz += (j.p.z - r.j.p.z) * 1.6; }
        const d = Math.hypot(dx, dz) || 1;
        tx = j.p.x + (dx / d) * 5; tz = j.p.z + (dz / d) * 5;
        // En campo abierto acelera hasta encontrar oposición y guarda
        // energía para el remate. Reduce el paso al encarar al defensor.
        j.sprint = this.campo===CANCHA11 && r.d>5 && j.energia>.32 && !j.accion;
        rapidez = j.sprint ? JUGADOR.sprint*.92 : JUGADOR.velocidad*.82;
        if(this.duracion>=1200 && r.d<4.5 && d>16){
          // En un duelo, cubrir al conducir y orientar el primer toque hacia el espacio libre.
          const lado=(dx*(r.j.p.z-j.p.z)-dz*(r.j.p.x-j.p.x))>0?-1:1;
          const sesgo=lado*(4.5-r.d)/4.5;
          tx-=sesgo*dz*5/d;tz+=sesgo*dx*5/d;
          rapidez*=.82;
        }
        break;
      }
      case 'arquero': this.planArquero(j); return;
      default: { const p = this.posicion(j, plan.apoyo); tx = p.x; tz = p.z; rapidez = vel * 0.8; }
    }
    const dx = tx - j.p.x, dz = tz - j.p.z, d = Math.hypot(dx, dz);
    const frena = Math.min(1, d / 1.5);
    if (d < 0.25 || rapidez === 0) j.quiere.set(0, 0, 0);
    else j.quiere.set((dx / d) * rapidez * frena, 0, (dz / d) * rapidez * frena);
  }

  puesto(j) {
    if (this.equipos[0].length===11)
      return FORMACIONES[j.equipo===this.usuario?this.formacion:'442'][j.i];
    return (j.equipo===this.usuario && FORMACIONES[this.formacion]?.[j.i]) || FORMACION[j.i];
  }

  posicion(j, apoyo) {
    const { largo: L, ancho: W } = this.campo;
    const b = this.balon, f = this.puesto(j), a = j.ataca;
    const tiene = b.ultimo ? b.ultimo.equipo === j.equipo : false;
    // El bloque acompaña la jugada para que los delanteros lleguen al área grande.
    const bloque = this.campo === CANCHA11
      ? lim(b.p.x * .55 + a * (tiene ? 11 : -5), -29, 29)
      : lim(b.p.x * .5 + a * (tiene ? 7 : -3), -16, 16);
    let x = a * (-L / 2 + f.x * L) + bloque;
    let z = (f.z - 0.5) * W * 0.8 + b.p.z * 0.25;
    if (apoyo) x += a * 2;
    if (!j.arquero && this.estado==='juego') {
      if (j.equipo===this.usuario) x+=a*this.mentalidad*(apoyo?4:3.2);
      // El atacante ajusta su carrera a la línea del penúltimo rival.
      if (this.reglasPro && apoyo) x=a*Math.min(a*x, this.lineaDefensiva(j.equipo)-.65);
    }
    if (this.estado === 'reanudar' && j.equipo !== this.reanuda.equipo) {
      const r = this.reanuda, dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
      const distancia = r.tipo === 'banda' && this.campo === CANCHA11 ? 2 : this.campo.circulo;
      if (d < distancia) {
        x = r.x + (d ? dx/d : -a) * distancia;
        z = r.z + (d ? dz/d : 0) * distancia;
      }
    }
    return { x: lim(x, -L / 2 + 1, L / 2 - 1), z: lim(z, -W / 2 + 1.2, W / 2 - 1.2) };
  }

  planArquero(j) {
    const { largo: L, arco: ARCO } = this.campo;
    const b = this.balon, a = j.ataca, lx = -a * L / 2;
    if (j.accion) return;
    j.sprint=false;
    if (j.sostiene) { j.quiere.set(0, 0, 0); return; }
    const dBalon = Math.hypot(b.p.x - lx, b.p.z);
    // Sale a buscar un balón suelto cerca de su arco
    const libre = !b.dueno || b.dueno.equipo !== j.equipo;
    if (libre && dBalon < this.campo.penal && b.p.y < 1 && b.v.length() < 9 && this.masCercano(j.equipo) === j) {
      j.sprint=true;
      const dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
      j.quiere.set((dx / d) * JUGADOR.sprint, 0, (dz / d) * JUGADOR.sprint);
      return;
    }
    // Se para en la línea entre el balón y el centro del arco
    const dx = b.p.x - lx, dz = b.p.z, d = Math.hypot(dx, dz) || 1;
    const sale = 1 + Math.min(this.campo === CANCHA11 ? 4.5 : 3.5, dBalon / 9);
    const tx = lx + (dx / d) * sale, tz = lim((dz / d) * sale, -ARCO.ancho / 2 + 0.4, ARCO.ancho / 2 - 0.4);
    const mx = tx - j.p.x, mz = tz - j.p.z, md = Math.hypot(mx, mz);
    const rap = Math.min(JUGADOR.velocidad, md * 4);
    j.quiere.set(md > 0.05 ? (mx / md) * rap : 0, 0, md > 0.05 ? (mz / md) * rap : 0);
    j.mira = b.p;
    this.vigilarTiro(j);
  }

  // Si viene un tiro, decide si se estira y si va a llegar.
  vigilarTiro(j) {
    const { arco: ARCO } = this.campo;
    const b = this.balon, a = j.ataca;
    if (b.quieto || b.dueno || j.accion || j.falla > this.t || j.tiroVisto) return;
    if (b.v.x * -a < 6) return;                                  // no viene hacia su arco
    const t = (j.p.x - b.p.x) / b.v.x;
    // Una lectura por remate. El vuelo de una estirada dura 0,55 s.
    if (t <= 0 || t > 0.5) return;
    // Anticipa la deriva lateral del remate y una posible caída por gravedad.
    const deriva=b.viento + BALON.magnus*(b.w.x*b.v.y-b.w.y*b.v.x);
    const z = b.p.z + b.v.z * t + .5*deriva*t*t;
    const y = Math.max(R, b.p.y + b.v.y * t - 0.5 * G * t * t);
    if (Math.abs(z) > ARCO.ancho / 2 + 0.8 || y > ARCO.alto + 0.5) return;
    j.tiroVisto = true;
    const dz = z - j.p.z;
    const rapidez = b.v.length();
    const margen = Math.max(0,t-.085);
    const alcance = 1.55 + margen*5.3;
    // Un remate lejano concede más tiempo para ajustar las manos que un tiro a quemarropa.
    const lectura = margen * .65;
    const ataja = Math.abs(dz)<alcance && aleatorio() < lim(1.03 + lectura - (rapidez - 12) * .025 - Math.abs(dz) * .09, .18, .985);
    if (Math.abs(dz) < 0.75 && y < 1.9) {
      if (!ataja) j.falla = this.t + 0.8;                      // se le escapa entre las manos
      return;
    }
    const vz = lim(dz / Math.max(margen, 0.28), -7.5, 7.5) * (ataja ? 1 : 0.62);
    j.accion = { tipo: 'estirada', t: 0, lado: Math.sign(dz) * a, vz, ataja, resuelto: false };
    j.v.set(0, 0, 0);
  }

  saqueArquero(j, dir = null, destino = null) {
    const elegido=destino && !destino.expulsado && !destino.arquero &&
      this.equipos[j.equipo].includes(destino) && j.distA(destino.p.x,destino.p.z)<=(this.campo===CANCHA11?52:45);
    const m = (elegido&&destino) || (dir && dir.lengthSq() > .01 && this.mejorCompanero(j, dir, true))
      || this.mejorCompanero(j, null, true)
      || this.equipos[j.equipo].filter(o => !o.arquero && !o.expulsado).reduce((a,c) =>
        a.distA(j.p.x,j.p.z) < c.distA(j.p.x,j.p.z) ? a : c);
    const b = this.balon;
    b.dueno = null; j.sostiene = false;
    const dx = m.p.x - b.p.x, dz = m.p.z - b.p.z, d = Math.hypot(dx, dz) || 1;
    const larga = d > 20;
    const ang = larga ? 0.62 : 0.18;
    const factor = this.campo===CANCHA11 ? 1.06 + Math.max(0,d-20)*.005 : 1.06;
    const v0 = larga ? Math.sqrt((G * d) / Math.sin(2 * ang)) * factor : 11;
    b.v.set((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    b.ultimo = j; j.enfriar = 0.6;
    this.equipos[1-j.equipo][0].tiroVisto = false;
    this.evaluarLinea(j,m);
    this.asignarReceptor(m);
    this.ev.emitir('pase', { de: j, a: m });
  }

  // ------------------------------------------------------------ control del usuario
  // La izquierda anatómica corresponde al eje X positivo del modelo.
  elegirPie(signo){
    this.pie=this.pie===signo?0:Math.sign(signo);
    const j=this.activo,b=this.balon;
    if(this.pie && j && !b.dueno && j.distA(b.p.x,b.p.z)<4.5 && b.ultimo?.equipo===j.equipo){
      this.amagoHasta=this.t+.32;
    }else this.amagoHasta=0;
  }

  pieDe(j){
    return j.accion?.pie ?? (this.pie && this.activo===j && this.manejado(j) ? this.pie : 0);
  }

  controlUsuario(dt, ctl=this) {
    const { largo: L, ancho: W } = this.campo;
    const j = ctl.activo, m = ctl.mando, b = this.balon;
    const especial = m.centro ? 'centro' : m.filtrado ? 'filtrado' : null;
    const darPase = !!(m.pase || especial);
    const orden = ctl.primerToque;
    if (orden && (this.autopiloto || this.estado !== 'juego' || orden.j !== j || orden.vence < this.t ||
        m.cambiar || darPase || m.finta || m.tiroSuelta || m.tiroMantiene || (orden.finta && m.proteger) ||
        (b.dueno ? b.dueno !== j : b.ultimo !== orden.ultimo))) ctl.primerToque = null;
    if (this.autopiloto) return;
    const portero = b.dueno;
    if (this.estado === 'juego' && portero?.sostiene && portero.equipo === ctl.usuario) {
      ctl.carga = null;
      if (j && this.manejado(j)) {
        j.sprint = m.sprint;
        j.quiere.copy(m.dir).multiplyScalar(m.sprint ? JUGADOR.sprint : JUGADOR.velocidad);
      }
      if (darPase) {
        ctl.paseEnCola=(m.apunte||m.dir).clone();
        ctl.destinoEnCola=m.destinatario;
      }
      if (ctl.paseEnCola && !portero.accion && portero.conduce > .14) {
        this.saqueArquero(portero, ctl.paseEnCola,ctl.destinoEnCola);
        ctl.paseEnCola = ctl.paseEspecial = ctl.destinoEnCola = null;
      }
      return;
    }
    if (!j || !this.manejado(j)) return;
    if (this.estado === 'gol' || this.estado === 'final') { j.quiere.set(0, 0, 0); return; }
    if (this.estado === 'reanudar') return;                        // el sacador va solo al balón

    // Cubrir obliga a pasos cortos. Una orden de golpeo o finta tiene prioridad.
    j.protegiendo = !!(m.proteger && b.dueno === j && !this.saqueCentro && !j.accion &&
      !darPase && !ctl.paseEnCola && !ctl.primerToque && !m.finta && !(j.fintaHasta > this.t) &&
      !m.tiroSuelta && !m.tiroMantiene);
    j.sprint = !j.protegiendo && m.sprint;
    const vel = j.protegiendo ? JUGADOR.velocidad * .42 : j.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    j.quiere.set(m.dir.x * vel, 0, m.dir.z * vel);
    j.mira = m.dir.lengthSq() < 0.01 ? b.p : null;
    // Presionar cierra el camino por delante del portador. La palanca y las
    // teclas de dirección siempre tienen prioridad sobre esta asistencia.
    if(m.presion&&m.dir.lengthSq()<.01&&!j.accion&&b.dueno&&b.dueno.equipo!==j.equipo&&!b.dueno.sostiene){
      const rival=b.dueno;
      const distancia=j.distA(b.p.x,b.p.z), ant=Math.min(.32,distancia*.045);
      const dx=b.p.x+rival.v.x*ant-j.p.x,dz=b.p.z+rival.v.z*ant-j.p.z;
      const norma=Math.hypot(dx,dz)||1;
      j.sprint=distancia>4.5&&j.energia>.16;
      const rapidez=Math.min(j.sprint?JUGADOR.sprint:JUGADOR.velocidad,distancia*4.4);
      j.quiere.set(dx*rapidez/norma,0,dz*rapidez/norma);j.mira=b.p;
    }
    // Con jugador fijo, el botón de pase pide la pelota a un compañero.
    if (ctl.fijo && darPase && b.dueno && b.dueno!==j && b.dueno.equipo===ctl.usuario &&
        !b.dueno.accion && j.distA(b.p.x,b.p.z)<34 && j.distA(b.p.x,b.p.z)>1.7) {
      this.pasar(b.dueno,j,especial);
      return;
    }
    // Se puede pedir una salida lateral al recibir. No gasta energía ni
    // arranca el gesto hasta ganar la posesión. Cubrir cancela la intención.
    const fintaPreparada = b.dueno === j && ctl.primerToque?.finta ? ctl.primerToque : null;
    if (fintaPreparada) ctl.primerToque = null;
    if ((m.finta || fintaPreparada) && b.dueno===j && !j.accion && this.t>=j.otraFinta && j.energia>=.12 && !darPase && !m.tiroSuelta) {
      const dir = fintaPreparada && m.dir.lengthSq()<.01 ? fintaPreparada.dir : m.dir;
      const f=j.adelante, lado=dir.x*f.z-dir.z*f.x;
      const signo=Math.abs(lado)>.16 ? Math.sign(lado) : -this.pieDe(j)||(j.p.z>0?1:-1)*j.ataca;
      j.pasoFinta={x:f.z*signo,z:-f.x*signo,frenteX:f.x,frenteZ:f.z,
        avance:Math.max(0,j.v.x*f.x+j.v.z*f.z)};
      j.fintaHasta=this.t+.34; j.otraFinta=this.t+.94;
      j.energia-=.12;
      this.ev.emitir('finta',{j});
    }
    if(j.fintaHasta>this.t && b.dueno===j && !j.accion && !darPase && !m.tiroSuelta) {
      // La dirección elige la salida. Durante el apoyo inicial no debe anular
      // el amague del lado contrario, incluso si la palanca está al tope.
      const f=j.pasoFinta, u=1-(j.fintaHasta-this.t)/.34;
      const libre=lim((u-.64)/.36,0,1);
      const empuje=u<.25 ? -2.3*Math.sin(4*Math.PI*u) : 6.8*Math.sin((u-.25)*Math.PI/.75);
      const avanza=f.avance*(1-.45*Math.sin(Math.PI*u));
      j.quiere.x=libre*j.quiere.x+(1-libre)*(f.frenteX*avanza+f.x*empuje);
      j.quiere.z=libre*j.quiere.z+(1-libre)*(f.frenteZ*avanza+f.z*empuje);
    }

    // Guardar una única pulsación mientras se acerca un balón disputable.
    // Sin control efectivo no hay patada, ni barrida si otro se adelanta.
    const finta = m.finta && !darPase && !m.tiroSuelta && !m.tiroMantiene && !m.proteger &&
      this.receptor===j && b.ultimo?.equipo===j.equipo;
    const puedeAnticipar = !b.dueno && !j.accion && j.enfriar <= 0 && !m.cambiar &&
      (darPase || m.tiroMantiene || m.tiroSuelta || finta) && this.balonAlAlcance(j);
    if (puedeAnticipar && (darPase || m.tiroSuelta || finta)) {
      ctl.primerToque = { j, ultimo: b.ultimo, desde: this.t, vence: this.t + VENTANA_PRIMER_TOQUE,
        dir: (finta ? m.dir : m.apunte||m.dir).clone(), lateral:m.lateral, destino:m.destinatario,
        tiro: !darPase && !finta, fuerza: ctl.carga ?? 0, especial, finta };
    }
    // En una finta anticipada el stick indica por dónde SALIR. Seguir el pase
    // hasta controlarlo evita que el receptor corra de costado y se lo pierda.
    // Sin esa orden, la dirección manual sigue teniendo prioridad.
    if (!b.dueno && j === this.receptor && this.t < this.recepcionHasta &&
        (m.dir.lengthSq() < .01 || ctl.primerToque?.finta)) {
      const adel = Math.min(.32, j.distA(b.p.x,b.p.z) / 15);
      // En el pase elevado espera la caída. Correr hacia la sombra del balón
      // lo hacía chocar de pecho antes de que estuviera a la altura del pie.
      const caida = this.caidaPase && this.t < this.caidaPase.hasta ? this.caidaPase : null;
      const dx = (caida ? caida.x : b.p.x + b.v.x * adel) - j.p.x;
      const dz = (caida ? caida.z : b.p.z + b.v.z * adel) - j.p.z;
      const factor = Math.min(5, vel / (Math.hypot(dx,dz) || 1));
      j.quiere.set(dx * factor, 0, dz * factor);
    }
    const recibido = b.dueno === j ? ctl.primerToque : null;
    if (recibido) ctl.primerToque = null;
    if (ctl.paseEnCola && b.dueno !== j) ctl.paseEnCola = ctl.paseEspecial = null;
    if (darPase || ctl.paseEnCola || (recibido && !recibido.tiro)) {
      const pedido = ctl.paseEnCola || recibido?.dir || m.apunte || m.dir;
      const destino = (ctl.paseEnCola && ctl.destinoEnCola) || recibido?.destino || m.destinatario;
      ctl.destinoEnCola=null;
      const tipo = (ctl.paseEnCola && ctl.paseEspecial) || recibido?.especial || especial;
      ctl.paseEnCola = ctl.paseEspecial = null;
      if (b.dueno === j) {
        const dir = pedido.lengthSq() > .01 ? pedido : new THREE.Vector3(Math.sin(j.yaw), 0, Math.cos(j.yaw));
        const elegido=destino && !destino.expulsado && !destino.arquero && destino!==j &&
          destino.equipo===j.equipo && this.equipos[j.equipo].includes(destino) &&
          j.distA(destino.p.x,destino.p.z)<=(this.campo===CANCHA11?44:34);
        const c = elegido ? destino : tipo ? this.destinoEspecial(j,pedido,tipo) : this.mejorCompanero(j, pedido);
        if (c) {
          const puedeCorrer = !j.accion && !tipo && !ctl.fijo && m.sprint && !c.arquero &&
            j.energia > .15 && j.distA(c.p.x,c.p.z) <= 15 && j.ataca*j.p.x < L/2-5;
          this.pasar(j, c, tipo);
          if (puedeCorrer && j.accion && !j.accion.vel.y) j.accion.pared = true;
        }
        else if (tipo === 'centro') {
          // Aun sin delantero habilitado, mandar el centro al espacio.
          // Sin dirección apunta al área y desde lejos limita la distancia.
          const apunta = pedido.lengthSq() > .01;
          const dx = apunta ? pedido.x : j.ataca*(L/2-this.campo.penal*.75) - b.p.x;
          const dz = apunta ? pedido.z : -b.p.z;
          const norma = Math.hypot(dx,dz);
          const escala = norma > .01 ? (apunta ? 18 : Math.min(norma,this.campo===CANCHA11 ? 36 : 26))/norma : 0;
          const tx = lim(b.p.x + (escala ? dx*escala : 7*j.ataca),-L/2+1,L/2-1);
          const tz = lim(b.p.z + dz*escala,-W/2+1,W/2-1);
          this.pasarAlPunto(j,null,tipo,tx,tz);
        } else {
          // Un pase filtrado sin receptor en ese carril sigue la dirección del mando.
          const filtrado = tipo === 'filtrado';
          const v = filtrado ? velocidadPaseRaso(17, 10) : velocidadPaseRaso(14);
          if (this.patear(j, new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(v), 'pase'))
            j.accion.tipoPase = filtrado ? tipo : 'pase';
        }
        ctl.carga = null;
      } else if (m.pase && b.dueno && !b.dueno.sostiene && b.dueno.equipo !== j.equipo) this.barrer(j);
    }
    if (b.dueno !== j && !puedeAnticipar) ctl.carga = null;
    if (m.tiroMantiene && (b.dueno === j || puedeAnticipar) && !j.accion) ctl.carga = Math.min(1, (ctl.carga ?? 0) + dt / this.tiempoCarga);
    if (m.tiroSuelta || recibido?.tiro) {
      // Una pulsación y suelta entre dos cuadros sigue siendo un tiro corto.
      if (b.dueno === j) this.tirar(j, recibido?.lateral ?? m.lateral ?? lim((recibido?.dir ?? m.dir).z * 1.2, -1, 1), recibido?.fuerza ?? ctl.carga ?? 0);
      ctl.carga = null;
    }
    // El jugador ya preparó el golpe mientras llegaba el pase. Ahorra
    // hasta 42 ms si está perfilado, sin recortar un giro de espaldas.
    if (recibido && j.accion?.tipo==='patada' && j.accion.t===0) {
      const perfil = Math.max(0, Math.cos(j.yawPatada-j.yaw));
      const anticipo = Math.min(.042, (this.t-recibido.desde)*.4) * perfil;
      j.accion.contacto = Math.max(.065, j.accion.contacto-anticipo);
    }
    if (!ctl.fijo && m.cambiar && b.dueno?.equipo !== ctl.usuario) {
      ctl.cambioManualHasta = this.t + 1.1;
      if (this.receptor?.equipo === ctl.usuario) {
        this.receptor = null;
        this.caidaPase = null;
      }
      const otros = this.equipos[ctl.usuario].filter((o) => o !== j && !o.arquero && !o.expulsado);
      if(!otros.length)return;
      // En una pelota dividida se elige a quien puede cortarla por delante.
      const adel = b.dueno ? 0 : .25;
      const x = b.p.x + b.v.x * adel, z = b.p.z + b.v.z * adel;
      ctl.activo = otros.reduce((a, o) => (o.distA(x, z) < a.distA(x, z) ? o : a));
      ctl.carga = null;
    }
  }

  balonAlAlcance(j) {
    const b = this.balon, dx = j.p.x - b.p.x, dz = j.p.z - b.p.z;
    if (b.quieto || b.p.y > 1.25) return false;
    const d = Math.hypot(dx, dz);
    const cierre = (dx * (b.v.x - j.v.x) + dz * (b.v.z - j.v.z)) / (d || 1);
    return d < .9 || (cierre > 0 && d <= .9 + Math.min(17, cierre) * VENTANA_PRIMER_TOQUE);
  }

  asignarReceptor(j) {
    const { largo: L, ancho: W } = this.campo;
    this.receptor = j;
    this.recepcionHasta = this.t + (this.campo===CANCHA11 ? 5 : 4);
    // Un pase del rival no debe deshacer el cambio defensivo que acaba de pedir el usuario.
    if (j?.equipo === this.usuario) this.cambioManualHasta = 0;
    if (this.dosLocal && j?.equipo === this.control2.usuario) this.control2.cambioManualHasta = 0;
    this.caidaPase = null;
    const b = this.balon;
    if (this.autopiloto || !j || (!this.dosLocal && j.equipo !== this.usuario) || b.v.y < 3.5) return;
    // Una sola predicción al salir del pie o de las manos. Conserva el viento,
    // la resistencia y el giro sin adelantar el balón real ni disparar eventos.
    const vuelo = new Balon(this.campo);
    vuelo.p.copy(b.p); vuelo.v.copy(b.v); vuelo.w.copy(b.w);
    vuelo.viento = b.viento; vuelo.humedad = b.humedad;
    for (let i = 1; i <= 480; i++) {
      if (vuelo.paso(1/120).length || Math.abs(vuelo.p.x) > L/2 || Math.abs(vuelo.p.z) > W/2) return;
      if (vuelo.v.y < 0 && vuelo.p.y < .32) {
        this.caidaPase = { x: vuelo.p.x, z: vuelo.p.z, hasta: this.t + i/120 };
        return;
      }
    }
  }

  cambioAutomatico(ctl=this) {
    const b = this.balon, eq = this.equipos[ctl.usuario];
    if (this.estado === 'reanudar') return;
    if (ctl.fijo && !this.autopiloto) {
      ctl.activo = eq[ctl.fijo];
      if (this.t >= this.recepcionHasta) this.receptor = null;
      return;
    }
    if (b.dueno?.equipo === ctl.usuario) {
      ctl.cambioManualHasta = 0;
      if (!b.dueno.arquero && ctl.activo !== b.dueno) {
        ctl.activo = b.dueno;
        ctl.carga = null;
      }
      return;
    }
    if (this.t < ctl.cambioManualHasta) return;
    if (this.t >= this.recepcionHasta) this.receptor = null;
    if (this.receptor && this.receptor.equipo === ctl.usuario && !b.dueno) {
      if (ctl.activo !== this.receptor) ctl.carga = null;
      ctl.activo = this.receptor;
      return;
    }
    if (b.dueno === ctl.activo) return;
    if (!this.autopiloto && this.cambioDefensa === 'manual' && !ctl.activo.expulsado && !ctl.activo.arquero) return;
    // Al cerrar una línea de pase, conservar al defensor que el usuario mueve.
    // Soltar el mando o alejarse de la jugada vuelve a dar paso a la ayuda.
    if (!this.autopiloto && !ctl.activo.expulsado && (ctl.activo.v.dot(ctl.mando.dir) > .6 || ctl.mando.presion) &&
        ctl.activo.distA(b.p.x, b.p.z) < 8) return;
    const cerca = this.masCercano(ctl.usuario, true);
    if (cerca && cerca !== ctl.activo && cerca.distA(b.p.x, b.p.z) + 4 < ctl.activo.distA(b.p.x, b.p.z)) { ctl.activo = cerca; ctl.carga = null; }
  }

  // ------------------------------------------------------------ jugadas
  destinoEspecial(j,dir,tipo) {
    const { largo: L } = this.campo;
    let mejor=null,puntos=-Infinity;
    const norma=Math.hypot(dir.x,dir.z);
    const linea=this.reglasPro && this.exento!==j ? this.lineaDefensiva(j.equipo)+.1 : Infinity;
    for(const o of this.equipos[j.equipo]) {
      if (o===j || o.expulsado || o.arquero)continue;
      const adelantado=o.p.x*o.ataca>linea;
      if (adelantado && norma<=.1)continue;
      const x=o.p.x-j.p.x,z=o.p.z-j.p.z,d=Math.hypot(x,z);
      if(d<1.5 || d>(this.campo===CANCHA11 ? 48 : 38))continue;
      const orientado=norma>.1 ? (x*dir.x+z*dir.z)/norma/d : 0;
      if(tipo==='filtrado' && norma>.1 && orientado<.5)continue;
      const valor=orientado*7 - (adelantado?1.5:0) + (tipo==='centro' ?
        -o.distA(j.ataca*(L/2-this.campo.penal*.75),0)*.38 :
        x*j.ataca*.38 - d*.17 - this.bloqueo(j.p,o.p,1-j.equipo)*.95);
      if (valor>puntos){mejor=o;puntos=valor}
    }
    return mejor || this.mejorCompanero(j,dir,true);
  }

  pasar(j, m, tipo=null) {
    const { largo: L, ancho: W } = this.campo;
    const b = this.balon;
    const d0 = m.distA(b.p.x, b.p.z);
    let lleva = Math.min(this.campo===CANCHA11 ? .92 : .65, .055 + d0 / 13);
    if(!tipo && this.manejado(j) && d0<26 && m.v.lengthSq()>.1){
      // El receptor sigue en movimiento durante la preparación. Al acercarse
      // a quien pasa, pedir menos anticipo evita enviar la pelota a su espalda.
      const rx=m.p.x-b.p.x,rz=m.p.z-b.p.z;
      const v=velocidadAlPie(d0,b.humedad);
      const cierre=-(rx*m.v.x+rz*m.v.z)/Math.max(1,d0);
      const recorrido=d0/Math.max(3,v+cierre);
      const tope=Math.min(this.campo===CANCHA11?.97:.76,.12+d0*.084);
      lleva=Math.min(tope,.085+recorrido*.76);
      if(cierre>0)lleva=Math.min(lleva,.48*d0/cierre);
    }
    // Filtrar por delante de la carrera, sin sumar dos veces el avance del compañero.
    const avance = tipo==='filtrado' ? lim(d0*.32,2.2,5.4)-Math.min(1.8,Math.max(0,m.v.x*j.ataca)*.32) : 0;
    const tx = lim(m.p.x + m.v.x * lleva + avance*j.ataca, -L/2+1, L/2-1);
    const tz = lim(m.p.z + m.v.z * lleva - (tipo==='centro'?m.p.z*.2:0), -W/2+1, W/2-1);
    this.pasarAlPunto(j,m,tipo,tx,tz,avance);
  }

  pasarAlPunto(j,m,tipo,tx,tz,avance=0) {
    const b = this.balon;
    const dx = tx - b.p.x, dz = tz - b.p.z, d = Math.hypot(dx, dz) || 1;
    const bloqueado = this.bloqueo(b.p, { x: tx, z: tz }, 1 - j.equipo) > 0;
    let vel;
    if (tipo==='centro' || (tipo!=='filtrado' && (d > 26 || (bloqueado && d > 12)))) {
      const ang = tipo==='centro' ? .69 : .5;
      // Compensar el arrastre también en los cambios de banda largos.
      const factor = tipo==='centro' ? 1+.0055*d : 1.026 + Math.max(0,d-20)*.006;
      const v0 = Math.min(33, Math.sqrt(G * d / Math.sin(2 * ang)) * factor);
      vel = new THREE.Vector3((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    } else {
      // A pocos metros se acaricia el pase. En una diagonal larga se golpea más fuerte.
      const llegada=tipo==='filtrado' ? lim(9.2+d*.09,9.5,11.5) : lim(6.25+d*.19,6.7,9.2);
      const velocidad=!tipo && this.manejado(j) ? velocidadAlPie(d,b.humedad)
        : velocidadPaseRaso(d,llegada)+d*(tipo==='filtrado'?.06:.038);
      const v0 = Math.min(this.campo===CANCHA11 ? 19 : 16,velocidad);
      vel = new THREE.Vector3((dx / d) * v0, 0, (dz / d) * v0);
    }
    // Centro cerrado desde la banda. El efecto invierte su sentido al cambiar
    // de lado y se compensa al salir del pie para conservar el punto de caída.
    const giro = tipo==='centro' ? new THREE.Vector3(0,-j.ataca*lim(j.p.z*1.7,-20,20),0) : undefined;
    if (this.patear(j, vel, 'pase', .4, giro)) {
      j.accion.receptor = m;
      j.accion.tipoPase = tipo || 'pase';
      // Reapuntar en el instante del golpe evita desplazar todo el carril por
      // el movimiento del pie de apoyo en los 110 ms de preparación.
      if (!vel.y) {
        j.accion.objetivo={gx:tx,gz:tz,error:0};
        if(!tipo && this.manejado(j)){
          j.accion.contacto=.085+.025*Math.min(1,d/11);
          j.accion.fuerza=.2+.16*Math.min(1,d/16);
        }
      }
      if (vel.y) {
        const vuelo = 2 * vel.y / G;
        const deriva = b.viento * vuelo * vuelo * .35;
        j.accion.objetivo = {gx:tx, gz:tz-deriva, error:BALON.magnus * (giro?.y||0) * vuelo * .42};
      }
      if (avance)j.accion.desmarque={x:tx,z:tz,hasta:this.t+.11+.78*d/vel.length()};
    }
  }

  tirar(j, lateral, fuerza) {
    const { largo: L, arco: ARCO } = this.campo;
    const b = this.balon;
    const gx = j.ataca * (L / 2 + 0.5), gz = lateral * (ARCO.ancho / 2 - 0.4);
    let dx = gx - b.p.x, dz = gz - b.p.z;
    const d = Math.hypot(dx, dz) || 1;
    const asistido = this.manejado(j);
    const error = azar(-1, 1) * (asistido ? .012 + .013 * fuerza : .025 + .06 * fuerza);
    const c = Math.cos(error), s = Math.sin(error);
    [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    // Solo la componente de carrera en la dirección del golpe suma potencia.
    // Conservar el objetivo lateral aunque el jugador llegue desde la banda.
    const impulso = lim((j.v.x*dx + j.v.z*dz)/d,-5,7);
    // En un toque rápido domina el contacto del pie, en un remate cargado
    // se transfiere gradualmente el impulso de la carrera.
    const extra=this.carta==='remate' && j.equipo===this.usuario && !j.arquero && this.remontadaRestante>0;
    const v0 = (15 + 14 * fuerza + impulso*.24*lim((fuerza-.12)/.78,0,1))*(extra?1+BONO_REMONTADA:1);
    // Un remate fuerte de cerca requiere menor ángulo.
    const normal = ((2 + 12 * fuerza) * Math.PI) / 180 + Math.min(.08, d / 400);
    const techo = Math.atan2(ARCO.alto-.7, d) + G * d / (2 * v0 * v0);
    const elev = asistido ? Math.min(normal, techo) + azar(-.008,.008) : normal + azar(-.02,.02);
    const vel = new THREE.Vector3((dx / d) * v0 * Math.cos(elev), v0 * Math.sin(elev), (dz / d) * v0 * Math.cos(elev));
    // Al colocar con el interior hay más comba. Un golpe de empeine a plena
    // potencia sale más recto. Compensar parte de la curva al apuntar al palo.
    const colocado=asistido ? 4*fuerza*(1-fuerza) : 0;
    const pie=this.pieDe(j);
    const giro=new THREE.Vector3(0,pie?pie*(5+10*colocado):lateral*j.ataca*(6+12*colocado),0);
    if (this.patear(j, vel, 'tiro', fuerza, giro) && asistido) {
      const aire=Math.min(d/v0,2*vel.y/G);
      const correccion=BALON.magnus*giro.y*aire*.38;
      j.accion.objetivo = {gx, gz, error:error+correccion};
      // Un toque corto no necesita el mismo armado que un tiro cargado.
      if (this.estado==='juego') j.accion.contacto=.115+.055*fuerza;
    }
  }

  // La patada empieza ahora, pero el balón sale recién cuando el pie lo toca.
  patear(j, vel, clase, fuerza = 0.4, giro = new THREE.Vector3()) {
    if (j.accion) return false;
    j.accion = { tipo: 'patada', pie:this.pieDe(j), t: 0, contacto: clase === 'tiro' ? 0.17 : 0.11, fuerza: clase === 'tiro' ? 0.55 + 0.45 * fuerza : 0.3, vel, giro, clase, aplicado: false };
    j.yawPatada = Math.atan2(vel.x, vel.z);
    return true;
  }

  barrer(j) {
    if (j.accion || j.enfriar > 0) return;
    j.accion = { tipo: 'barrida', t: 0, resuelto: false };
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    j.yaw = Math.atan2(dx, dz);
    j.v.set((dx / d) * 6.5, 0, (dz / d) * 6.5);
  }

  despejarArquero(j) {
    const b=this.balon, rapidez=b.v.length();
    const lado=Math.sign(b.p.z-j.p.z || b.v.z || j.ataca);
    // Desviar hacia la banda con una fracción del impulso entrante.
    b.v.set(j.ataca*lim(rapidez*.27,2,8),lim(1.1+rapidez*.058,1.3,3.1),lado*lim(rapidez*.24,2.3,7));
    b.w.multiplyScalar(.38);
    b.ultimo=j;b.dueno=null;j.sostiene=false;j.enfriar=.62;
    this.receptor=this.adelantado=null;
  }

  acciones(j, dt) {
    const { largo: L, ancho: W } = this.campo;
    const a = j.accion, b = this.balon;
    if (!a) return;
    a.t += dt;
    if (a.tipo === 'patada') {
      if (!a.aplicado && a.t >= a.contacto) {
        a.aplicado = true;
        const f = j.adelante;
        const px = j.p.x + f.x * 0.45, pz = j.p.z + f.z * 0.45;
        if ((!b.dueno || b.dueno === j) && Math.hypot(b.p.x - px, b.p.z - pz) < 0.9 && b.p.y < 0.9 && !b.quieto) {
          this.equipos[0][0].tiroVisto = this.equipos[1][0].tiroVisto = false;
          b.dueno = null; b.p.y = Math.max(b.p.y, R + 0.01);
          // El apoyo puede avanzar durante la animación. Mantener el punto elegido al soltar.
          if (a.objetivo) {
            const {gx,gz,error} = a.objetivo;
            const ang = Math.atan2(gz-b.p.z,gx-b.p.x) + error;
            const h = Math.hypot(a.vel.x,a.vel.z);
            a.vel.x = h * Math.cos(ang); a.vel.z = h * Math.sin(ang);
          }
          b.v.copy(a.vel); b.w.copy(a.giro); b.ultimo = j; b.dentroArco = 0;
          j.enfriar = 0.35; j.conduce = 0;
          const area=this.campo.area;
          this.remateArea=a.clase==='tiro' && L/2-j.ataca*b.p.x<=area.largo &&
            Math.abs(b.p.z)<=area.ancho/2 ? {jugador:j,t:this.t} : null;
          if (a.clase === 'tiro') { this.receptor = null; this.ev.emitir('tiro', { j, rapidez: a.vel.length() }); }
          else {
            this.evaluarLinea(j,a.receptor);
            this.asignarReceptor(a.receptor || null);
            if (a.pared && a.receptor) {
              const lado = Math.sign(j.p.z-a.receptor.p.z) || (j.p.z>0?-1:1);
              const abrir = Math.max(0, 3.5-Math.abs(j.p.z-a.receptor.p.z));
              this.pared = { corredor:j, apoyo:a.receptor, hasta:this.t+2.25,
                avance:Math.min(L/2-1.5,j.p.x*j.ataca+11),
                z:lim(j.p.z+lado*abrir,-W/2+1,W/2-1) };
            }
            if(a.desmarque)this.caidaPase=a.desmarque;
            this.ev.emitir('pase', { de: j, a: this.receptor, tipo:a.tipoPase || 'pase' });
          }
        }
      }
      if (a.t > a.contacto + 0.42) j.accion = null;
    } else if (a.tipo === 'estirada') {
      if (a.t < 0.55) j.p.z += a.vz * dt * (1 - a.t / 0.55) * 1.6;
      if (!a.resuelto && a.ataja && !b.dueno) {
        const lateral = Math.abs(b.p.z - j.p.z), frente = Math.abs(b.p.x - j.p.x);
        const extension=lim((a.t-.04)/.20,0,1)*lim((.74-a.t)/.2,0,1);
        if (frente < .78 && lateral < .74+extension*.95 && b.p.y < 1.68+extension*.71) {
          a.resuelto = true;
          const rap = b.v.length();
          if (rap < 18 && b.p.y < 1.7) { b.dueno = j; j.sostiene = true; j.conduce = 0; b.ultimo = j; }
          else this.despejarArquero(j);
          this.ev.emitir('atajada', { j, atrapada: j.sostiene });
        }
      }
      if (a.t > 1.6) j.accion = null;
    } else if (a.tipo === 'barrida') {
      j.v.multiplyScalar(1 - 3.2 * dt);
      if (!a.resuelto && a.t > 0.12 && a.t < 0.45) {
        const f = j.adelante, px = j.p.x + f.x * 0.7, pz = j.p.z + f.z * 0.7;
        if (Math.hypot(b.p.x - px, b.p.z - pz) < 0.85 && b.p.y < 0.5) {
          a.resuelto = true;
          const rival = b.dueno && b.dueno.equipo !== j.equipo ? b.dueno : null;
          const alcanzaCuerpo = rival && rival.distA(px,pz)<.84;
          const exito = (this.manejado(j) ? 0.72 : 0.5) - (rival?.fintaHasta>this.t ? .35 : 0);
          if (b.dueno && !rival) return;
          if (!rival || aleatorio() < exito) {
            if (rival) {
              rival.enfriar = 0.8;
              rival.perdio = this.t;
              rival.protegiendo = false;
            }
            b.dueno = null;
            b.v.set(f.x * azar(3, 6) + azar(-1.5, 1.5), 0, f.z * azar(3, 6) + azar(-1.5, 1.5));
            b.ultimo = j;
            this.ev.emitir('quite', { j });
          } else if(this.estado==='juego' && alcanzaCuerpo) this.sancionar(j,rival);
        }
      }
      if (a.t > 0.8) { j.accion = null; j.enfriar = 0.25; }
    }
  }

  // ------------------------------------------------------------ movimiento
  mover(j, dt) {
    const a = j.accion;
    if (j.protegiendo && (a || j!==this.balon.dueno || !this.manejado(j))) j.protegiendo=false;
    // Con palanca analógica, gastar solo la parte de velocidad que supera el trote.
    const esfuerzo=this.estado==='juego' && j.sprint && !a ?
      lim((j.quiere.length()-JUGADOR.velocidad)/(JUGADOR.sprint-JUGADOR.velocidad),0,1) : 0;
    j.energia=lim(j.energia+dt*(esfuerzo>0?-.105*esfuerzo:j.v.lengthSq()<3?.127:.07),0,1);
    if(this.talentos?.pulmon(j))j.energia=1;
    if (a && (a.tipo === 'estirada' || a.tipo === 'barrida')) {
      j.p.addScaledVector(j.v, dt);
      this.limitar(j);
      return;
    }
    const max = JUGADOR.velocidad + (j.sprint ? (JUGADOR.sprint-JUGADOR.velocidad)*Math.min(1,j.energia/.32) : 0);
    const q = this.velDeseada.copy(j.quiere);
    if (q.lengthSq() > max*max) q.setLength(max);
    const carta=this.carta==='sprint' && j.equipo===this.usuario && !j.arquero && this.remontadaRestante>0 ? BONO_REMONTADA : 0;
    const bono = j.equipo===this.usuario ? lim(this.bono+(j.bonoCantera||0),0,.15)+carta : lim(this.bonoRival,0,.1);
    if (bono && !a && this.estado==='juego') q.multiplyScalar(1+bono);
    if (j === this.balon.dueno) q.multiplyScalar(0.9);              // con balón se corre un poco menos
    if (a && a.tipo === 'patada') {
      // Recuperar la zancada al terminar el seguimiento del pie.
      q.multiplyScalar(.30+.7*lim((a.t-a.contacto-.06)/.36,0,1));
    }
    const dvx = q.x - j.v.x, dvz = q.z - j.v.z, dl = Math.hypot(dvx, dvz);
    const amago=j.fintaHasta>this.t && this.balon.dueno===j && !a;
    const previo=Math.hypot(j.v.x,j.v.z);
    const producto=j.v.x*q.x+j.v.z*q.z;
    const revierte=producto < 0;
    const frena=revierte || q.lengthSq()<j.v.lengthSq();
    // Apoyar el pie al cambiar de rumbo y acelerar más al salir que al llegar al máximo.
    let tasa;
    if(!a && this.estado==='juego' && this.manejado(j)){
      // El primer apoyo da impulso. Al cortar hacia un costado, frenar la
      // componente previa antes de recuperar la velocidad máxima en el nuevo eje.
      const impulso=JUGADOR.aceleracion*(1.38-.52*Math.min(1,previo/JUGADOR.sprint));
      const apoyo=frena ? 1 : previo<.1 ? 0 :
        lim(2*(1-producto/(previo*q.length())),0,1);
      tasa=impulso+(JUGADOR.frenado*1.25-impulso)*apoyo;
    }else tasa=frena ? JUGADOR.frenado : JUGADOR.aceleracion*(1.10-.20*Math.min(1,previo/8));
    const acel=tasa*dt*(amago?1.65:1);
    if (dl > acel) { j.v.x += (dvx / dl) * acel; j.v.z += (dvz / dl) * acel; } else { j.v.x = q.x; j.v.z = q.z; }
    j.p.addScaledVector(j.v, dt);
    this.limitar(j);

    let meta = j.yaw;
    const rap = Math.hypot(j.v.x, j.v.z);
    // Un mismo ciclo físico manda el apoyo del pie y el toque de conducción.
    if(rap>.001)j.zancada=(j.zancada+rap*dt*Math.PI/(.69+.97*Math.min(1,rap/7.6)))%(2*Math.PI);
    if (a && a.tipo === 'patada') meta = j.yawPatada;
    else if(amago) {
      // Mantener el pecho de frente al rival al amagar y girar al salir.
      const salida=lim((.23-(j.fintaHasta-this.t))/.23,0,1);
      const f=j.pasoFinta;
      meta=Math.atan2(f.frenteX*(1-salida)+salida*j.v.x/5,f.frenteZ*(1-salida)+salida*j.v.z/5);
    }
    else if (j.arquero && j.mira && !j.sostiene) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    else if (q.lengthSq()>1 && (revierte || rap<.8)) meta = Math.atan2(q.x,q.z);
    else if (rap > 0.8) meta = Math.atan2(j.v.x+.24*q.x, j.v.z+.24*q.z);
    else if (j.mira) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    if (j.protegiendo) {
      // Interponer el cuerpo entre el rival más cercano y el balón. El giro
      // tiene el mismo límite físico que al correr y deja tiempo para un quite.
      const {j:rival,d} = this.rivalMasCerca(j);
      if (d < 3.5) meta = Math.atan2(j.p.x-rival.p.x, j.p.z-rival.p.z);
    }
    // El ángulo puede acumular vueltas completas al rodear a un defensor.
    const vuelta = Math.PI * 2;
    const dif = ((meta - j.yaw + Math.PI) % vuelta + vuelta) % vuelta - Math.PI;
    const giro = JUGADOR.giro * (a && a.tipo === 'patada' ? 2.2 : amago ? 1.12 : 1.07-.29*Math.min(1,rap/8)) * dt;
    j.yaw += lim(dif, -giro, giro);
  }

  limitar(j) {
    const { largo: L, ancho: W } = this.campo;
    j.p.x = lim(j.p.x, -L / 2 - 2.5, L / 2 + 2.5);
    j.p.z = lim(j.p.z, -W / 2 - 2, W / 2 + 2);
  }

  separar() {
    const t = this.todos;
    for (let i = 0; i < t.length; i++) for (let k = i + 1; k < t.length; k++) {
      const a = t[i], c = t[k], dx = c.p.x - a.p.x, dz = c.p.z - a.p.z;
      if(a.expulsado || c.expulsado)continue;
      if (dx * dx + dz * dz < 0.36) {
        const d = Math.hypot(dx, dz);
        const e = (0.6 - d) / 2, nx = d ? dx / d : 1, nz = d ? dz / d : 0;
        a.p.x -= nx * e; a.p.z -= nz * e; c.p.x += nx * e; c.p.z += nz * e;
      }
    }
  }

  // ------------------------------------------------------------ balón: conducción y posesión
  conducir() {
    const b = this.balon, j = b.dueno;
    if (!j) return;
    const f = j.adelante;
    if (j.sostiene) {
      b.p.set(j.p.x + f.x * 0.3, 1.12, j.p.z + f.z * 0.3);
      b.v.copy(j.v); b.v.y = 0; b.w.set(0, 0, 0);
      return;
    }
    const rap = Math.hypot(j.v.x, j.v.z);
    // Toques alternos de pie, más juntos al amagar y largos al correr.
    const ciclo=j.zancada, paso=j.accion ? 0 : Math.min(1,rap/5);
    const amago=j.fintaHasta>this.t && !j.accion;
    // La elección se mantiene durante el armado aunque cambie el receptor.
    const pie=this.pieDe(j);
    const lado=pie ? -pie*(.173+.025*paso*Math.sin(ciclo)) : .088*paso*Math.sin(ciclo);
    let ade,ajuste;
    const controlado = !j.accion && this.manejado(j);
    if(j.protegiendo){
      ade=.34;
      ajuste=17;
    }else if(controlado){
      // Recortar el toque al frenar o cambiar de carril. En carrera, el
      // empeine impulsa al balón a cada apoyo y el jugador vuelve a alcanzarlo.
      const recorte=amago?1:lim((rap*rap-j.v.dot(j.quiere))/24,0,1);
      const extension=1-.7*recorte;
      ade=.4+extension*(.055*rap-.16*paso*Math.cos(2*ciclo));
      ajuste=13+5*recorte;
    }else{
      ade=.4+(amago?.026:.055)*rap+.095*paso*Math.sin(2*ciclo);
      ajuste=amago?13:9;
    }
    let tx = j.p.x + f.x * ade + f.z*lado, tz = j.p.z + f.z * ade - f.x*lado;
    let inercia = 0;
    if (controlado && !amago && !j.protegiendo && this.t-j.recibio < TIEMPO_CONTROL) {
      // Acortar el primer toque e ir soltando el balón en la dirección de
      // salida aun si el cuerpo todavía está girando para recibir el pase.
      const peso = 1-(this.t-j.recibio)/TIEMPO_CONTROL;
      inercia = .65*peso*peso;
      const q = j.quiere, norma = Math.hypot(q.x,q.z);
      const largo = .32+.16*Math.min(1,norma/JUGADOR.velocidad);
      tx += peso*(j.p.x+largo*(norma>.1?q.x/norma:f.x)+f.z*lado-tx);
      tz += peso*(j.p.z+largo*(norma>.1?q.z/norma:f.z)-f.x*lado-tz);
      ajuste += peso*(6-ajuste);
    }
    if (Math.hypot(b.p.x - tx, b.p.z - tz) > 1.6) { b.dueno = null; j.protegiendo = false; return; }   // se le escapó
    const vx = j.v.x + (tx - b.p.x) * ajuste;
    const vz = j.v.z + (tz - b.p.z) * ajuste;
    b.v.x = vx + inercia*(b.v.x-vx);
    b.v.z = vz + inercia*(b.v.z-vz);
  }

  posesion() {
    const { largo: L, area: AREA } = this.campo;
    const b = this.balon;
    if (b.quieto || (b.dueno && b.dueno.sostiene)) return;
    if (b.dueno) {
      // Un regate que empuja la pelota directamente contra un rival se corta.
      const anterior = b.dueno;
      for (const rival of this.equipos[1-anterior.equipo]) {
        if (rival.expulsado) continue;
        if (rival.accion || rival.enfriar > 0 || b.p.y > .45 || rival.distA(b.p.x,b.p.z) > R+.19) continue;
        anterior.enfriar = .28;
        anterior.perdio = this.t;
        anterior.protegiendo = false;
        b.dueno = null;
        this.receptor = null;
        break;
      }
      if (b.dueno) return;
    }
    let mejor = null, md = Infinity;
    for (const j of this.todos) {
      if(j.expulsado)continue;
      if(this.talentos?.omitir(j))continue;
      if (j.enfriar > 0 || (j.accion && j.accion.tipo !== 'patada') || (j.falla && j.falla > this.t)) continue;
      const enArea = j.arquero && -j.ataca * b.p.x > L/2 - AREA.largo && Math.abs(b.p.z) < AREA.ancho/2;
      const f = j.adelante;
      const px = j.p.x + f.x * 0.25, pz = j.p.z + f.z * 0.25;
      const d = Math.hypot(b.p.x - px, b.p.z - pz);
      const alcance = enArea ? 0.95 : JUGADOR.alcancePie;
      const alto = enArea ? 2.3 : 0.62;
      if (d < alcance && b.p.y < alto) {
        const rel = Math.hypot(b.v.x - j.v.x, b.v.z - j.v.z);
        // El alcance de control no equivale a un pie de 62 cm. Los balonazos
        // rápidos rebotan solo contra el volumen físico en contactoCuerpo().
        if (!enArea && rel > 17) continue;
        if (d < md) { md = d; mejor = j; }
      }
    }
    if (!mejor) {this.contactoCuerpo(); return;}
    if(this.cobrarAdelanto(mejor))return;
    this.adelantado=null;
    const enArea = mejor.arquero && -mejor.ataca * b.p.x > L/2 - AREA.largo && Math.abs(b.p.z) < AREA.ancho/2;
    const eraTiro = b.ultimo && b.ultimo.equipo !== mejor.equipo && b.v.length() > 12;
    if (enArea && eraTiro && b.v.x*mejor.ataca<0 && (b.v.length()>21.5 || b.p.y>1.9)){
      this.despejarArquero(mejor);
      this.ev.emitir('atajada',{j:mejor,atrapada:false});
      return;
    }
    this.talentos?.recibir(b.ultimo,mejor);
    b.dueno = mejor; mejor.conduce = 0;
    if (enArea) { mejor.sostiene = true; if (eraTiro) this.ev.emitir('atajada', { j: mejor, atrapada: true }); }
    else {
      const pase = b.ultimo && b.ultimo !== mejor && b.ultimo.equipo === mejor.equipo;
      mejor.recibio = pase ? this.t : -Infinity;
      mejor.perdio = -Infinity;
      // El receptor puede tomar el mando en cambioAutomatico al final de este paso.
      const humano = !this.autopiloto && !mejor.arquero && (mejor.equipo === this.usuario ?
        !this.fijo || mejor === this.activo : this.dosLocal);
      const retiene = pase && humano ? .10 : 0;
      b.v.x = mejor.v.x + retiene*(b.v.x-mejor.v.x);
      b.v.z = mejor.v.z + retiene*(b.v.z-mejor.v.z);
      if (b.p.y > R + 0.05) b.v.y = Math.min(b.v.y, 0);
    }
    b.ultimo = mejor;
    this.receptor = null;
  }

  // Volumen corporal para tiros por encima del pie y jugadores sin control.
  // El enfriamiento impide recuperar la posesión, pero no atravesar el cuerpo.
  contactoCuerpo() {
    const b=this.balon;
    if (b.p.y>1.93 || b.dentroArco) return;
    for(const j of this.todos){
      if(j.expulsado)continue;
      if(this.talentos?.omitir(j))continue;
      if(j===b.ultimo && j.enfriar>0) continue;
      const bajo=j.accion?.tipo==='barrida';
      const salto=j.accion?.tipo==='estirada';
      if((bajo && b.p.y>.72)||(salto && b.p.y>1.04)) continue;
      const radio=R+(bajo?.31:b.p.y>1.54?.135:.205);
      const dx=b.p.x-j.p.x,dz=b.p.z-j.p.z;
      if(dx*dx+dz*dz>=radio*radio) continue;
      const d=Math.hypot(dx,dz);
      const nx=d?dx/d:-Math.sign(b.v.x||1),nz=d?dz/d:0;
      const vn=(b.v.x-j.v.x)*nx+(b.v.z-j.v.z)*nz;
      b.p.x=j.p.x+radio*nx;b.p.z=j.p.z+radio*nz;
      if(vn>=0) continue;
      if(this.cobrarAdelanto(j))return;
      this.adelantado=null;
      b.v.x-=1.39*vn*nx; b.v.z-=1.39*vn*nz;
      b.w.multiplyScalar(.58);
      b.ultimo=j; j.enfriar=.16; this.receptor=null;
      if(j.arquero) this.ev.emitir('atajada',{j,atrapada:false});
      return;
    }
  }

  desviar(j) {
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d, vn = b.v.x * nx + b.v.z * nz;
    if (vn < 0) { b.v.x -= 1.35 * vn * nx; b.v.z -= 1.35 * vn * nz; b.v.multiplyScalar(0.6); b.ultimo = j; }
  }

  // ------------------------------------------------------------ reglas
  lineaDefensiva(equipo) {
    const lado=equipo===0?1:-1;
    let primero=-Infinity, segundo=-Infinity;
    for (const j of this.equipos[1-equipo]){
      if(j.expulsado)continue;
      const x=j.p.x*lado;
      if(x>primero){segundo=primero;primero=x}
      else if(x>segundo)segundo=x;
    }
    return Math.max(0,segundo,this.balon.p.x*lado);
  }

  evaluarLinea(j,m) {
    // Regla simplificada: solo el destinatario, posición al salir el pase.
    // Se sanciona cuando participa. Un pase interceptado sigue en juego.
    this.adelantado = this.reglasPro && m && this.exento!==j &&
      m.ataca*m.p.x > this.lineaDefensiva(j.equipo)+.1 ? m : null;
    this.exento=null;
  }

  cobrarAdelanto(j) {
    const { largo: L, ancho: W } = this.campo;
    if(!this.reglasPro || this.adelantado!==j)return false;
    this.reanudar('fueraJuego',1-j.equipo,lim(j.p.x,-L/2+1,L/2-1),lim(j.p.z,-W/2+1,W/2-1));
    this.ev.emitir('fueraJuego',{j});
    return true;
  }

  sancionar(j,rival) {
    const { largo: L, ancho: W, area: AREA } = this.campo;
    const distancia=L/2-rival.ataca*rival.p.x, lateral=rival.p.z;
    const directo=!this.dosLocal && this.manejado(rival) && distancia>=17 && distancia<=30 && Math.abs(lateral)<=12;
    if(!directo && !this.reglasPro)return;
    this.carga=this.carga2=null;
    if(this.reglasPro){
      this.ev.emitir('infraccion',{j,rival});
      // Una barrida a destiempo por detrás o una falta reiterada merece amonestación.
      const f=rival.adelante;
      const detras=(j.p.x-rival.p.x)*f.x+(j.p.z-rival.p.z)*f.z<-.25;
      j.faltas++;
      if(!j.arquero && (detras || j.faltas>=2)){
        j.faltas=0;
        j.amarillas++;
        const expulsar=j.amarillas>=2 && this.equipos[j.equipo].filter(o=>!o.arquero&&!o.expulsado).length>1;
        if(expulsar){
          j.expulsado=true;j.cuerpo.raiz.visible=false;j.v.set(0,0,0);
          if(this.activo2===j)this.activo2=this.equipos[this.control2.usuario].find(o=>!o.arquero&&!o.expulsado);
          if(this.activo===j){
            this.activo=this.equipos[this.usuario].find(o=>!o.arquero&&!o.expulsado);
            if(this.fijo)this.fijo=this.activo.i;
          }
        }
        this.ev.emitir('tarjeta',{j,color:expulsar?'roja':'amarilla'});
      }
    }
    if (this.reglasPro && distancia>=0 && distancia<=AREA.largo && Math.abs(lateral)<=AREA.ancho/2) {
      this.reanudar('penal',rival.equipo,rival.ataca*(L/2-this.campo.penal),0,rival.arquero?null:rival);
    } else if(directo)this.ev.emitir('falta',{distancia,lateral});
    else this.reanudar('falta',rival.equipo,lim(rival.p.x,-L/2+1,L/2-1),lim(lateral,-W/2+1,W/2-1),rival);
  }

  iniciarFestejo(equipo, autor) {
    const { largo: L, ancho: W } = this.campo;
    const grupo = this.equipos[equipo].filter(j => !j.expulsado && !j.arquero);
    const autogol = !!autor && autor.equipo !== equipo;
    const cerca = j => j.distA(this.balon.p.x, this.balon.p.z);
    grupo.sort((a,b) => cerca(a)-cerca(b));
    const figura = autor && !autogol && !autor.expulsado ? autor : grupo[0] || this.equipos[equipo][0];
    // Una diagonal hacia la grada, siempre dentro de la cancha. El autor
    // de un autogol permanece con sus compañeros, al otro lado del festejo.
    const lado = figura.p.z < -2 ? -1 : 1;
    const x = lim(figura.p.x + figura.ataca*4, -L/2+4, L/2-4);
    const z = lim(figura.p.z + lado*6, -W/2+2, W/2-2);
    this.festejo = { figura, autor, autogol, x, z };
    this.pared = this.carga = this.control2.carga = null;
    for (const j of this.todos) {
      j.sostiene = j.sprint = false;
      j.quiere.set(0,0,0);
      j.saltoGol = 0;
      j.metaGol = null;
      // Terminar estirada, barrida o golpeo sin volver a disputar el balón.
      if (j.accion) j.accion.resuelto = j.accion.aplicado = true;
    }
    figura.metaGol = { x,z, inicio:.08 };
    let i=0;
    for (const j of grupo) {
      if (j===figura) continue;
      const ang = (i%2 ? 1 : -1) * (.42 + Math.floor(i/2)*.95);
      j.metaGol = { x:x+Math.sin(ang)*1.35, z:z-lado*Math.cos(ang)*1.35, inicio:.16+.05*i };
      i++;
    }
  }

  celebrarGol(dt) {
    const { figura } = this.festejo, t = this.t-this.tGol;
    for (const j of this.todos) {
      if (j.expulsado) continue;
      const meta = j.metaGol;
      j.mira = j===figura ? null : figura.p;
      j.quiere.set(0,0,0);
      if (meta && t > meta.inicio) {
        const dx=meta.x-j.p.x, dz=meta.z-j.p.z, d=Math.hypot(dx,dz);
        // Frenar antes de la reunión para no cruzar al compañero de frente.
        const v=Math.min(j===figura ? 5.2 : 6.1, Math.sqrt(2*JUGADOR.frenado*d), 4*d);
        if (d>.13) j.quiere.set(dx*v/d,0,dz*v/d);
      }
      // Trayectoria balística a tiempo de simulación, independiente de cámara y FPS.
      if (j===figura) {
        const u=lim(t-1.4,0,.6);
        j.saltoGol=.5*G*u*(.6-u);
      }
      this.mover(j,dt);
      if (j.accion) this.acciones(j,dt);
    }
    this.separar();
    this.balon.paso(dt);
  }

  reglas() {
    const { largo: L, ancho: W } = this.campo;
    const b = this.balon;
    if (b.dentroArco && Math.abs(b.p.x) > L / 2 + R) {
      const equipo = b.dentroArco > 0 ? 0 : 1;
      this.marcador[equipo]++;
      this.estado = 'gol'; this.tGol = this.t; this.equipoGol = equipo;
      b.dueno = null; this.receptor = null;
      this.iniciarFestejo(equipo,b.ultimo);
      const enArea=!!this.remateArea && this.remateArea.jugador===b.ultimo && this.t-this.remateArea.t<4;
      const angulo=b.p.y>this.campo.arco.alto*.76 && Math.abs(b.p.z)>this.campo.arco.ancho*.37;
      this.ev.emitir('gol', { equipo, autor: b.ultimo, enArea, angulo, marcador: [...this.marcador], minuto: Math.floor(this.minuto) + 1 });
      return;
    }
    const ultimo = b.ultimo ? b.ultimo.equipo : 0;
    if (Math.abs(b.p.z) > W / 2 + R) {
      this.reanudar('banda', 1 - ultimo, lim(b.p.x, -L / 2 + 1, L / 2 - 1), Math.sign(b.p.z) * (W / 2 - 0.15));
    } else if (Math.abs(b.p.x) > L / 2 + R && !b.dentroArco) {
      const lado = Math.sign(b.p.x), defiende = lado > 0 ? 1 : 0;
      if (ultimo === defiende) this.reanudar('corner', 1 - defiende, lado * (L / 2 - 0.4), Math.sign(b.p.z || 1) * (W / 2 - 0.4));
      else this.reanudar('meta', defiende, lado * (L / 2 - (this.campo === CANCHA11 ? this.campo.meta : 4)), 0);
    }
  }

  // ------------------------------------------------------------ ayudantes
  manejado(j) {
    return !this.autopiloto && !j.arquero && !j.expulsado &&
      ((j===this.activo && j.equipo===this.usuario) || (this.dosLocal && j===this.activo2 && j.equipo===this.control2.usuario));
  }
  rivalMasCerca(j) {
    let m = null, md = Infinity;
    for (const o of this.equipos[1 - j.equipo]) {
      if (o.expulsado) continue;
      const dx=o.p.x-j.p.x, dz=o.p.z-j.p.z, d=dx*dx+dz*dz;
      if (d < md) { md = d; m = o; }
    }
    return { j: m, d: Math.sqrt(md) };
  }
  masCercano(equipo, sinArquero=false) {
    const p = this.balon.p;
    let cerca = null, minimo = Infinity;
    for (const o of this.equipos[equipo]) {
      if (o.expulsado || (sinArquero && o.arquero)) continue;
      const dx=o.p.x-p.x, dz=o.p.z-p.z, d=dx*dx+dz*dz;
      if (d < minimo) { minimo=d; cerca=o; }
    }
    return cerca;
  }
  bloqueo(a, c, equipoRival) {
    let n = 0;
    const dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz || 1;
    for (const o of this.equipos[equipoRival]) {
      if(o.expulsado)continue;
      const t = lim(((o.p.x - a.x) * dx + (o.p.z - a.z) * dz) / l2, 0, 1);
      const ox=a.x + dx*t - o.p.x, oz=a.z + dz*t - o.p.z;
      if (ox*ox + oz*oz < 1.3*1.3) n++;
    }
    return n;
  }

  // En cancha grande, un carril libre ahora puede cerrarse antes de que
  // llegue el pase. Estimar el alcance lateral de cada rival en ese tramo.
  riesgoPase(j,dx,dz,d) {
    let riesgo=0;
    for (const o of this.equipos[1-j.equipo]) {
      if (o.expulsado) continue;
      const x=o.p.x-j.p.x,z=o.p.z-j.p.z;
      const tramo=(x*dx+z*dz)/d;
      if(tramo<=0 || tramo>d) continue;
      const margen=.9+Math.min(5,tramo*.27);
      const lateral=Math.abs(x*dz-z*dx)/d;
      riesgo=Math.max(riesgo,1-lateral/margen);
    }
    return riesgo;
  }
  // dir = dirección pedida (null = la IA elige). desdeArquero permite pases largos hacia atrás.
  mejorCompanero(j, dir, desdeArquero = false) {
    const asistencia = dir && !desdeArquero && this.manejado(j) ? this.asistenciaPase : 'normal';
    if (asistencia === 'manual') return null;
    let mejor = null, ms = -Infinity;
    const norma = dir ? Math.hypot(dir.x, dir.z) : 0;
    const linea = this.reglasPro && this.exento !== j ? this.lineaDefensiva(j.equipo)+.1 : Infinity;
    for (const m of this.equipos[j.equipo]) {
      if (m === j || m.arquero || m.expulsado) continue;
      const adelantado = m.p.x * m.ataca > linea;
      if (adelantado && norma <= .1) continue;
      const dx = m.p.x - j.p.x, dz = m.p.z - j.p.z, d = Math.hypot(dx, dz);
      const maximo = this.campo===CANCHA11 ? (desdeArquero ? 52 : 44) : (desdeArquero ? 45 : 34);
      if (d < (dir ? 1.7 : 4) || d > maximo) continue;
      let s;
      if (dir && norma <= .1) {
        // Sin dirección se favorece una salida cercana, libre y fácil de controlar.
        s = -d / 8 + Math.min(5, this.rivalMasCerca(m).d) * .24
          + dx * j.ataca * .025 - this.bloqueo(j.p,m.p,1-j.equipo) * 1.2;
          // Sin apuntar, devolver la pared si el carril sigue despejado.
          if (this.pared?.apoyo===j && this.pared.corredor===m && d<18 &&
              !this.bloqueo(j.p,m.p,1-j.equipo) && this.rivalMasCerca(m).d>1.4) s+=2.5;
      } else if (dir) {
        const cos = (dx * dir.x + dz * dir.z) / (d * norma);
        const guiada = asistencia === 'guiada';
        if (cos < (guiada ? .18 : .5)) continue;
        s = cos * 5 - d / 35 - this.bloqueo(j.p, m.p, 1 - j.equipo) * (guiada ? 1.3 : .6) - (adelantado ? 1.5 : 0);
      } else {
        const avance = (m.p.x - j.p.x) * j.ataca;
        const libre = Math.min(6, this.rivalMasCerca(m).d);
        if(this.campo===CANCHA11 && !desdeArquero) {
          s=avance*.085+libre*.28-this.riesgoPase(j,dx,dz,d)*2.6
            -d*.03-Math.max(0,d-22)*.09-Math.abs(m.p.z)*.028+aleatorio()*.35;
        } else s = avance * 0.06 + libre * 0.35 - this.bloqueo(j.p, m.p, 1 - j.equipo) * 1.5 - d / 40 + aleatorio() * 0.5;
      }
      if (s > ms) { ms = s; mejor = m; }
    }
    return mejor;
  }

  // ------------------------------------------------------------ dibujo
  // Malla fina para los jugadores cerca de la cámara principal; liviana para el resto.
  detalle(camara, fino) {
    for (const j of this.todos) elegirDetalle(j.cuerpo, camara.position.distanceTo(j.cuerpo.raiz.position), fino);
  }

  actualizarVisual(dt,plano=false) {
    for (const j of this.todos) {
      const c = j.cuerpo;
      c.raiz.visible=!j.expulsado;
      if(j.expulsado)continue;
      c.raiz.position.set(j.p.x, 0, j.p.z);
      c.raiz.rotation.y = j.yaw;
      if(plano)continue;
      animar(c, {
        fase:j.zancada,velocidad:j.v,finta:this.balon.dueno===j?Math.max(0,j.fintaHasta-this.t):0,
        lado:j.pasoFinta?j.pasoFinta.x*Math.cos(j.yaw)-j.pasoFinta.z*Math.sin(j.yaw):0,
        conBalon:this.balon.dueno===j,
        protegiendo:j.protegiendo, pieElegido:this.pieDe(j), dupla:this.talentos?.dupla(j)||false,
        amagoPrevio:j===this.activo&&!this.balon.dueno&&this.amagoHasta>this.t?Math.sin((this.amagoHasta-this.t)*Math.PI/.32):0,
        recepcion:this.balon.dueno===j ? Math.max(0,1-(this.t-j.recibio)/TIEMPO_CONTROL) : 0,
        perdida:Math.max(0,1-(this.t-j.perdio)/.46),
        celebra:this.festejo && this.equipoGol===j.equipo ? this.t-this.tGol : undefined,
        figura:this.festejo?.figura===j, saltoGol:j.saltoGol, dorsal:j.numero,
        lamento:this.festejo && this.equipoGol!==j.equipo ? this.t-this.tGol : undefined,
        dt, vel: Math.hypot(j.v.x, j.v.z), accion: j.accion, arquero: j.arquero, sostiene: j.sostiene,
      });
    }
    const b = this.balon, m = this.balon3d;
    m.position.copy(b.p);
    const w = b.w.length();
    if (w > 0.01) m.quaternion.premultiply(this.giroBalon.setFromAxisAngle(this.ejeBalon.copy(b.w).divideScalar(w), w * dt));
    const a = this.activo;
    this.marca.visible = !!a && this.estado !== 'final' && this.estado !== 'gol';
    if (a) { this.marca.position.set(a.p.x, 0.02, a.p.z); this.marca.rotation.y = a.yaw; }
    const a2=this.activo2;
    this.marca2.visible=!!(this.dosLocal && !this.autopiloto && a2 && this.estado!=='final' && this.estado!=='gol');
    if(this.marca2.visible){this.marca2.position.set(a2.p.x,.02,a2.p.z);this.marca2.rotation.y=a2.yaw}
  }
}

// Marca del jugador que maneja el usuario: un galón en el césped que apunta hacia donde mira.
function crearMarca(escena, color) {
  const s = new THREE.Shape();
  s.moveTo(0, 0.95); s.lineTo(0.42, 0.55); s.lineTo(0.3, 0.45); s.lineTo(0, 0.74); s.lineTo(-0.3, 0.45); s.lineTo(-0.42, 0.55); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, -1);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 2;
  escena.add(m);
  return m;
}


