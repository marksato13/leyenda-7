"""Prueba de la vista 2D desde disco. Requiere Playwright y la exportación actual."""
from pathlib import Path
import json,hashlib,sys
from playwright.sync_api import sync_playwright

raiz=Path(__file__).resolve().parents[1]
archivo=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else raiz/'dist/TiroLibre.html'
salida=raiz/'docs/evidencias/dos-d'
salida.mkdir(parents=True,exist_ok=True)
url=archivo.as_uri()+'#2d'
resultados=[]
with sync_playwright() as w:
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(exe[-1]) if exe else None,args=['--use-angle=d3d11','--mute-audio'])
    for nombre,ancho,alto,tactil in [('escritorio',1366,768,False),('vertical',390,844,True),('horizontal',844,390,True)]:
        p=b.new_page(offline=True,viewport={'width':ancho,'height':alto},has_touch=tactil)
        problemas=[]
        p.set_default_timeout(100000)
        p.on('pageerror',lambda e:problemas.append(str(e)[:190]))
        p.on('request',lambda r:problemas.append(r.url[:110]) if r.url.startswith('http') else None)
        p.goto(url,wait_until='load')
        p.wait_for_function('!!window.LAB')
        assert p.evaluate('LAB.renderer.cpu && !!LAB.renderer.domElement.getContext("2d")')
        tocar=p.tap if tactil else p.click
        def foto(escena):
            p.wait_for_timeout(120)
            assert not problemas,problemas
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.screenshot(path=str(salida/f'{nombre}-{escena}.jpg'),quality=94,timeout=90000)
        tocar('#partida')
        p.wait_for_function('LAB.previa.activa')
        foto('previa')
        assert p.evaluate('LAB.partido.reloj===0')
        if p.evaluate('LAB.previa.activa'):tocar('#pre7 button')
        p.wait_for_function("!LAB.previa.activa && LAB.partido.estado==='juego'")
        p.wait_for_timeout(450)
        foto('partido')
        vertical=alto>ancho
        assert p.evaluate('LAB.renderer.vertical')==vertical
        axes=p.evaluate('''()=>{const {adelante:a,derecha:b}=LAB.director.ejesPantalla();return [a.x,a.z,b.x,b.z]}''')
        assert axes==([1,0,0,1] if vertical else [0,-1,1,0]),axes
        inicio=p.evaluate('LAB.partido.activo.p.x')
        if tactil:
            r=p.locator('.palanca').bounding_box()
            assert r
            cdp=p.context.new_cdp_session(p)
            def enviar(tipo,x=None,y=None):
                puntos=[] if x is None else [{'id':1,'x':r['x']+x*r['width'],'y':r['y']+y*r['height']}]
                cdp.send('Input.dispatchTouchEvent',dict(type='touch'+tipo,touchPoints=puntos))
            enviar('Start',.5,.5)
            enviar('Move',.5 if vertical else .96,.04 if vertical else .5)
        else:p.keyboard.down('ArrowRight')
        p.wait_for_function('LAB.partido.mando.dir.x>.8 && LAB.partido.reloj>0',timeout=6500)
        p.wait_for_function('x=>LAB.partido.activo.p.x>x+.07',arg=inicio,timeout=6500)
        if tactil: enviar('End')
        else:p.keyboard.up('ArrowRight')
        p.wait_for_function('LAB.partido.mando.dir.lengthSq()<.05')
        foto('avance')
        p.keyboard.press('Escape')
        p.wait_for_function("!document.querySelector('#portada').hidden")
        tocar('#practica')
        p.wait_for_function("LAB.libre.activo")
        foto('libre')
        tocar('#libre .accionesLibre button:first-child')
        p.wait_for_function('LAB.partido.balon3d.position.y>1.35',timeout=14000)
        foto('vuelo')
        p.wait_for_function('LAB.libre.repeticion===1',timeout=20000)
        assert p.evaluate('LAB.libre.resultado')=='¡Gol!'
        assert not problemas,problemas
        resultados.append(dict(vista=nombre,medidas=[ancho,alto],ejes=axes,tactil=tactil,tiro='Gol',errores=problemas))
        print('OK',nombre,ancho,alto,'charla, partido, avance',('arriba' if vertical else 'derecha'),'y gol de tiro libre. Sin conexiones.',flush=True)
        p.close()
    b.close()
(salida/'prueba.json').write_text(json.dumps(dict(sha=hashlib.sha256(archivo.read_bytes()).hexdigest(),resultados=resultados),indent=2,ensure_ascii=False),'utf8')
