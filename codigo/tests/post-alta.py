"""Compara el renderizado de dos HTML locales de LEYENDA 7 en la misma pose.

python tests/post-alta.py ../tmp/referencia-post.html dist/TiroLibre.html

Los FPS miden cuadros de una pose fija, con sincronización al final del bloque.
No incluyen la simulación, el HUD, la presentación en pantalla ni el límite de rAF.
"""
import argparse
import base64
import hashlib
import json
import os
import statistics
import time
from pathlib import Path

import numpy as np
from playwright.sync_api import sync_playwright

SALIDA = Path(__file__).resolve().parents[1] / "docs/evidencias/alta/post-alta.json"
VISTAS = ("tv", "jugador", "arco")
# Unidades de 8 bits. Cada píxel aporta el mayor error de sus tres canales.
LIMITES = {"media": 0.30, "p99": 2, "max": 6}

SEMILLA = """
window.azar7 = n => () => ((n = Math.imul(1664525, n) + 1013904223 | 0) >>> 0) / 4294967296;
Math.random = azar7(12345678);
"""

PREPARAR = """() => {
  const {partido:p, bucle:b, director:d, renderer:r} = LAB;
  if (r.cpu) throw Error('Se requiere WebGL2');
  // Todo ocurre en la misma tarea. Ningún rAF interfiere en la pose o el grano.
  document.querySelector('#partida').click();
  LAB.previa.salir();
  b.pausa = true;
  d.automatico = false;
  p.autopiloto = true;
  for (let i = 0; i < 180; i++) {
    b.avanzar(1/60);
    p.actualizarVisual(1/60);
  }
  if (p.estado !== 'juego' || p.todos.length !== 22 || !(p.reloj > 0))
    throw Error('Se esperaba un 11 contra 11 en juego');

  // Los UUID de Three consumen Math.random antes del ruido de GTAO. Volver
  // a sembrar al entrar en SimplexNoise aísla la prueba del número de buffers.
  const nivel = document.querySelector('#nivel');
  nivel.value = '3';
  const previo = Math.random;
  let ruido = false;
  Math.random = () => {
    if (!new Error().stack.includes('generateNoise')) return previo();
    ruido = true;
    Math.random = azar7(98765432);
    return Math.random();
  };
  try { nivel.dispatchEvent(new Event('change')); }
  finally { Math.random = azar7(2026); }
  if (!ruido || !d.cine || d.mosaico) throw Error('No se pudo fijar el ruido de Alta');
  const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  if (w !== 1280 || h !== 720) throw Error('Resolución inesperada');
  r.info.autoReset = false;
  return {gpu:ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), w, h,
          jugadores:p.todos.length, tiempo:p.t, reloj:p.reloj, formacion:p.formacion};
}"""

