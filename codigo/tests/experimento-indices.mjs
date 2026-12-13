// Orden de triángulos para mallas opacas indexadas. Procesar una vez por nivel
// antes de compartir el BufferAttribute. Los tres índices de cada cara viajan
// juntos, incluso si hay caras coincidentes, y nunca pasan a otro material.
export function ordenarIndices(indice, grupos, vertices) {
  const salida = indice.slice();
  const pendientes = new Uint32Array(vertices);
  const cabeza = new Int32Array(vertices);
  const anterior = new Int32Array(indice.length);
  const emitido = new Uint8Array(indice.length / 3);
  const sello = new Uint32Array(vertices);
  const pila = new Uint32Array(indice.length);
  const capacidad = 16;
  let limite = 0;

  for (const [inicio, cantidad] of grupos) {
    const fin = inicio + cantidad;
    if (inicio < limite || inicio % 3 || cantidad % 3 || cantidad < 0 || fin > indice.length) {
      throw new RangeError('Grupo de triángulos inválido');
    }
    limite = fin;
    if (!cantidad) continue;

    // Encadenar las esquinas que comparten vértice en el orden de la fuente.
    // Los contadores vuelven a cero al emitir todas las caras del grupo.
    cabeza.fill(-1);
    sello.fill(0);
    for (let i = fin - 1; i >= inicio; i--) {
      const v = indice[i];
      if (v >= vertices) throw new RangeError('Índice de vértice fuera de la malla');
      anterior[i] = cabeza[v];
      cabeza[v] = i;
      pendientes[v]++;
    }

    let turno = capacidad + 1, tope = 0, cursor = inicio, destino = inicio;
    let centro = indice[inicio];
    while (destino < fin) {
      const desde = tope;
      for (let k = cabeza[centro]; k >= 0; k = anterior[k]) {
        const cara = Math.floor(k / 3);
        if (emitido[cara]) continue;
        emitido[cara] = 1;
        for (let i = 3 * cara; i < 3 * cara + 3; i++) {
          const v = indice[i];
          salida[destino++] = v;
          if (--pendientes[v]) pila[tope++] = v;
          if (turno - sello[v] > capacidad) sello[v] = turno++;
        }
      }

      // Preferir el vértice más antiguo que aún permita terminar su abanico
      // antes de salir de la caché. Cada cara puede introducir dos vecinos.
      let mejor = -1;
      centro = -1;
      for (let i = desde; i < tope; i++) {
        const v = pila[i];
        if (!pendientes[v]) continue;
        const edad = turno - sello[v];
        const prioridad = edad + 2 * pendientes[v] <= capacidad ? edad : 0;
        if (prioridad > mejor) { mejor = prioridad; centro = v; }
      }
      // Retomar la frontera anterior o comenzar otra componente desconectada.
      while (centro < 0 && tope) {
        const v = pila[--tope];
        if (pendientes[v]) centro = v;
      }
      while (centro < 0 && cursor < fin) {
        const v = indice[cursor++];
        if (pendientes[v]) centro = v;
      }
    }
  }
  return salida;
}
