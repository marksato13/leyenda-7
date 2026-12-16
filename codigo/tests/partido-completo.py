"""Chrome sin red. Entrada, dos relojes, descanso, mouse y preferencias de control."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
root=Path(__file__).resolve().parents[1]
destino=root/'docs/evidencias/partido'
destino.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--use-angle=d3d11'] if os.name=='nt' else [])
 for modo in sys.argv[1:] or ['2d','3d','tactica']:
  p=b.new_page(offline=True,viewport={'width':1280,'height':720})
  p.set_default_timeout(60000)
  errores=[]
  def error(msg):
   errores.append(str(msg)[:140]);print(errores[-1],flush=True)
  p.on('pageerror',error)
  p.on('console',lambda m:error(m.text) if m.type=='error' else None)
  p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
  def foto(n):
   p.screenshot(path=str(destino/(modo+'-'+n+'.jpg')),quality=93)
   assert not errores
  def esperar(exp):p.wait_for_function(exp,timeout=26000)
  p.goto((root/'dist/TiroLibre.html').as_uri()+'?formacion=433#'+modo,timeout=100000)
  p.wait_for_function('!!window.LAB')
  p.select_option('#mando7','teclado')
  p.select_option('#duracion','5400')
  assert '45:00' in p.inner_text('#tiempos7')
  p.select_option('#zoom7','fijo')
  assert p.evaluate('!LAB.partido.zoomAuto')
  foto('menu')
  p.click('#partida')
  esperar("LAB.previa.activa && document.querySelector('#pre7').dataset.fase==='entrada'")
  p.wait_for_timeout(340)
  foto('entrada')
  assert p.evaluate("LAB.partido.reloj===0&&LAB.partido.duracion===5400")
  esperar("document.querySelector('#pre7').dataset.fase==='charla'")
  foto('charla')
  # Leer al salir en la misma llamada, antes del siguiente cuadro del juego.
  assert p.evaluate("() => { LAB.previa.salir(); return document.querySelector('#restante7').textContent }") == '−90:00'
  esperar("LAB.partido.estado==='juego' && LAB.partido.reloj===0")
  p.evaluate("LAB.partido.t+=5")
  esperar("!document.querySelector('#pistaJ').hidden && document.querySelector('#pistaJ').textContent.includes('Saca para')")
  if modo=='2d':
   p.keyboard.press('f')
   esperar("LAB.libre.activo&&!LAB.libre.oficial")
   p.locator('#libre button').first.click()
   esperar('LAB.libre.repeticion===1')
   assert p.evaluate("LAB.libre.resultado==='¡Gol!' && LAB.partido.marcador.join()==='0,0'")
   p.keyboard.press('Escape')
   esperar('!LAB.libre.activo')
   assert p.evaluate('LAB.partido.reloj===0 && LAB.partido.saqueCentro===LAB.partido.activo')
   p.evaluate("LAB.eventos.emitir('falta',{distancia:25.8,lateral:5.2})")
   esperar("LAB.libre.activo&&LAB.libre.oficial")
   p.locator('#libre button').first.click()
   esperar('LAB.libre.repeticion===3')
   assert p.evaluate("LAB.partido.reloj===0 && LAB.partido.marcador.join()==='1,0'")
   p.keyboard.press('Escape')
   esperar("!LAB.libre.activo && LAB.partido.reanuda.equipo===1")
   p.evaluate("LAB.partido.reiniciar()")
   esperar("LAB.partido.estado==='juego' && LAB.partido.reloj===0")
   print('Ensayo sin puntos, falta oficial, tres repeticiones y saque rival OK',flush=True)
  p.evaluate("""()=>{window.acciones7=[];LAB.eventos.on('pase',d=>acciones7.push([d.tipo,d.a?.numero]));LAB.eventos.on('tiro',d=>acciones7.push(['tiro',d.j.numero]))}""")
  p.keyboard.press('z')
  esperar('LAB.partido.zoomAuto')
  if modo!='3d':
   x,y=p.evaluate("""()=>{const {planoPantalla:k,equipos}=LAB.partido,r=equipos[0][4];return [k.ox+k.kx*r.p.x,k.oy+k.ky*r.p.z-4]}""")
  else:
   x,y=p.evaluate("""()=>{const v=LAB.partido.equipos[0][4].p.clone();v.y=.85;v.project(LAB.director.camaraActiva);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]}""")
  p.mouse.move(x,y)
  esperar("LAB.partido.sugeridoRaton===LAB.partido.equipos[0][4]")
  foto('apuntar')
  p.mouse.click(x,y)
  esperar("acciones7.length && LAB.partido.reloj>.2")
  assert p.evaluate("acciones7[0][0]==='pase'&&acciones7[0][1]===LAB.partido.equipos[0][4].numero")
  p.keyboard.press('p')
  esperar('LAB.bucle.pausa')
  t=p.evaluate('LAB.partido.reloj')
  p.wait_for_timeout(190)
  assert t==p.evaluate('LAB.partido.reloj')
  p.keyboard.press('p')
  esperar('!LAB.bucle.pausa')
  p.evaluate("""()=>{let a=LAB.partido;a.reiniciar();a.reloj=2699.98;a.marcador[0]=2;a.estado='juego';a.saqueCentro=null;a.balon.dueno=a.activo;a.balon.quieto=false}""")
  esperar("LAB.previa.activa&&document.querySelector('#pre7').dataset.fase==='descanso'")
  assert p.evaluate("LAB.partido.reloj===2700 && LAB.partido.reanuda.equipo===1 && LAB.partido.marcador.join()==='2,0'")
  foto('descanso')
  p.click('#pre7 button')
  esperar("LAB.partido.reloj>2700.05")
  assert p.inner_text('#parte7')=='2T'
  print(modo,'Entrada, zoom, pase a receptor señalado, pausa, descanso y saque rival OK',flush=True)
  p.evaluate("LAB.partido.reiniciar()")
  esperar("LAB.partido.estado==='juego'&&LAB.partido.balon.dueno===LAB.partido.activo")
  p.keyboard.down('d')
  esperar("LAB.partido.reloj>.12")
  p.keyboard.up('d')
  assert p.evaluate("LAB.partido.posesionSegundos[0]>0")
  p.mouse.move(870,440)
  p.mouse.down(button='right')
  esperar('LAB.partido.carga>.18')
  p.mouse.up(button='right')
  esperar("acciones7.some(a=>a[0]==='tiro')")
  assert p.evaluate("LAB.partido.carga===null")
  p.evaluate("LAB.partido.reloj=5399.98")
  esperar("LAB.partido.estado==='final'")
  assert p.inner_text('#reloj')=='90:00' and p.inner_text('#restante7')=='−00:00'
  foto('final')
  assert p.evaluate('LAB.partido.porcentajes.reduce((a,b)=>a+b)===100')
  if modo=='2d':
   with p.expect_download(timeout=10000) as descarga:p.click('#postal7')
   archivo=destino/'resultado.png'
   descarga.value.save_as(str(archivo))
   png=archivo.read_bytes()
   assert png[:4]==b'\x89PNG' and int.from_bytes(png[16:20],'big')==1080 and int.from_bytes(png[20:24],'big')==1350
   print('Postal PNG 1080 × 1350 guardada sin red',flush=True)
  p.locator('.botonesActa button').last.click()
  p.select_option('#mando7','tactil')
  p.select_option('#duracion','180')
  p.select_option('#reloj7','tv')
  p.click('#partida')
  assert p.evaluate("""() => {
    LAB.previa.salir();
    return ['restante7','reloj','parte7','goles'].map(id=>document.getElementById(id).textContent);
  }""") == ['−03:00','00:00','1T','0 – 0']
  esperar("LAB.partido.estado==='juego'")
  assert p.locator('#tactil [data-key]').count()==6 and p.is_visible('.palanca')
  assert p.inner_text('#restante7')=='−03:00'
  foto('tactil')
  p.click('#tactil [data-key=KeyI]')
  esperar("LAB.partido.reloj>.18")
  assert p.evaluate("acciones7.some(a=>a[0]==='filtrado')")
  p.evaluate("""()=>{const a=LAB.partido;
    a.saqueCentro=null;a.estado='juego';a.balon.dueno=a.equipos[1][6];
    a.equipos[1][6].p.set(4,0,0);a.balon.p.set(3.65,.11,0);
    a.balon.quieto=false;LAB.bucle.escala=0}""")
  esperar("document.querySelector('[data-key=KeyU]').textContent==='Presión'")
  boton=p.locator('[data-key=KeyU]').bounding_box()
  p.mouse.move(boton['x']+boton['width']/2,boton['y']+boton['height']/2)
  p.mouse.down()
  esperar('LAB.partido.mando.presion')
  p.mouse.up()
  esperar('!LAB.partido.mando.presion')
  print(modo,'Tiro con ratón, doble reloj, final, pase filtrado y presión OK',flush=True)
  assert not errores
  p.close()
 b.close()