MEDIR = """vista => {
  const {partido:p, director:d, renderer:r} = LAB;
  const gl = r.getContext(), info = r.info, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  d.elegir(vista);
  if (d.activa !== vista) throw Error('No existe la cámara ' + vista);
  const cam = d.camaraActiva;
  cam.userData.primera = true;
  d.actualizar(0, {partido:p});
  p.detalle(cam, true);
  function pintar() { info.reset(); d.dibujar(0); }
  const pixel = new Uint8Array(4), imagen = new Uint8Array(w*h*4);
  function sincronizar() {
    gl.finish();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  }
  // Solo contabilizar las reservas de texturas HDR del primer dibujo. No
  // incluyen profundidad, renderbuffers MSAA ni otros gastos del controlador.
  let bytesHDR = 0;
  const storage = gl.texStorage2D, tex = gl.texImage2D;
  gl.texImage2D = function(target,nivel,formato,x,y){
    if (nivel===0 && target===gl.TEXTURE_2D && arguments.length>=9)
      bytesHDR += x*y*(formato===gl.RGBA16F ? 8 : formato===gl.R16F ? 2 : 0);
    return tex.apply(this,arguments);
  };
  gl.texStorage2D = function(target, niveles, formato, x, y) {
    if (niveles === 1 && target === gl.TEXTURE_2D)
      bytesHDR += x*y*(formato === gl.RGBA16F ? 8 : formato === gl.R16F ? 2 : 0);
    return storage.apply(this, arguments);
  };
  try { pintar(); } finally { gl.texStorage2D = storage; gl.texImage2D = tex; }
  const versiones=()=>p.todos.reduce((n,j)=>n+(j.cuerpo.mallas[0].skeleton.boneTexture?.version||0),0);
  const anterior=versiones();
  pintar();
  const actualizacionesPose=versiones()-anterior;
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
  const bloques = [];
  for (let i=0; i<3; i++) {
    const t = performance.now();
    pintar(); pintar();
    sincronizar();
    bloques.push((performance.now()-t)/2);
  }
  const error = gl.getError();
  if (error || gl.isContextLost()) throw Error('Error de WebGL ' + error);
  const pose = [p.t, p.reloj, p.balon3d.matrixWorld.elements, cam.matrixWorld.elements,
                cam.projectionMatrix.elements];
  for (const j of p.todos) j.cuerpo.raiz.traverse(o => {
    if (o.isBone || o === j.cuerpo.raiz) pose.push(o.matrixWorld.elements);
  });
  let bin = '';
  for (let i=0; i<imagen.length; i+=32768)
    bin += String.fromCharCode(...imagen.subarray(i, i+32768));
  return {bloques, actualizacionesPose, llamadas:info.render.calls, triangulos:info.render.triangles,
          texturas:info.memory.textures, geometrias:info.memory.geometries,
          programas:info.programs.length, bytesHDR, pose:JSON.stringify(pose), rgba:btoa(bin)};
}"""


# Una pausa del navegador o un cambio de frecuencia puede sesgar los tiempos
# de dos sesiones consecutivas. Intercalar A/B y B/A después del calentamiento.
BLOQUE = """vista=>{
  const {partido:p, director:d, renderer:r}=LAB;
  if(!LAB.bucle.pausa || !d.cine) throw Error('Se perdió la pausa o Alta');
  d.elegir(vista);
  const cam=d.camaraActiva;
  cam.userData.primera=true;
  d.actualizar(0,{partido:p});
  p.detalle(cam,true);
  const gl=r.getContext(), pixel=new Uint8Array(4);
  function esperar(){
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(gl.isContextLost() || gl.getError())throw Error('Fallo de WebGL');
  }
  d.dibujar(0); esperar();
  const inicio=performance.now();
  for(let i=0;i<4;i++)d.dibujar(0);
  esperar();
  return (performance.now()-inicio)/4;
}"""


def intercalar(paginas):
    resultado = {}
    for vista in VISTAS:
        tiempos = [[], []]
        for i in range(8):
            for k in (i % 2, 1 - i % 2):
                pagina, errores = paginas[k]
                tiempos[k].append(round(pagina.evaluate(BLOQUE, vista), 3))
                if errores:
                    raise AssertionError(errores[:3])
        medianas = [round(statistics.median(v), 3) for v in tiempos]
        resultado[vista] = dict(ms=tiempos, medianas=medianas)
        print('Alternado', vista, medianas, 'ms', flush=True)
    return resultado


