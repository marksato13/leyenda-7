/** Ejecutar con node tests/indices.mjs. Cachés simuladas, sin contexto WebGL. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { ordenarIndices } from './experimento-indices.mjs';
import { mallasHorneadas } from '../src/mundo/mallas-horneadas.js';

// Usar el decodificador de producción sin ampliar la API pública del juego.
registerHooks({
  resolve(url, ctx, next) {
    if (url === 'three') return {
      url: new URL('../vendor/three.module.min.js', import.meta.url).href, shortCircuit: true
    };
    return next(url, ctx);
  },
  load(url, ctx, next) {
    const r = next(url, ctx);
    if (!url.endsWith('/mundo/cuerpo.js')) return r;
    return { ...r, source: String(r.source) + '\nexport { leerMalla };' };
  }
});
const { leerMalla } = await import('../src/mundo/cuerpo.js');

if(process.argv.includes('--alternativos')){
  const codificar=d=>Buffer.from(ordenarIndices(leerMalla(d).indice,d.grupos,d.n).buffer).toString('base64');
  await new Promise(fin=>process.stdout.write(JSON.stringify(mallasHorneadas.map(codificar)),fin));
  process.exit(0);
}
// Los índices horneados tienen 16 bits. Un entero de 48 bits representa la
// terna exacta, con su orientación. Ordenar conserva las caras repetidas.
function caras(indice, inicio, cantidad) {
  const claves = new Float64Array(cantidad / 3);
  for (let k = 0, i = inicio; k < claves.length; k++, i += 3) {
    claves[k] = (indice[i] * 65536 + indice[i+1]) * 65536 + indice[i+2];
  }
  return claves.sort();
}

// Una caché nueva por llamada de material. FIFO solo registra inserciones,
// LRU también promueve al primer puesto los vértices recién reutilizados.
function fallos(indice, grupos, capacidad, politica) {
  let total = 0;
  for (const [inicio, cantidad] of grupos) {
    const cache = new Int32Array(capacidad).fill(-1);
    for (let i = inicio; i < inicio + cantidad; i++) {
      const v = indice[i];
      let pos = cache.indexOf(v);
      if (pos < 0) { total++; pos = capacidad - 1; }
      else if (politica === 'FIFO') continue;
      while (pos > 0) { cache[pos] = cache[pos-1]; pos--; }
      cache[0] = v;
    }
  }
  return total;
}

for (const [nivel, datos] of mallasHorneadas.entries()) {
  const malla = leerMalla(datos);
  const { indice, grupos } = malla;
  assert.ok(indice instanceof Uint16Array);
  const original = structuredClone(malla);
  const t = performance.now();
  const orden = ordenarIndices(indice, grupos, datos.n);
  const ms = performance.now() - t;
  assert.notEqual(orden, indice);
  assert.equal(orden.constructor, indice.constructor);
  assert.equal(orden.length, indice.length);
  assert.deepEqual(malla, original);
  assert.deepEqual(orden, ordenarIndices(indice, grupos, datos.n));
  for (const [inicio, cantidad, mat] of grupos) {
    assert.deepEqual(caras(orden, inicio, cantidad), caras(indice, inicio, cantidad),
      'Diferencia de topología en material ' + mat);
  }

  console.log('Nivel', nivel, '·', datos.tri, 'caras intactas ·', ms.toFixed(2), 'ms de preparación');
  for (const politica of ['LRU','FIFO']) for (const capacidad of [16,24,32]) {
    const antes = fallos(indice, grupos, capacidad, politica);
    const despues = fallos(orden, grupos, capacidad, politica);
    console.log(politica, capacidad, antes, '→', despues, '·', (100*(1-despues/antes)).toFixed(1)+' % menos fallos');
    assert.ok(despues < antes, 'Sin mejora de caché en ' + politica + ' ' + capacidad);
  }
}

// Caras repetidas, degeneradas, componentes sueltas y rango sin dibujar.
const prueba = Uint32Array.of(4,1,2, 1,1,1, 4,1,2, 0,3,2, 8,7,6, 7,6,5);
const grupos = [[0,9,0], [9,0,1], [12,6,2]];
const resultado = ordenarIndices(prueba, grupos, 9);
assert.ok(resultado instanceof Uint32Array);
for (const [i,n] of grupos) assert.deepEqual(caras(resultado,i,n),caras(prueba,i,n));
assert.deepEqual(resultado.slice(9,12), prueba.slice(9,12));
assert.throws(() => ordenarIndices(prueba, grupos, 8), RangeError);
assert.throws(() => ordenarIndices(prueba, [[0,4,0]], 9), RangeError);
assert.throws(() => ordenarIndices(prueba, [[0,6,0],[3,3,1]], 9), RangeError);
