"""Pruebas en disco. Los casos de jugadas controladas usan el mismo motor que el partido."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/partida'
out.mkdir(parents=True,exist_ok=True)
registro=[]
def anotar(m):
    print(m,flush=True);registro.append(m)
def foto(nombre):
    p.screenshot(path=str(out/(nombre+'.jpg')),quality=92)
with sync_playwright() as w:
    exe=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=w.chromium.launch(executable_path=str(exe[-1]) if exe else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
    errores=[]
    def abrir(tacto=False):
        p=b.new_page(offline=True,has_touch=tacto,is_mobile=tacto,viewport={'width':844 if tacto else 1280,'height':390 if tacto else 720})
        p.on('pageerror',lambda e:errores.append(str(e)[:180]))
        p.on('request',lambda r:errores.append(r.url[:120]) if r.url.startswith('http') else None)
        p.set_default_timeout(120000)
        p.goto((base/'dist/TiroLibre.html').as_uri()+'#rapido',timeout=90000)
        p.wait_for_function('!!window.LAB',timeout=90000)
        assert p.input_value('#duracion')=='60'
        return p
    p=abrir()
    p.click('#partida')
    p.wait_for_function("LAB.partido.estado==='juego'")
    p.wait_for_timeout(1300)
    assert p.evaluate("LAB.partido.reloj===0 && LAB.partido.balon.dueno===LAB.partido.activo")
    assert p.is_visible('#pistaJ') and p.is_visible('#activoJ')
    foto('Saque')
    p.keyboard.press('Space')
    p.wait_for_function('LAB.partido.reloj>.32')
    p.keyboard.press('h');p.wait_for_selector('#mapa',state='hidden')
    p.keyboard.press('h');p.wait_for_selector('#mapa')
    anotar('Partida corta de 60 s. Espera el primer saque, el pase activa el reloj y H alterna el mapa.')
    recibido=p.evaluate("""()=>{
      const p=LAB.partido,b=p.balon,j=p.equipos[0][6],r=p.equipos[0][4];
      p.reiniciar();p.estado='juego';p.reloj=1;
      p.todos.forEach((o,i)=>{o.p.set(-25+i*3,0,18);o.piensa=120;o.enfriar=120});
      j.enfriar=r.enfriar=0;b.quieto=false;b.viento=0;
      // Mantener al receptor habilitado por dos rivales fuera de la trayectoria.
      p.equipos[1][0].p.set(29,0,17);p.equipos[1][1].p.set(25,0,17);
      j.p.set(-12,0,0);r.p.set(20,0,0);
      b.colocar(-11.6,0);b.dueno=b.ultimo=j;p.pasar(j,r);
      for(let i=0;i<14;i++)p.paso(1/120);
      const elevado=!!p.caidaPase;
      for(let i=0;i<360&&!b.dueno;i++)p.paso(1/120);
      return [elevado,b.dueno===r,b.p.y]
    }""")
    assert recibido[:2]==[True,True] and recibido[2]<.62,recibido
    anotar('Recepción de pase elevado de 32 m sin desvío de pecho. Altura al controlar %.2f m.'%recibido[2])
    p.wait_for_timeout(500)
    p.evaluate("""()=>{const p=LAB.partido,b=p.balon;b.dueno=null;b.quieto=true;b.colocar(31.75,19.8);p.estado='juego';}""")
    p.wait_for_timeout(570)
    foto('Esquina')
    p.evaluate("""()=>{const p=LAB.partido,b=p.balon;b.colocar(18,.9);b.quieto=true;
      window.planos=[];const render=LAB.renderer.render.bind(LAB.renderer);
      LAB.renderer.render=(s,c)=>{if(LAB.replay.activo){
        const angulo=c.position.x>32?'arco':'lateral';
        if(planos.at(-1)?.angulo!==angulo)planos.push({angulo,reloj:p.reloj});
      }return render(s,c)} }""")
    p.wait_for_function('LAB.partido.reloj>7')
    p.evaluate("""()=>{const b=LAB.partido.balon;b.dueno=null;b.quieto=false;b.v.set(24,2,0)}""")
    p.wait_for_function('LAB.replay.activo')
    reloj=p.evaluate('LAB.partido.reloj')
    p.wait_for_function('planos.length>0');foto('Lateral')
    p.wait_for_function('planos.length===2');foto('Cabecera')
    assert p.evaluate("planos.map(x=>x.angulo)")==['lateral','arco']
    assert p.evaluate("planos.map(x=>x.reloj)")==[reloj,reloj]
    p.wait_for_function('!LAB.replay.activo')
    p.wait_for_function("LAB.partido.estado==='juego'")
    assert p.evaluate('LAB.partido.marcador[0]')==1
    anotar('Gol controlado y dos ángulos de repetición. Marcador único, reloj detenido y vuelta al juego.')
    # Adelantar hasta el último instante sin alterar el mecanismo que termina el partido.
    p.evaluate("LAB.partido.reloj=59.97")
    p.wait_for_selector('#resultadoJ')
    assert p.inner_text('#reloj')=='90:00'
    assert p.locator('.datosActa > div').count()==4
    assert p.locator('.datosActa > div:nth-child(2) b').first.inner_text()=='1'
    foto('Cierre')
    p.locator('#resultadoJ button').first.click()
    p.wait_for_function("LAB.partido.estado==='juego'&&LAB.partido.reloj===0")
    assert p.evaluate('LAB.partido.marcador.join()==="0,0"')
    p.keyboard.press('Escape')
    p.select_option('#duracion','180')
    p.click('#partida')
    assert p.evaluate('LAB.partido.duracion===180')
    p.wait_for_function("LAB.partido.estado==='juego'")
    p.keyboard.press('Escape');p.click('#practica')
    p.locator('#libre button').first.click()
    p.wait_for_function('LAB.libre.repeticion>=1')
    assert p.locator('#serieLibre b').first.inner_text()=='1 / 1'
    p.keyboard.press('r')
    p.locator('#efectoLibre').evaluate("n=>{n.value=5;n.dispatchEvent(new Event('input'))}")
    p.locator('#libre button').first.click()
    p.wait_for_function('LAB.libre.repeticion>=1')
    assert p.locator('#serieLibre b').first.inner_text().endswith('/ 2')
    p.keyboard.press('r')
    assert p.input_value('#efectoLibre')=='5'
    foto('Serie')
    p.keyboard.press('Escape');p.click('#continuar')
    assert p.evaluate("LAB.partido.marcador.join()==='0,0' && LAB.partido.duracion===180")
    anotar('90:00 y estadísticas, revancha, 3 min, 2 tiros de práctica sin duplicados ni goles en el partido. R conserva el efecto.')
    p.close()
    p=abrir(True)
    p.tap('#partida');p.wait_for_function("LAB.partido.estado==='juego'")
    p.tap('[data-key=Space]');p.wait_for_function('LAB.partido.reloj>.2')
    foto('Tacto')
    p.evaluate('LAB.partido.reloj=59.98')
    p.wait_for_selector('#resultadoJ')
    for ancho,alto in [(844,390),(390,844),(320,568),(480,240)]:
        p.set_viewport_size({'width':ancho,'height':alto})
        p.wait_for_timeout(120)
        rect=p.locator('.acta').bounding_box()
        assert rect['x']>=0 and rect['width']+rect['x']<=ancho+1 and rect['height']+rect['y']<=alto+1,rect
        foto('Fin-'+str(ancho))
    p.locator('.botonesActa button').last.tap()
    assert p.is_visible('#partida') and not p.is_visible('#continuar')
    b.close()
    assert not errores,errores
    anotar('Pase táctil, fin y menú en 844, 390, 320 y 480 px sin recortes. Sin excepciones ni solicitudes HTTP.')
(out/'pruebas.txt').write_text('\n'.join(registro)+'\n','utf8')