def medir(browser, archivo, paginas=None):
    pagina = browser.new_page(offline=True, viewport={"width": 1280, "height": 720},
                              device_scale_factor=1)
    errores = []
    pagina.on("pageerror", lambda e: errores.append(str(e)[:300]))
    pagina.on("console", lambda m: errores.append(m.text[:300]) if m.type == "error" else None)
    pagina.on("request", lambda r: errores.append(r.url[:120]) if r.url.startswith("http") else None)
    pagina.add_init_script(SEMILLA)
    imagenes = {}
    try:
        pagina.goto(archivo.as_uri() + "?formacion=433&minutos=6#3d")
        pagina.wait_for_function("!!window.LAB", timeout=15000)
        datos = dict(escena=pagina.evaluate(PREPARAR), archivo=archivo.name,
                     sha256=hashlib.sha256(archivo.read_bytes()).hexdigest(), vistas={})
        for vista in VISTAS:
            m = pagina.evaluate(MEDIR, vista)
            rgb = np.frombuffer(base64.b64decode(m.pop("rgba")), dtype=np.uint8).reshape(-1, 4)[:, :3]
            if rgb.shape[0] != 1280*720 or np.ptp(rgb) < 50:
                raise AssertionError(f"Imagen vacía o incompleta en {archivo.name}, {vista}")
            imagenes[vista] = rgb
            m["pose"] = hashlib.sha256(m["pose"].encode()).hexdigest()
            m["ms"] = round(statistics.median(m["bloques"]), 3)
            m["fps_bloque"] = round(1000/m["ms"], 2)
            datos["vistas"][vista] = m
            print(archivo.name, vista, m["llamadas"], "llamadas", m["ms"], "ms/cuadro", flush=True)
        datos["texturas_HDR_MiB"] = round(sum(m["bytesHDR"] for m in datos["vistas"].values())/2**20, 3)
        if errores:
            raise AssertionError(errores[:3])
        return datos, imagenes
    finally:
        if paginas is None:
            pagina.close()
        else:
            paginas.append((pagina, errores))


def comparar(a, b):
    error = np.abs(a.astype(np.int16) - b).max(axis=1)
    hist = np.bincount(error).cumsum()
    return {"media": round(float(error.mean()), 6),
            "p99": int(hist.searchsorted(error.size*0.99)), "max": int(error.max()),
            "pixeles_distintos": int(np.count_nonzero(error))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("referencia", type=Path)
    parser.add_argument("candidato", type=Path)
    parser.add_argument("--salida", type=Path, default=SALIDA)
    parser.add_argument("--alternar", action="store_true", help="Medir ocho pares de bloques por cámara")
    args = parser.parse_args()
    inicio = time.perf_counter()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome" if os.name == "nt" else None,
                                     args=["--use-angle=d3d11"] if os.name == "nt" else [])
        try:
            version = browser.version
            paginas = [] if args.alternar else None
            a, ref = medir(browser, args.referencia.resolve(strict=True), paginas)
            b, nuevo = medir(browser, args.candidato.resolve(strict=True), paginas)
            alternado = intercalar(paginas) if args.alternar else None
        finally:
            browser.close()
    if a["escena"] != b["escena"]:
        raise AssertionError((a["escena"], b["escena"]))
    cambios = {}
    for vista in VISTAS:
        x, y = a["vistas"][vista], b["vistas"][vista]
        if x["pose"] != y["pose"]:
            raise AssertionError(f"Pose o cámara diferente en {vista}")
        dif = comparar(ref[vista], nuevo[vista])
        dif["llamadas"] = y["llamadas"] - x["llamadas"]
        dif["texturas"] = y["texturas"] - x["texturas"]
        dif["ms_porcentaje"] = round(100*(y["ms"]/x["ms"]-1), 2)
        cambios[vista] = dif
        print(vista, dif)
    ahorro = round(a["texturas_HDR_MiB"] - b["texturas_HDR_MiB"], 3)
    informe = dict(chrome=version, referencia=a, candidato=b, diferencias=cambios,
                   limites=LIMITES, ahorro_texturas_HDR_MiB=ahorro,
                   segundos=round(time.perf_counter()-inicio, 2))
    if alternado:
        informe['alternado'] = alternado
    args.salida.parent.mkdir(parents=True, exist_ok=True)
    args.salida.write_text(json.dumps(informe, ensure_ascii=False, indent=2), "utf-8")
    print("Ahorro de reservas HDR", ahorro, "MiB en", informe["segundos"], "s")
    for vista, dif in cambios.items():
        if any(dif[k] > limite for k, limite in LIMITES.items()):
            raise AssertionError(f"Diferencia visual en {vista}, {dif}")


if __name__ == "__main__":
    main()
