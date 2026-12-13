// config.js — Todo lo que se puede cambiar sin tocar el motor.
// Medidas en metros, tiempos en segundos, velocidades en m/s.

// Cancha de fútbol 7. El eje X va de arco a arco; el eje Z, de banda a banda.
export const CAMPO = { largo: 64, ancho: 40 };
export const ARCO = { ancho: 6, alto: 2, fondo: 1.4, poste: 0.06 };
export const AREA = { largo: 9, ancho: 24 };

// Cada partido conserva sus propias medidas. Cambiar de formación nunca
// modifica los patrones de calibración del Estudio ni los retos de Barrio.
export const CANCHA7 = Object.freeze({
  ...CAMPO, arco: ARCO, area: AREA, penal: 8, circulo: 6, meta: 3,
});
export const CANCHA11 = Object.freeze({
  largo: 105, ancho: 68, penal: 11, circulo: 9.15, meta: 5.5,
  arco: Object.freeze({ ancho: 7.32, alto: 2.44, fondo: 2, poste: .06 }),
  area: Object.freeze({ largo: 16.5, ancho: 40.32 }),
});

export const BALON = {
  radio: 0.11,
  arrastre: 0.0133,   // resistencia del aire: 0,5·ρ·Cd·A / m
  magnus: 0.0058,     // efecto: 0,5·ρ·A·r / m
  rebote: 0.58,       // cuánto rebota en el césped (0 = nada, 1 = todo)
  rodadura: 0.75,     // frenado del césped cuando rueda, m/s²
};

export const JUGADOR = {
  velocidad: 6.2,
  sprint: 8.0,
  aceleracion: 13,
  frenado: 18,
  giro: 11,            // rad/s
  alcancePie: 0.62,    // distancia a la que controla el balón
};

// Cuánto dura el partido en minutos REALES (el reloj muestra 90:00).
export const DURACION_MIN = 6;

export const EQUIPOS = [
  { nombre: 'Perú', corto: 'PER', camiseta: '#c31736', detalle: '#ffffff', short: '#f4f6f8', medias: '#c31736', botas: '#16181d',
    arquero: { camiseta: '#2fa36b', short: '#14402c', medias: '#2fa36b' } },
  { nombre: 'Chile', corto: 'CHI', camiseta: '#163e72', detalle: '#ecf9ff', short: '#112442', medias: '#163e72', botas: '#f2f2f2',
    arquero: { camiseta: '#d9c62b', short: '#33300f', medias: '#d9c62b' } },
];

// Formación 1-2-3-1. x = 0 en el arco propio, 1 en el arco rival; z = 0 a 1 de banda a banda.
export const FORMACION = [
  { rol: 'ARQ', x: 0.02, z: 0.5 },
  { rol: 'DEF', x: 0.20, z: 0.28 },
  { rol: 'DEF', x: 0.20, z: 0.72 },
  { rol: 'MED', x: 0.40, z: 0.18 },
  { rol: 'MED', x: 0.38, z: 0.50 },
  { rol: 'MED', x: 0.40, z: 0.82 },
  { rol: 'DEL', x: 0.60, z: 0.50 },
];

// Vallas publicitarias: texto o imágenes locales indicadas en el README.
// Rubro «vallas con logos»: cambia esta lista por tus patrocinadores.
export const PATROCINADORES = [
  'PERÚ', 'COPA DEL PACÍFICO', 'FÚTBOL 7', 'MARK · LIMA', 'LEYENDA 7',
];

// Las variantes de relato tienen nombre estable. Se mantienen separadas del lote numerado.
export const RELATOS = {};
// El exportador integra las locuciones por evento. Los goles y cierres dependen del marcador.
// Archivos opcionales en audio/ y logos/ según el README.
export const NARRADOR = {
  inicio: [], gol: [], pase: [], quite: [], falta: [], minuto: [], lluvia: [], tiro: [], atajada: [], poste: [], salida: [], final: [],
};
