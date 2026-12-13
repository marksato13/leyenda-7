"""Alterna entre las dos vistas del mismo partido y comprueba que conserva la posesión y el tiempo."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
root=Path(__file__).resolve().parents[1]
base=root/'dist'
out=root/'docs/evidencias/vistas'
out.mkdir(exist_ok=True,parents=True)
host=sys.argv[1] if len(sys.argv)>1 else ''
with sync_playwright() as w:
    opciones={}
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    if exe:opciones['executable_path']=str(exe[-1])
    b=w.chromium.launch(args=['--use-angle=d3d11'] if os.name=='nt' else [],**opciones)
    p=b.new_page(offline=not host,viewport={'width':1280,'height':720})
    p.set_default_timeout(120000)
    errores=[]
    def error(x):
        errores.append(str(x)[:180])
        print('ERROR',errores[-1],flush=True)
    p.on('pageerror',error)
    p.on('console',lambda m:error(m.text) if m.type=='error' else None)
    p.on('request',lambda r:error(r.url) if r.url.startswith('http') and (not host or not r.url.startswith(host)) else None)
    def abrir(n,parte=''):
        r=p.goto((host+n if host else (base/n).as_uri())+parte)
        if host:assert r.status==200 and r.body()==(base/n).read_bytes()
        assert 'jmd' not in p.inner_text('body').lower()
    def foto(n):
        p.screenshot(path=str(out/(n+'.jpg')),quality=92)
    abrir('EstudioEscenas.html')
    p.click('#demo')
    p.wait_for_function("document.querySelector('#info').textContent.includes('13 marcas')")
    print('Estudio y 13 marcas OK',flush=True)
    abrir('TiroLibre.html','#2d')
    p.wait_for_function('!!window.LAB')
    assert p.evaluate("LAB.renderer.cpu&&!LAB.escena.getObjectByName('cielo')")
    p.click('#vista3')
    assert p.evaluate("!LAB.renderer.cpu&&!!LAB.escena.getObjectByName('cielo')")
    print('Carga del estadio 3D a pedido desde #2d OK',flush=True)
    p.wait_for_function('!!window.LAB')
    assert p.get_attribute('#vista3','aria-pressed')=='true'
    for w,h in [(390,844),(844,390),(320,568),(1280,720)]:
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(140)
        assert p.evaluate('document.querySelector("#portada").scrollWidth<=innerWidth+1'),w
        foto('Portada-'+str(w))
    p.click('#vista2')
    p.click('#partida')
    p.evaluate("LAB.previa.salir()")
    p.wait_for_function("LAB.partido.estado==='juego'")
    assert p.evaluate('LAB.renderer.cpu && LAB.partido.activo.numero===7')
    p.keyboard.press('b')
    p.wait_for_function("!LAB.renderer.cpu && LAB.partido.balon.dueno===LAB.partido.activo")
    p.wait_for_timeout(680)
    foto('Saque3D')
    p.keyboard.down('Shift')
    p.keyboard.down('d')
    p.wait_for_function('LAB.partido.reloj>.45')
    p.keyboard.press('u')
    p.wait_for_timeout(135)
    foto('Giro')
    p.keyboard.up('d')
    p.keyboard.up('Shift')
    p.keyboard.press('Space')
    p.wait_for_timeout(370)
    p.keyboard.press('Escape')
    p.click('#vista2')
    antes=p.evaluate('[LAB.partido.reloj,LAB.partido.marcador.join(),LAB.partido.t]')
    assert antes[0]>0
    p.click('#continuar')
    p.wait_for_function("LAB.renderer.cpu&&LAB.partido.reloj>"+str(antes[0]))
    foto('Ataque2D')
    assert antes[1]==p.evaluate('LAB.partido.marcador.join()')
    print('2D a 3D, carrera, finta, pase y continuar en 2D OK',antes,flush=True)
    p.keyboard.press('b')
    p.wait_for_function('!LAB.renderer.cpu')
    p.keyboard.press('g')
    p.wait_for_function("document.querySelector('#nivel').value==='3'")
    p.wait_for_timeout(1300)
    foto('Alta')
    recursos=p.evaluate('LAB.renderer.info.memory.textures')
    p.keyboard.press('Escape')
    p.select_option('#nivel','2')
    assert p.evaluate('LAB.renderer.info.memory.textures') < recursos
    p.select_option('#nivel','3')
    p.click('#continuar')
    p.wait_for_timeout(600)
    assert p.evaluate("LAB.cine.tam[0]===innerWidth")
    print('Recursos de Alta liberados y restaurados OK',flush=True)
    p.keyboard.press('Escape')
    p.click('#vista2')
    p.click('#continuar')
    p.wait_for_function('LAB.renderer.cpu')
    p.keyboard.press('b')
    p.wait_for_function('!LAB.renderer.cpu && LAB.cine')
    p.wait_for_timeout(500)
    assert p.evaluate("LAB.partido.reloj>0 && document.querySelectorAll('#juego canvas:not([hidden])').length===1")
    print('Recuperación de calidad Alta y un solo lienzo visible OK',flush=True)
    # Ensayo de pared sin rivales inmediatos. Todo el control viene del teclado.
    p.goto('about:blank')
    abrir('TiroLibre.html','#2d')
    p.wait_for_function('!!window.LAB')
    p.click('#partida')
    p.evaluate('LAB.previa.salir()')
    p.wait_for_function("LAB.partido.estado==='juego'")
    p.evaluate("""()=>{
      const a=LAB.partido, j=a.activo, r=a.equipos[0][4];
      a.todos.forEach((o,i)=>{o.p.set(-25+i*3,0,18);o.piensa=120;o.enfriar=120;o.plan=null;o.v.set(0,0,0)});
      j.enfriar=r.enfriar=0;j.p.set(-5,0,0);r.p.set(-4.9,0,6);
      a.balon.colocar(-4.55,0);a.balon.quieto=false;a.balon.dueno=a.balon.ultimo=j;
      window.pared7={j,r};
    }""")
    p.keyboard.down('Shift')
    p.keyboard.press('Space')
    p.wait_for_function("LAB.partido.pared?.apoyo===pared7.r",timeout=6000)
    p.keyboard.up('Shift')
    p.wait_for_function("LAB.partido.balon.dueno===pared7.r && pared7.j.p.x>-.5",timeout=6000)
    foto('Pared')
    p.keyboard.press('Space')
    p.wait_for_function("LAB.partido.balon.dueno===pared7.j && LAB.partido.activo===pared7.j",timeout=6000)
    assert p.evaluate('!LAB.partido.pared')
    print('Pase de ida y vuelta con Shift y Espacio OK',flush=True)
    assert not errores,errores
    b.close()
