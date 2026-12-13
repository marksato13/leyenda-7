"""Prueba de controles multitáctiles de LEYENDA 7 con Chromium offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
forma=os.environ.get('LEYENDA_FORMACION','231')
inicio=os.environ.get('LEYENDA_INICIO','')
out=root/'docs/evidencias'/('once/tactil-'+inicio if forma in ('433','442') else 'mark')
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as w:
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(exe[-1]) if exe else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
    p=b.new_page(viewport={'width':390,'height':844},offline=True,has_touch=True,is_mobile=True)
    fallas=[]
    def error(msg):
        print('ERROR',str(msg)[:170],flush=True);fallas.append(str(msg)[:170])
    p.on('pageerror',error)
    p.on('console',lambda m:error(m.text) if m.type=='error' else None)
    p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
    p.set_default_timeout(100000)
    p.goto((root/'dist/TiroLibre.html').as_uri()+'?formacion='+forma+'#'+inicio)
    p.wait_for_function("!!window.LAB",timeout=60000)
    cdp=p.context.new_cdp_session(p)
    def tocar(tipo,*puntos):
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+tipo,touchPoints=list(puntos)))
    def punto(sel,n=1,dx=.5,dy=.5):
        rect=p.locator(sel).bounding_box()
        assert rect,sel
        return {'x':round(rect['x']+dx*rect['width']),'y':round(rect['y']+dy*rect['height']),'id':n}
    def foto(n):
        p.wait_for_timeout(350)
        p.screenshot(path=str(out/(n+'.jpg')),quality=90)
    def encuadre(selectores):
        boxes=[]
        for s in selectores.split():
            r=p.locator(s).bounding_box()
            assert r,s
            x,y,a,h=r.values()
            assert min(x,y)>=-1 and x+a<=p.viewport_size['width']+1 and y+h<=p.viewport_size['height']+1,(s,r)
            for k,u,v,w,z in boxes:
                assert min(x+a,u+w)-max(x,u)<2 or min(y+h,v+z)-max(y,v)<2,(s,k,r,(u,v,w,z))
            boxes.append((s,x,y,a,h))
    foto('menu-vertical')
    p.tap('#partida')
    p.tap('[data-key=Space]')
    p.wait_for_function("LAB.partido.estado==='juego'")
    assert p.evaluate("LAB.partido.formacion")==forma
    if forma in ('433','442'):
        p.tap('[data-key=Space]')
        p.wait_for_function("LAB.partido.reloj>0",timeout=20000)
        print('Saque táctil con 22 jugadores',inicio,flush=True)
    for n,a,h in [('vertical',390,844),('horizontal',844,390),('compacto',320,568)]:
        p.set_viewport_size({'width':a,'height':h})
        foto('juego-'+n)
        encuadre('#inicio .marcador #vistaT #pausaT #masT .palanca .botonera')
        pal=punto('.palanca',1,.98,.5)
        tiro=punto('[data-key=KeyK]',2)
        tocar('Start',pal)
        tocar('Start',pal,tiro)
        p.wait_for_timeout(140)
        assert p.evaluate("LAB.entrada.eje().x>.8&&LAB.entrada.mantiene('sprint')&&LAB.entrada.mantiene('tiro')")
        tocar('Cancel')
        assert p.evaluate("!LAB.entrada.mantiene('tiro')&&!LAB.entrada.solto('tiro')&&!LAB.entrada.mantiene('sprint')")
        print('Multitáctil, cancelación y áreas visibles',n,flush=True)
    p.tap('#pausaT')
    assert p.evaluate('LAB.bucle.pausa')
    inicio=p.evaluate('LAB.partido.reloj')
    p.tap('#manoT')
    assert p.evaluate('LAB.partido.reloj')==inicio
    p.tap('#seguirT')
    assert punto('.palanca')['x']>160
    p.tap('#vistaT')
    p.tap('#masT')
    assert p.locator('#ambiente select').is_visible()
    p.tap('#masT')
    p.tap('#inicio')
    p.set_viewport_size({'width':844,'height':390})
    foto('menu-horizontal')
    p.tap('#practica')
    for n,a,h in [('horizontal',844,390),('vertical',390,844),('compacto',320,568)]:
        p.set_viewport_size({'width':a,'height':h})
        foto('practica-'+n)
        encuadre('#cancha #blanco #efectoLibre #potenciaLibre')
        for sel in ['#cancha','#blanco','#efectoLibre','#potenciaLibre']:
            q=punto(sel,dx=.73,dy=.44)
            p.touchscreen.tap(q['x'],q['y'])
        assert float(p.input_value('#efectoLibre'))>0
        assert int(p.input_value('#potenciaLibre'))>100
        print('Apuntar, colocar, potencia y efecto',n,flush=True)
    p.locator('#libre button').first.tap()
    p.wait_for_function('LAB.libre.repeticion>=1',timeout=26000)
    print('Resultado y repetición',p.evaluate('LAB.libre.resultado'))
    assert not fallas
    b.close()
