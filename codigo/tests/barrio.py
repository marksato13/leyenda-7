"""Retos de Barrio sin dependencias externas. El navegador se mantiene desconectado."""
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
with sync_playwright() as w:
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(exe[-1]) if exe else None)
    for ancho,alto,toque in [(1280,720,False),(390,844,True),(844,390,True)]:
        p=b.new_page(offline=True,viewport={'width':ancho,'height':alto},has_touch=toque)
        errores=[]
        p.on('pageerror',lambda e:errores.append(str(e)))
        p.set_content('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">')
        p.add_style_tag(path=str(base/'src/ui/barrio.css'))
        sprites=(base/'src/motor/sprites.js').read_text('utf8')
        barrio=(base/'src/juego/barrio.js').read_text('utf8')
        fuente=barrio.replace("import { crearSprites } from '../motor/sprites.js';", sprites)
        p.add_script_tag(content=fuente.replace('export function','function')+';window.b=crearBarrio()')
        for k in ['3v3','5v5','regate','penales']:
            p.evaluate('k=>b.abrir(k)',k)
            p.locator('[data-b=seguir]').click()
            p.wait_for_timeout(60)
            assert p.evaluate("document.querySelector('dialog').scrollWidth<=innerWidth")
            if k=='penales':
                p.keyboard.press('ArrowUp');p.keyboard.press('k')
                p.locator('.bb-aviso').wait_for(state='visible')
                p.wait_for_function("document.querySelector('[data-b=estado]').textContent.includes('atajar')")
                p.locator('canvas').click()
            elif k=='regate':
                p.keyboard.down('ArrowRight');p.wait_for_timeout(220);p.keyboard.up('ArrowRight')
            else:
                p.keyboard.down('k');p.wait_for_timeout(150);p.keyboard.up('k')
                p.keyboard.press('q');p.keyboard.press('Space')
            p.keyboard.press('p')
            assert p.locator('h2').inner_text()=='Pausa'
            p.click('[data-b=seguir]');p.keyboard.press('r');p.keyboard.press('Escape')
            assert not p.locator('#barrio').is_visible()
        assert not errores,errores
        print('OK Barrio',ancho,alto,flush=True)
        p.close()
    b.close()
