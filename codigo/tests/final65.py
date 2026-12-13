"""Prueba local o pública de Final 1994. Requiere Chrome y Playwright."""
from pathlib import Path
from array import array
import shutil
import json
import subprocess
import sys
from playwright.sync_api import sync_playwright


def comprobar_video(ruta, cuadro_a_cuadro):
    assert ruta.stat().st_size > 1000
    if not shutil.which('ffprobe') or not shutil.which('ffmpeg'):
        print('FFmpeg no disponible. Se omite el análisis del WebM.')
        return
    tipos = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type',
        '-of', 'csv=p=0', str(ruta)
    ], text=True)
    assert sorted(tipos.split()) == ['audio', 'video'], tipos
    pts=subprocess.check_output([
        'ffprobe','-v','error','-select_streams','v:0','-show_entries','packet=pts_time',
        '-of','json',str(ruta)
    ],text=True)
    tiempos=[float(p['pts_time']) for p in json.loads(pts)['packets']]
    salto=max(b-a for a,b in zip(tiempos,tiempos[1:]))
    print('Video ·',len(tiempos),'cuadros · intervalo máximo',round(salto,3),'s',flush=True)
    assert tiempos[-1]>=9.9 and salto<.65, 'El video omitió parte de la jugada'
    if cuadro_a_cuadro:
        assert len(tiempos)==248 and all(abs(t-i/24)<.00051 for i,t in enumerate(tiempos)), \
            'La final a 24 FPS debe conservar los 248 cuadros en sus instantes originales'
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(ruta),'-map','0:v','-f','null','-'],check=True)
    pcm = array('h', subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(ruta), '-vn', '-af', 'aresample=async=1:first_pts=0', '-ar', '8000',
        '-ac', '1', '-f', 's16le', 'pipe:1'
    ]))
    # La pista grabada debe conservar ambas frases y el silencio que las separa.
    bloques = [max(map(abs, pcm[i:i+800])) for i in range(0, len(pcm), 800)]
    activos = [i for i, pico in enumerate(bloques) if pico > 500]
    assert activos, 'WebM sin voz'
    hueco = max(zip(activos, activos[1:]), key=lambda p: p[1] - p[0])
    assert hueco[0]-activos[0] >= 21 and activos[-1]-hueco[1] >= 21, activos
    assert hueco[1]-hueco[0] >= 12 and activos[-1] < len(bloques)-1, activos
    print('WebM con video, presentación y grito separados y completos')


def sin_video(panel):
    assert not panel.locator('a').is_visible()
    assert panel.locator('a').get_attribute('href') is None
    assert not panel.locator('#red65').is_visible()


root = Path(__file__).resolve().parents[1]
local = root / 'dist/Leyenda7.html'
if not local.is_file():
    local = root.parent / 'index.html'
url = sys.argv[1] if len(sys.argv)>1 and not sys.argv[1].startswith('--') else local.as_uri()+'#final'
with sync_playwright() as driver:
    browser = driver.chromium.launch(channel='chrome', args=['--use-angle=d3d11','--enable-unsafe-swiftshader'])
    page = browser.new_page(offline=url.startswith('file:'))
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)[:180]))
    page.set_default_timeout(60000)
    page.goto(url, wait_until='domcontentloaded')
    if not page.locator('#final65').is_visible():
        page.click('#reto65')
    panel = page.locator('#final65')
    assert panel.locator('canvas').evaluate('c => [c.width,c.height]') == [1280,720]
    for selector in panel.locator('select').all():
        selector.select_option(index=0)
    page.click('#tirar65')
    with page.expect_download(timeout=120000) as event:
        panel.locator('a').click(timeout=120000)
    assert event.value.suggested_filename == 'Gol-Benchips.webm'
    assert panel.locator('#red65').is_visible()
    if '--guardar' in sys.argv:
        event.value.save_as(sys.argv[sys.argv.index('--guardar')+1])
    cuadro_a_cuadro=page.evaluate("""async () => {
        if (!window.VideoEncoder || !window.AudioEncoder || !window.VideoFrame || !window.AudioData) return false;
        const v=await VideoEncoder.isConfigSupported({codec:'vp8',width:1280,height:720,bitrate:5600000,
            framerate:24,hardwareAcceleration:'prefer-software',latencyMode:'quality'});
        const a=await AudioEncoder.isConfigSupported({codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:96000});
        return v.supported && a.supported;
    }""")
    comprobar_video(event.value.path(), cuadro_a_cuadro)
    dimensiones=panel.locator('a').evaluate("""a=>new Promise((resolve,reject)=>{
        const v=document.createElement('video');
        v.onloadeddata=()=>resolve([v.videoWidth,v.videoHeight]);
        v.onerror=()=>reject(Error('Chrome no pudo reproducir el video'));
        v.src=a.href;
    })""")
    assert dimensiones==[1280,720]
    page.click('#hist65')
    sin_video(panel)
    page.wait_for_function("document.querySelector('#final65 output').textContent.includes('Fin de la recreación')")
    sin_video(panel)
    # Las atajadas tienen voz. No se debe iniciar una captura para descartarla.
    page.evaluate("""() => {
      window.grabaciones65=0;
      window.MediaRecorder=class {constructor(){window.grabaciones65++;throw Error("Captura de una atajada")}};
      window.voces65=[];
      const iniciar=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(!this.loop && this.buffer?.duration>.35) voces65.push(this.buffer.duration);
        return iniciar.apply(this,args);
      };
    }""")
    panel.locator('select').first.select_option('0')
    for intento in (1, 2):
        if intento==2:
            page.evaluate("window.MediaRecorder=undefined")
        page.click('#tirar65')
        page.wait_for_function("!document.querySelector('#tirar65').disabled")
        assert 'lo detuvo' in panel.locator('output').inner_text()
        sin_video(panel)
        assert page.evaluate("grabaciones65")==0
        voces = page.evaluate('voces65')
        assert len(voces) == intento*2, voces
    page.click('#tirar65')
    page.wait_for_function('voces65.length>4')
    page.click('#cerrar65')
    assert not panel.is_visible()
    page.wait_for_function('!!window.LAB')
    page.click('#reto65')
    page.wait_for_function("!document.querySelector('#tirar65').disabled")
    sin_video(panel)
    page.click('#cerrar65')
    assert not errors, errors
    browser.close()
    print('OK · 1280×720, penal, descarga, recreación, dos atajadas sin grabador y cancelación')
