"""Chromium móvil sin red. python tests/movil-ciclo.py [archivo.html] [--relatos 24]"""
import argparse, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('archivo',nargs='?',type=Path,default=root/'dist/TiroLibre.html')
parser.add_argument('--relatos',type=int,default=0)
args=parser.parse_args()
errores=[]
with sync_playwright() as w:
    shell=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium-*/**/chrome.exe'))
    browser=w.chromium.launch(executable_path=str(shell[-1]) if shell else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
    p=browser.new_context(viewport={'width':390,'height':844},offline=True,has_touch=True,is_mobile=True).new_page()
    p.on('pageerror',lambda e:errores.append(str(e)[:140]))
    p.on('request',lambda r:errores.append(r.url[:110]) if r.url.startswith('http') else None)
    p.add_init_script("""window.escucha={cambios:[],cargados:new Set(),inicios:0,tiros:0}
    document.addEventListener('visibilitychange',()=>escucha.cambios.push(document.visibilityState))
    const dec=BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData=async function(...args){
      const buffer=await dec.apply(this,args);escucha.cargados.add(buffer);return buffer
    };
    const iniciar=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(escucha.cargados.has(this.buffer))escucha.inicios++;
      return iniciar.apply(this,args)
    }""")
    p.goto(args.archivo.resolve().as_uri(),wait_until='networkidle',timeout=90000)
    p.wait_for_function('!!window.LAB',timeout=90000)
    p.set_default_timeout(100000)
    p.evaluate("""()=>{const tirar=LAB.partido.tirar;
        LAB.partido.tirar=function(...args){if(args[0]===this.activo)escucha.tiros++;return tirar.apply(this,args)}}""")
    cdp=p.context.new_cdp_session(p)
    def dedos(tipo,*puntos):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+tipo,touchPoints=list(puntos)))
    def punto(sel,n=1,dx=.5):
        r=p.locator(sel).bounding_box()
        assert r,sel
        return {'id':n,'x':round(r['x']+r['width']*dx),'y':round(r['y']+r['height']*.5)}
    def correr_y_cargar():
        centro=punto('.palanca')
        carrera=punto('.palanca',dx=.97)
        dedos('Start',centro)
        dedos('Move',carrera)
        dedos('Start',carrera,punto('[data-key=KeyK]',2))
        p.wait_for_function("LAB.entrada.eje().x>.8 && LAB.entrada.mantiene('sprint') && LAB.entrada.mantiene('tiro')")
    def neutral():
        p.wait_for_function("""Math.hypot(...Object.values(LAB.entrada.eje()))===0 &&
          !LAB.entrada.mantiene('tiro') && !LAB.entrada.mantiene('sprint') &&
          !LAB.entrada.solto('tiro') && !LAB.partido.mando.tiroSuelta &&
          LAB.partido.carga===null && !document.querySelector('.corre,.pulso')""")
        assert p.evaluate('escucha.tiros')==0
    p.tap('#partida')
    if args.relatos:
        p.wait_for_function('n=>escucha.cargados.size===n && escucha.inicios>0',arg=args.relatos,timeout=60000)
        print('Audio integrado, pistas decodificadas y relato iniciado',args.relatos)
    p.wait_for_function("LAB.partido.estado==='juego'")
    correr_y_cargar()
    p.set_viewport_size({'width':844,'height':390})
    neutral()
    dedos('End')
    neutral()
    print('Giro con dos dedos en pantalla. Sin remate involuntario.')
    correr_y_cargar()
    cdp.send('Emulation.setFocusEmulationEnabled',{'enabled':False})
    otra=p.context.new_page()
    otra.bring_to_front()
    sintetico=not p.evaluate('document.hidden')
    if sintetico:
        # El modo sin ventana puede mantener visibles las pestañas en segundo plano.
        p.evaluate("""()=>{for(const [k,v] of [['hidden',true],['visibilityState','hidden']])
          Object.defineProperty(document,k,{configurable:true,value:v});
          document.dispatchEvent(new Event('visibilitychange'))}""")
    time.sleep(.25)
    p.bring_to_front()
    otra.close()
    if sintetico:
        p.evaluate("""()=>{delete document.hidden; delete document.visibilityState;
          document.dispatchEvent(new Event('visibilitychange'))}""")
    print('Visibilidad','simulada' if sintetico else 'nativa',p.evaluate('escucha.cambios'))
    p.wait_for_function("escucha.cambios.includes('hidden') && !document.hidden && LAB.bucle.pausa")
    reloj=p.evaluate('LAB.partido.reloj')
    dedos('End')
    neutral()
    for alto in [320,240,220]:
        p.set_viewport_size({'width':568,'height':alto})
        p.wait_for_timeout(250)
        assert p.evaluate('LAB.partido.reloj')==reloj
        bordes=p.evaluate("Array.from(document.querySelectorAll('#descanso strong,#descanso button'),b=>{const r=b.getBoundingClientRect();return [r.top,r.bottom]})")
        print('Título y botones de pausa en horizontal',alto,bordes)
        assert all(0<=x<y<=alto for x,y in bordes)
    p.tap('#manoT')
    p.tap('#seguirT')
    p.wait_for_function('!LAB.bucle.pausa && LAB.partido.reloj>'+str(reloj))
    assert punto('.palanca')['x']>284
    neutral()
    print('Segundo plano, pausa automática, reloj detenido y retorno con mando invertido.')
    p.tap('#inicio')
    p.tap('#partida')
    p.wait_for_function("LAB.partido.estado==='juego' && LAB.partido.balon.dueno===LAB.partido.activo")
    dedos('Start',punto('[data-key=KeyK]'))
    p.wait_for_function('LAB.partido.carga>.08')
    dedos('End')
    p.wait_for_function('escucha.tiros===1')
    p.wait_for_timeout(300)
    assert p.evaluate("escucha.tiros===1 && LAB.partido.carga===null && !LAB.entrada.mantiene('tiro')")
    assert not errores,errores
    print('Remate cargado tras reiniciar y una única acción al soltar. Sin peticiones HTTP ni errores de página.')
    browser.close()
