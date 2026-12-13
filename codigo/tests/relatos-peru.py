"""Prueba el menú de las 43 locuciones en Chrome, sin usar micrófono ni enviar audio."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
local = root / 'dist/Leyenda7.html'
if not local.exists():
    local = root.parent / 'index.html'
url = sys.argv[1] if len(sys.argv)>1 else local.as_uri()
with sync_playwright() as w:
    browser = w.chromium.launch(channel='chrome', args=['--use-angle=d3d11'])
    page = browser.new_page(offline=url.startswith('file:'),has_touch=True,viewport={'width':390,'height':844})
    errores=[]
    page.set_default_timeout(50000)
    page.on('pageerror',lambda e: errores.append(str(e)[:140]))
    page.on('request', lambda r: errores.append(r.method) if r.method!='GET' else None)
    page.add_init_script("""(() => {
      window.pistas=[];
      const iniciar=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){
        if(this instanceof HTMLAudioElement)pistas.push(this);
        return iniciar.apply(this,args);
      };
      if(navigator.mediaDevices) navigator.mediaDevices.getUserMedia=()=>{throw Error('Solicitud de micrófono')};
    })()""")
    page.goto(url.split('#')[0]+'#2d',timeout=90000)
    page.wait_for_function('!!window.LAB')
    page.tap('#personalizar7')
    menu=page.locator('#frases7')
    opciones=menu.locator('option')
    assert opciones.count()==43, opciones.count()
    homenaje=menu.locator('optgroup[label*="solo para escuchar"] option').evaluate_all('xs=>xs.map(x=>x.value)')
    assert sorted(homenaje)==sorted(['ramon','alturas','farfan','cubillas','nosganan','clasificar'])
    for width in [320,390,768,1366]:
        page.set_viewport_size({'width':width,'height':780})
        assert page.locator('#controles7').evaluate("x=>x.scrollWidth<=x.clientWidth"),width
    page.set_viewport_size({'width':390,'height':844})
    menu.select_option('ramon')
    page.tap('#oirGol7')
    page.wait_for_function('pistas.at(-1)?.currentTime>0')
    assert 'Homenaje' in page.locator('.cabina7 small').inner_text()
    page.tap('.cabina7 button')
    page.wait_for_function('pistas.length===2 && pistas.at(-1).currentTime>0')
    assert page.evaluate('pistas[0].paused')
    menu.select_option('benchips')
    page.tap('#oirGol7')
    page.wait_for_function('pistas.length===3 && pistas.at(-1).currentTime>0')
    assert page.evaluate('pistas[1].paused')
    page.tap('#oirGol7')
    assert page.evaluate('pistas.every(a=>a.paused)')
    total=page.evaluate("""async()=>{
      const code=document.querySelector('script[type=module]').textContent;
      const catalogo=k=>JSON.parse(code.split('const '+k+' = ')[1].split('};')[0]+'}');
      const urls=[...Object.values(catalogo('NARRADOR')).flat(), ...Object.values(catalogo('RELATOS'))];
      if(new Set(urls).size!==43)throw Error('Pistas repetidas o ausentes');
      const ctx=new OfflineAudioContext(1,24000,24000);
      let duracion=0;
      for(const url of urls){
        if(!url.startsWith('data:audio/'))throw Error('Audio no integrado');
        const audio=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        if(audio.duration<.25||!audio.getChannelData(0).some(x=>Math.abs(x)>.01))
          throw Error('Audio vacío');
        duracion+=audio.duration;
      }
      return duracion;
    }""")
    page.tap('#controles7 .cerrar7')
    assert not errores,errores
    print('OK · 43 pistas únicas,',round(total,2),'s, seis homenajes en el menú, prueba táctil de escucha y cambio de frase',flush=True)
    browser.close()
