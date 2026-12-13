let estado = 2026;
export function sembrar(semilla = 2026) { estado = semilla >>> 0; }
export function aleatorio() {
  estado = (Math.imul(1664525, estado) + 1013904223) >>> 0;
  return estado / 4294967296;
}
