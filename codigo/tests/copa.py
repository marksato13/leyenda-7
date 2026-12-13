"""Cruces entre vestuario, control individual, intermedio, campaña y minijuegos sin red."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/partida'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
    shell=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(shell[-1]) if shell else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
    p=b.new_page(offline=True,viewport={'width':1280,'height':720})
    p.set_default_timeout(120000)
    errores=[]
    def error(e):
        errores.append(str(e)[:180])
        print(errores[-1],flush=True)
    p.on('pageerror',error)
    p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
    def foto(n):
        p.screenshot(path=str(out/(n+'.jpg')),quality=92)
    p.goto((base/'dist/TiroLibre.html').as_uri()+'#rapido')
    p.wait_for_function('!!window.LAB')
    p.click('#vestuario')
    for k,v in [('rival','1'),('sede','2'),('control','uno'),('forma','321'),('estilo','1')]:
        p.select_option('#'+k+'7',v)
    p.locator('#campo7 button').nth(5).click()
    foto('Vestuario')
    p.click('#entrar7')
    p.wait_for_selector('#pre7')
    assert p.evaluate("Array.from(document.querySelectorAll('.marcas7 img')).filter(x=>x.naturalWidth).length===6")
    assert 'Argentina' in p.inner_text('#pre7')
    assert p.evaluate("LAB.partido.fijo===5 && LAB.partido.sede===2 && LAB.partido.formacion==='321' && LAB.partido.equipos[0][6].numero===7")
    p.wait_for_function("LAB.partido.estado==='juego'")
    print('Vestuario, seis logos, Cusco, Argentina y titular seleccionado OK',flush=True)
    p.keyboard.press('Space')
    p.wait_for_function("LAB.partido.reloj>.1")
    p.evaluate("LAB.partido.reloj=30;LAB.partido.balon.v.set(0,0,0)")
    p.wait_for_selector('#pre7')
    assert 'Descanso' in p.inner_text('#pre7').title()
    p.evaluate("LAB.previa.salir();LAB.partido.marcador[1]=1;LAB.partido.reloj=50.2")
    p.wait_for_function('LAB.partido.remontadaRestante>0')
    p.evaluate("LAB.partido.reloj=59.99")
    p.wait_for_selector('#resultadoJ')
    assert not p.is_visible('#avanceClub')
    p.locator('.botonesActa button').last.click()
    print('Descanso, remontada, final y menú OK',flush=True)
    for modo in ('manager','leyenda'):
        p.click('#modos')
        p.click('[data-modo="'+modo+'"]')
        p.click('#jugar7')
        p.evaluate("LAB.previa.salir()")
        p.wait_for_function("LAB.partido.estado==='juego'")
        assert p.evaluate("LAB.partido.fijo")== (6 if modo=='leyenda' else 0)
        p.keyboard.press('Space')
        p.wait_for_function('LAB.partido.reloj>0',timeout=15000)
        p.evaluate("LAB.partido.reloj=59.99")
        p.wait_for_selector('#avanceClub')
        print(modo,p.inner_text('#avanceClub'),flush=True)
        foto('Fin-'+modo)
        p.locator('.botonesActa button').first.click()
        p.wait_for_selector('#carrera7[open]')
        p.click('#cerrar7')
    for modo in ('3v3','5v5','penales','regate'):
        p.click('#modos')
        p.click('[data-modo="'+modo+'"]')
        p.wait_for_selector('#barrio[open]')
        p.keyboard.press('Escape')
        p.wait_for_selector('#barrio[open]',state='hidden',timeout=6000)
    print('Cuatro retos desde la portada OK',flush=True)
    assert not errores,errores
    b.close()
