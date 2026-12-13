"""Cámara, festejo y repetición en la exportación local. Fuerza un cruce de gol reproducible."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/arcade'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(args=['--use-angle=d3d11'] if os.name=='nt' else [])
 for modo in sys.argv[1:] or ['2d','3d']:
  p=b.new_page(offline=True,viewport={'width':1280,'height':720})
  p.set_default_timeout(30000)
  errores=[]
  def error(e):
   errores.append(str(e)[:250]);print(errores[-1],flush=True)
  p.on('pageerror',error)
  p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
  p.on('console',lambda m:error(m.text) if m.type=='error' else None)
  def foto(n):
   p.screenshot(path=str(out/(modo+'-'+n+'.jpg')),quality=94)
   assert not errores
  p.goto((base/'dist/TiroLibre.html').as_uri()+'#'+modo)
  p.wait_for_function('!!window.LAB')
  foto('portada')
  p.click('#partida')
  p.evaluate('LAB.previa.salir()')
  p.wait_for_function("LAB.partido.estado==='juego'")
  if modo=='2d':
   assert p.evaluate("LAB.renderer.arcade")
   p.keyboard.press('v')
   p.wait_for_function("LAB.renderer.cpu&&!LAB.renderer.arcade")
   foto('mapa')
   p.keyboard.press('v')
   p.wait_for_function("LAB.renderer.arcade")
  p.wait_for_timeout(270)
  foto('inicio')
  p.keyboard.down('d')
  p.wait_for_function("LAB.partido.reloj>.43")
  p.keyboard.up('d')
  p.evaluate("""()=>{
   const {partido:a,bucle:q}=LAB,b=a.balon,j=a.equipos[0][6];
   const lado=1;
   j.p.set(23,0,0);a.equipos[0][5].p.set(18,0,3);a.equipos[0][4].p.set(17,0,-1);
   b.colocar(32.45,0); b.ultimo=j;b.dentroArco=lado;b.dueno=null;
   a.reglas();q.escala=.8;
   window.segundo=a.reloj;
  }""")
  p.wait_for_function("!document.querySelector('#gol7').hidden && LAB.partido.estado==='gol'")
  assert 'MARK' in p.inner_text('#gol7')
  p.wait_for_function('LAB.replay.activo')
  p.wait_for_timeout(290)
  foto('repeticion')
  p.keyboard.press('Space')
  p.wait_for_function('!LAB.replay.activo')
  p.wait_for_function('LAB.partido.festejo && LAB.partido.t-LAB.partido.tGol>1.51')
  p.evaluate('LAB.bucle.pausa=true')
  foto('gol')
  assert p.evaluate("LAB.partido.marcador.join()==='1,0' && LAB.partido.reloj===segundo")
  p.evaluate("LAB.bucle.pausa=false;LAB.bucle.escala=1")
  p.wait_for_function("LAB.partido.estado==='juego'&&LAB.partido.reloj>segundo")
  assert p.evaluate("!LAB.partido.festejo && document.querySelector('#gol7').hidden && LAB.partido.marcador.join()==='1,0'")
  p.evaluate('LAB.partido.reloj=LAB.partido.duracion-.08')
  p.wait_for_function("LAB.partido.estado==='final'")
  p.wait_for_timeout(240)
  foto('victoria')
  assert p.is_visible('#podio7')
  p.click('.botonesActa button')
  assert p.is_hidden('#podio7') and not errores
  if modo=='2d':
   # Perfil de prueba efímero a una victoria de levantar la Copa.
   p.evaluate("""()=>localStorage.setItem('leyenda7.carrera.v1.leyenda',JSON.stringify({
     version:1,modo:'leyenda',nombre:'Barrio 7',torneo:'Copa de Barrio',corto:'BAR',jugador:'MARK',numero:7,
     camiseta:'#bf1134',detalle:'#ffffff',dibujo:[],temporada:4,fecha:0,div:1,
     tabla:Array.from({length:6},()=>[0,0,0]),creditos:24,estadio:0,cantera:0,xp:0,entreno:[0,0,0],
     equipo:[],otros:[],debil:0,bajas:[2,0,1,2,1],copas:1,ultimo:'',ronda:3,desempates:0,internacionales:0
   }))""")
   p.reload()
   p.wait_for_function('!!window.LAB')
   p.click('#modos');p.click('[data-modo="leyenda"]')
   assert 'Final' in p.inner_text('#jugar7')
   p.click('#jugar7')
   p.evaluate('LAB.previa.salir()')
   p.wait_for_function("LAB.partido.estado==='juego'")
   p.keyboard.press('Space')
   p.wait_for_function('LAB.partido.reloj>0')
   p.evaluate('LAB.partido.marcador[0]=2; LAB.partido.reloj=LAB.partido.duracion-.05')
   p.wait_for_selector('#resultadoJ')
   assert p.evaluate("LAB.partido.titulo==='Copa del Sur'")
   assert 'Copa del Sur' in p.text_content('#podio7') or 'Copa del Sur' in p.get_attribute('#podio7','aria-label')
   p.wait_for_timeout(360)
   foto('campeon')
   print('Título de Copa con podio y trofeo OK',flush=True)
  print(modo,'OK desde disco, gol, repetición, pausa, reinicio, podio y revancha',flush=True)
  p.close()
 b.close()
