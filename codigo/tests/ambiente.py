"""Prueba aislada del mezclador y las capturas. Ejecutar desde la raíz del proyecto."""
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = Path.cwd()
html = """<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>
<canvas width=960 height=540></canvas>
<script type="module">
import * as THREE from 'three';
import {crearClima} from '/src/mundo/clima.js';
import {conectarNarrador} from '/src/juego/narrador.js';
import {crearEventos} from '/src/motor/eventos.js';
const escena = new THREE.Scene(), sol = new THREE.DirectionalLight();
escena.fog = new THREE.Fog('#ffffff',10,100);
const piso = new THREE.Mesh(new THREE.PlaneGeometry(10,10),new THREE.MeshStandardMaterial({normalMap:new THREE.Texture()}));
piso.receiveShadow = true; escena.add(piso);
const renderer = {domElement:document.querySelector('canvas')};
const partido = {balon:{},textoReloj:'30:40',marcador:[1,0]};
const eventos = crearEventos();
conectarNarrador(eventos);
const actualizar = crearClima({partido,escena,renderer,sol,eventos});
const ctx=renderer.domElement.getContext('2d');
function dibujar(){
  ctx.fillStyle='#287c52';ctx.fillRect(0,0,960,540);
  ctx.fillStyle='white';ctx.fillRect(performance.now()/4%960,100,30,30);
  actualizar(1/60); requestAnimationFrame(dibujar);
}
dibujar();
Object.assign(window,{eventos,partido,piso});
</script>"""
def responder(route):
    ruta = route.request.url.removeprefix('https://prueba.invalid/')
    if not ruta:
        route.fulfill(body=html,content_type='text/html')
    elif ruta.startswith(('vendor/','src/')) and ruta.endswith('.js') and (BASE/ruta).resolve().is_relative_to(BASE):
        route.fulfill(path=BASE/ruta,content_type='application/javascript')
    else:
        route.abort()

with sync_playwright() as w:
    shells=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b = w.chromium.launch(executable_path=str(shells[-1]) if shells else None)
    p = b.new_page()
    errores = []
    p.on('pageerror', lambda e: errores.append(str(e)))
    p.route('**/*', responder)
    p.goto('https://prueba.invalid/')
    p.locator('#ambiente select').select_option('Lluvia')
    p.wait_for_function('piso.material.roughness < .38 && partido.balon.humedad === 1')
    p.locator('#ambiente select').select_option('Despejado')
    p.wait_for_function('piso.material.roughness > .9 && partido.balon.humedad === 0')
    p.get_by_text('Silenciar').click()
    p.get_by_text('Activar audio').click()
    p.get_by_text('Grabar WebM').click()
    for evento in ['inicio','pase','tiro','gol']:
        p.evaluate('k=>eventos.emitir(k)',evento)
        p.wait_for_timeout(450)
    with p.expect_download() as d:
        p.get_by_text('Guardar').click()
    resultado = Path('tests/ambiente.webm')
    d.value.save_as(resultado)
    with p.expect_download() as d:
        p.get_by_text('Foto PNG').click()
    d.value.save_as('tests/ambiente.png')
    assert not errores, errores
    b.close()
info = subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height',str(resultado)],text=True)
print(info)
assert 'opus' in info and 'vp8' in info and 'width=1280' in info
nivel = subprocess.run(['ffmpeg','-i',str(resultado),'-af','volumedetect','-f','null','-'],capture_output=True,text=True).stderr
for linea in nivel.splitlines():
    if 'max_volume:' in linea:
        print(linea)
        assert float(linea.split()[-2]) > -50
        break
else:
    raise AssertionError('No se pudo medir el audio.')

