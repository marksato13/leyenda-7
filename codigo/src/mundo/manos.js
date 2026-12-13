import { BRAZO } from './anatomia.js';

// Medidas locales en mm desde la muñeca. X sale por el dorso, Z hacia el
// pulgar y D prolonga el antebrazo. La piel y los guantes usan el mismo hueso.
const sen = Math.sin(BRAZO.abre), cos = Math.cos(BRAZO.abre);
const largo = BRAZO.humero + BRAZO.antebrazo;
const potencia = (v,p) => Math.sign(v)*Math.abs(v)**p;

export function manos(b) {
  const {guantes, lejos} = b;
  const giro = guantes ? -.32 : .39;
  const c = Math.cos(giro), s = Math.sin(giro);
  for (const lado of [1,-1]) {
    const hueso = lado > 0 ? 'codoI' : 'codoD';
    function punto(x,z,d,zona,luz,u=0) {
      const a = (x*c-z*s)*.001, h = largo+d*.001;
      return b.vert(lado*(BRAZO.hombro+h*sen+a*cos), BRAZO.altoHombro-h*cos+a*sen,
        (x*s+z*c)*.001,zona,luz,hueso,u*.075,d*.001);
    }
    function cara(i,j,k) {
      if (lado>0) b.tri(i,j,k);
      else b.tri(i,k,j);
    }
    // Anillos cerrados con tapas compartidas. Se invierte el orden al reflejar la mano.
    function volumen(perfil,n,superficie) {
      let anterior;
      for (let j=0;j<perfil.length;j++) {
        const fila = perfil[j], actual = [];
        for (let i=0;i<n;i++) {
          const t = i*2*Math.PI/n;
          actual.push(superficie(fila,Math.cos(t),Math.sin(t),i/n,j));
        }
        if (anterior) {
          for (let i=0;i<n;i++) {
            const k=(i+1)%n;
            cara(anterior[i],anterior[k],actual[i]);
            cara(anterior[k],actual[k],actual[i]);
          }
        }
        if (!j || j===perfil.length-1) {
          const centro = punto(fila[0],fila[1],fila[2],fila[5]||'MANO',.86);
          for (let i=0;i<n;i++) {
            const k=(i+1)%n;
            if (j) cara(centro,actual[i],actual[k]);
            else cara(centro,actual[k],actual[i]);
          }
        }
        anterior=actual;
      }
    }

    // Centro X, Z, D, semiespesor y semiancho. El cierre de la muñequera
    // sobresale por ambos extremos y queda solapado con el antebrazo.
    const muneca = guantes ? [
      [0,0,-29,22,22,'SUELA'], [0,0,-24,29,30,'SUELA'],
      [0,0,-20,30,31,'SUELA'], [0,0,-18,30,31], [0,0,-15,30,31],
      [0,0,-13,30,31,'SUELA'], [0,0,4,30,32,'SUELA'],
      [0,0,7,30,32,'SUELA'], [0,0,10,27,31], [0,0,14,26,33]
    ] : [[0,0,-27,22,22],[0,0,-14,24.8,25],[0,0,-4,23,26],[0,0,7,21,28]];
    const palma = [
      [-1,2,21,20,32],[-2,3,38,19,37],[-1,2,54,16.5,40],
      [0,1,69,15,41],[0,1,80,15,41],[0,1,88,13.8,40],[0,1,95,10,37]
    ];
    const perfil = lejos ? [muneca[0],muneca[1],muneca.at(-2),muneca.at(-1),
      palma[1],palma[3],palma[5],palma[6]] : [...muneca,...palma];
    volumen(perfil,lejos?8:16,([x,z,d,a,r,zona],co,si,u)=>{
      const ancho = d>=21 && guantes ? 1.2 : 1;
      const exponente = d<14 ? 1 : .75;
      const lateral = potencia(si,exponente);
      const base = potencia(co,exponente);
      // Eminencia del pulgar y curva descendente hacia el meñique.
      const thenar = Math.max(0,-co*si)*Math.max(0,1-Math.abs(d-36)/34);
      const nudillo = Math.max(0,co)*Math.max(0,1-Math.abs(d-80)/18);
      const relieve = nudillo*(1.3-1.5*Math.cos(Math.PI*lateral*4));
      const caida = Math.max(0,d-65)/30*(Math.max(0,-si)*9+si*si*2);
      let luz = .96-.09*Math.abs(si)-.15*Math.max(0,(d-83)/12);
      if (guantes && d>=21 && co>.2) {
        if (d===38 || (d===54 && Math.abs(si)>.45)) zona='SUELA';
        if (d===69 && Math.abs(si)<.5) zona='DET';
        luz+=.09;
      }
      return punto(x+ancho*a*base-thenar*7+relieve,z+ancho*r*lateral,d-caida,zona||'MANO',luz,u);
    });

    // La sección de cada falange es perpendicular a su trayectoria. De
    // este modo conserva el espesor aun al curvarse sobre la palma.
    function dedo(filas,pulgar) {
      const ruta = lejos ? [filas[0],filas[3],filas[6],filas[9],filas[11],filas[12]] : filas;
      volumen(ruta,lejos?5:12,([x,z,d,radio,t],co,si,u,i)=>{
        const p = ruta[Math.max(0,i-1)], q = ruta[Math.min(i+1,ruta.length-1)];
        const dx=q[0]-p[0], dz=q[1]-p[1], dd=q[2]-p[2];
        const h=Math.hypot(dx,dd), l=Math.hypot(h,dz);
        const dorso = pulgar ? .57*co+.82*si : co;
        let zona='MANO', luz=.98-.12*Math.abs(si)-.21*Math.max(0,1-t/.23);
        if (guantes) {
          if (dorso>.1 && ((t>=.43 && t<.48)||(t>=.73 && t<.78))) zona='SUELA';
          if (dorso>0 && t>.8) zona='DET';
          if (dorso<-.52) zona='#edf2ea';
          if (dorso>.5) radio+=1.2*Math.max(0,1-Math.abs(t-.32)/.45);
        } else if (dorso>.74 && t>=.8 && t<=.98) {
          // El brillo de la uña conserva el tono de piel de cada jugador.
          luz*=t<.85 ? .81 : 1.30;
          radio+=t<.85 ? 0 : .32;
        } else if (dorso<-.5 && (t===.48 || t===.78)) luz*=.82;
        const a=radio*co, bZ=radio*si*.94;
        return punto(x+a*dd/h-bZ*dx*dz/(h*l),z+bZ*h/l,
          d-a*dx/h-bZ*dd*dz/(h*l),zona,luz,u);
      });
    }

    // Meñique a índice. Los nudillos y la flexión de ambas articulaciones
    // progresan hacia el borde cubital. El arquero recibe con la mano abierta.
    const falanges = [[0,1.03],[.14,1.04],[.25,.97],[.38,.92],[.44,.99],
      [.48,1],[.54,.91],[.67,.83],[.74,.89],[.78,.86],[.81,.8],[.92,.76],[.99,.34]];
    for (const [z,raiz,longitud,r,flexion] of [
      [-29,71,72,9,1.14],[-10,78,88,10,1.08],[10,81,96,10.3,.96],[30,78,90,10,.77]
    ]) {
      dedo(falanges.map(([t,k])=>{
        const curva = guantes ? .36 : flexion;
        const x = 1-curva*(3*t+20*t*t+13*t*t*t);
        const abanico = guantes ? 1.18+.54*t : 1+.18*t;
        const d = raiz+longitud*(t-.12*curva*t*t*t);
        return [x,z*abanico,d,(r+(guantes?2.6:0))*k,t];
      }),false);
    }
    const pulgar = [
      [-6,19,21,15],[-10,26,31,15.5],[-14,32,40,14],[-17,39,48,12],
      [-18,44,54,12.5],[-19,47,58,12],[-20,50,63,11],
      [-21,54,71,10],[-22,56,76,10.4],[-23,57,80,10.2],
      [-24,58,83,9.5],[-26,59,91,9],[-27,59,96,4.3]
    ];
    dedo(pulgar.map(([x,z,d,r],i)=>[x,z*(guantes?1.28:1),d,r+(guantes?2.8:0),falanges[i][0]]),true);
  }
}
