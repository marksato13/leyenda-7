"""Ensayo aislado de carrera en Chromium sin red. No utiliza el perfil del usuario."""
from pathlib import Path
import json,re,tempfile
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
salida=base/'docs/evidencias/carrera'
salida.mkdir(parents=True,exist_ok=True)
hojas='\n'.join(f.read_text('utf8') for f in (base/'src/ui').glob('*.css') if f.name!='carrera.css')
estilos=(base/'src/ui/carrera.css').read_text('utf8')
estilo_base=re.search(r'<style>(.*?)</style>',(base/'index.html').read_text('utf8'),re.S)[1]
js=(base/'src/juego/carrera.js').read_text('utf8')
errores=[]
with tempfile.TemporaryDirectory(dir=salida) as tmp, sync_playwright() as w:
    tmp=Path(tmp)
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(exe[-1]) if exe else None)
    (tmp/'prueba.html').write_text('<!DOCTYPE html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+estilo_base+hojas+estilos+'</style><body class="menu"><script type="module">'+js+
        '\nwindow.carrera=crearCarrera(op=>window.op=op);carrera.abrir("manager");</script></body></html>','utf8')
    p=b.new_page(offline=True,has_touch=True,viewport={'width':1200,'height':800})
    p.set_default_timeout(5500)
    p.on('pageerror',lambda e:errores.append(str(e)[:160]))
    p.on('request',lambda r:errores.append(r.url[:100]) if r.url.startswith('http') else None)
    p.goto((tmp/'prueba.html').as_uri())
    p.wait_for_selector('#carrera7[open]')
    def tab(t):p.click('button[data-tab="'+t+'"]')
    for ancho,alto in [(1200,800),(320,568),(780,350),(390,844)]:
        p.set_viewport_size({'width':ancho,'height':alto})
        for t in ['Temporada','Mercado','Obras','Identidad']:
            tab(t)
            assert p.evaluate("Array.from(document.querySelectorAll('#carrera7, #carrera7 section')).every(x=>x.clientWidth>=x.scrollWidth)"),(t,ancho)
            if (ancho,t) in [(1200,'Temporada'),(390,'Mercado'),(320,'Identidad')]:
                p.screenshot(path=str(salida/(t+'.png')))
    tab('Identidad')
    p.fill('#torneo7','Copa del Sur')
    p.fill('#club7','Real del Sur')
    p.fill('#sigla7','RDS')
    p.fill('#numero7','17')
    p.fill('#jugador7','MARK')
    cv=p.locator('#lienzo7')
    cv.scroll_into_view_if_needed()
    caja=cv.bounding_box()
    p.mouse.move(caja['x']+50,caja['y']+90)
    p.mouse.down()
    p.mouse.move(caja['x']+120,caja['y']+145,steps=9)
    p.mouse.up()
    tab('Mercado')
    p.locator('[data-fichar]').first.tap()
    tab('Identidad')
    with p.expect_download() as dl:p.click('#exportar7')
    dl.value.save_as(tmp/'datos.json')
    datos=json.loads((tmp/'datos.json').read_text('utf8'))
    assert datos['torneo']=='Copa del Sur' and datos['dibujo'] and datos['equipo'] and datos['numero']==17
    p.reload()
    assert p.inner_text('#tituloCarrera')=='Real del Sur'
    tab('Identidad')
    p.fill('#club7','Otro')
    p.on('dialog',lambda dialog:dialog.accept())
    p.set_input_files('#archivo7',str(tmp/'datos.json'))
    p.wait_for_function("document.querySelector('#tituloCarrera').textContent==='Real del Sur'")
    p.click('#jugar7')
    assert p.evaluate("op.escudo.startsWith('data:image/png;base64,') && op.numero===17 && op.bono>0")
    assert 'créditos' in p.evaluate('carrera.final(op,[2,1],{})')
    assert 'ya contabilizada' in p.evaluate('carrera.final(op,[2,1],{})')
    assert p.evaluate("op.titulo===''")
    p.evaluate('carrera.abrir("leyenda")')
    assert p.inner_text('#tituloCarrera')=='Barrio 7'
    p.click('#jugar7')
    assert 'XP' in p.evaluate('carrera.final(op,[4,1],{})')
    p.evaluate('carrera.abrir("leyenda")')
    tab('Entrenar')
    p.locator('[data-entrenar]').first.tap()
    p.click('#jugar7')
    assert p.evaluate('op.bono===.01')
    # Acelerar la liga con resultados sintéticos. Se conserva la interfaz real de selección y cierre.
    p.evaluate("""()=>{
      for(let i=0;i<13;i++){
        carrera.final(op,[6,0],{});
        carrera.abrir('leyenda');
        document.querySelector('#jugar7').click();
      }
      carrera.final(op,[6,0],{});
      carrera.abrir('leyenda');
    }""")
    assert p.evaluate("op.titulo==='Primera'")
    assert 'Cuartos' in p.inner_text('#jugar7')
    assert p.locator('.ronda7').count()==3
    for a,h in [(320,568),(844,390),(1200,800)]:
        p.set_viewport_size({'width':a,'height':h})
        assert p.evaluate("document.querySelector('#carrera7 section').scrollWidth<=document.querySelector('#carrera7 section').clientWidth")
    p.screenshot(path=str(salida/'CopaDelSur.png'))
    p.reload()
    p.click('#cerrar7')
    p.evaluate('carrera.abrir("leyenda")')
    for t in ['Cuartos','Semifinal','Final']:
        p.click('#jugar7')
        assert t in p.evaluate('op.torneo')
        p.evaluate('carrera.final(op,[2,1],{});carrera.abrir("leyenda")')
        assert p.evaluate("op.titulo")==('Copa del Sur' if t=='Final' else '')
    assert 'Ganaste la Copa del Sur' in p.inner_text('#noticia7')
    assert 'fecha 1' in p.inner_text('#jugar7')
    b.close()
    assert not errores,errores
print('Chromium sin red · Mánager y Leyenda, compra, dibujo, JSON, recarga, resultado, entrenamiento y cuatro tamaños verificados.')
