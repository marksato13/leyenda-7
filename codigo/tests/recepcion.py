"""Recepción dirigida con entradas reales de Chrome. Solo la preparación del pase es artificial."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

archivo = Path(__file__).resolve().parents[1] / 'dist/TiroLibre.html'
preparar = """()=>{
  const {partido:a,bucle:b,eventos:e}=LAB;
  // Amplía la ventana del test para que la latencia de Playwright no
  // determine el resultado. La prueba de partido largo sí usa escala 1.
  b.escala=.10;
  const j=a.activo, balon=a.balon, apoyo=a.equipos[0].find(o=>o!==j&&!o.arquero);
  a.saqueCentro=null;
  for(const o of a.todos){
    o.p.set(-23+3*o.i,0,16-4*o.equipo);
    o.v.set(0,0,0);
    o.piensa=o.enfriar=20;
  }
  j.p.set(0,0,0);
  j.enfriar=0;
  apoyo.p.set(10,0,0);
  balon.colocar(2.9,0);
  balon.dueno=null;
  balon.quieto=false;
  balon.v.x=-10;
  balon.ultimo=apoyo;
  a.asignarReceptor(j);
  window.prueba={fintas:0,pases:0,tiros:0};
  e.on('pase',()=>prueba.pases++);
  e.on('tiro',()=>prueba.tiros++);
  e.on('finta',evento=>{
    if(evento.j===j){
      prueba.fintas++;
      prueba.conBalon=balon.dueno===j;
      prueba.energia=j.energia;
    }
  });
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome' if os.name=='nt' else None,
                                 args=['--use-angle=d3d11'] if os.name=='nt' else [])
    for modo, tactil in [('3d',False),('2d',True)]:
        p = browser.new_page(offline=True, is_mobile=tactil, has_touch=tactil,
            viewport={'width':390,'height':844} if tactil else {'width':1280,'height':720})
        errores = []
        p.on('pageerror',lambda error:errores.append(str(error)[:200]))
        p.on('request',lambda r:errores.append(r.url) if r.url.startswith('http') else None)
        p.goto(archivo.as_uri()+'?formacion=433&minutos=6&calidad=alta#'+modo)
        p.wait_for_function('!!window.LAB')
        (p.tap if tactil else p.click)('#partida')
        p.evaluate('LAB.previa.salir()')
        p.wait_for_function("LAB.partido.estado==='juego'")
        p.evaluate(preparar)
        if tactil:
            p.tap('[data-key="KeyU"]')
        else:
            p.keyboard.down('s')
            p.keyboard.press('u')
        p.wait_for_function("LAB.partido.primerToque?.finta && !LAB.partido.balon.dueno",timeout=5000)
        assert p.evaluate("prueba.fintas===0 && LAB.partido.activo.energia>.98")
        p.evaluate("LAB.bucle.escala=1")
        p.wait_for_function("prueba.fintas===1",timeout=5000)
        if not tactil:
            p.keyboard.up('s')
        p.wait_for_timeout(360)
        res=p.evaluate('prueba')
        assert res['conBalon'] and res['energia']<.95 and res['fintas']==1, res
        assert not res['pases'] and not res['tiros'] and not errores, (res,errores)
        print(modo,'táctil' if tactil else 'teclado','· Finta al recibir, sin pase ni tiro accidental',flush=True)
        p.close()
    browser.close()
