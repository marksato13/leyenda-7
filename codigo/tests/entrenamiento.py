"""Flujo integrado en Chrome. Usa perfiles temporales y red desactivada."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys
root=Path(__file__).resolve().parents[1]
destino=root/'docs/evidencias/entrenamiento'
destino.mkdir(exist_ok=True,parents=True)
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 for tipo in sys.argv[1:] or ['2d','3d']:
  tacto=tipo=='2d'
  p=b.new_page(offline=True,viewport=dict(width=390,height=844) if tacto else dict(width=1280,height=720),has_touch=tacto,is_mobile=tacto)
  p.set_default_timeout(16000)
  errores=[]
  def fallo(e):
   errores.append(str(e)[:200]);print(errores[-1],flush=True)
  p.on('pageerror',fallo)
  p.on('console',lambda m:fallo(m.text) if m.type=='error' else None)
  p.on('request',lambda r:fallo(r.url[:130]) if r.url.startswith('http') else None)
  clicar=p.tap if tacto else p.click
  esperar=p.wait_for_function
  def foto(n):
   p.screenshot(path=str(destino/(tipo+'-'+n+'.jpg')),quality=90)
   assert not errores,errores
  p.goto((root/'dist/TiroLibre.html').as_uri()+'?formacion=433&minutos=6&calidad=alta#'+tipo,timeout=85000)
  esperar('!!window.LAB',timeout=60000)
  foto('portada')
  clicar('#escuela7')
  foto('entrenamiento')
  clicar('#ensayo7')
  foto('ensayo')
  clicar('#pv-limpiar')
  clicar('.pv-campo [data-i="4"]')
  clicar('.pv-campo [data-i="6"]')
  clicar('#pv-ensayar')
  p.wait_for_timeout(250)
  clicar('#pv-aplicar')
  esperar('!LAB.pizarra.abierta')
  assert p.evaluate("LAB.pizarra.secuencia.join()")=='4,0',p.evaluate("LAB.pizarra.secuencia")
  print(tipo,'Combinación guardada',flush=True)
  clicar('#escuela7')
  clicar('#arbol7')
  foto('talentos')
  clicar('#talentos7 [aria-controls=duplas7]')
  assert p.is_visible('#duplas7')
  p.keyboard.press('Escape')
  clicar('#escuela7')
  clicar('#personal7')
  foto('taller')
  p.select_option('#tela7','metal')
  p.set_input_files('#imagenTela7',str(root/'logos/01-Ben Chips.webp'))
  esperar('!document.querySelector("#guardarTaller7").disabled')
  clicar('[data-taller=estadio]')
  for sel,v in [('pasto7','humedo'),('luz7','fria'),('gradas7','rojo'),('red7','bicolor')]:p.select_option('#'+sel,v)
  p.check('#humo7')
  foto('estadio')
  clicar('[data-taller=firma]')
  p.select_option('#golFirma7','alas')
  p.select_option('#fintaFirma7','hombro')
  clicar('#alternarFirma7')
  foto('firma')
  clicar('#guardarTaller7')
  esperar('!document.querySelector("#taller7").open')
  p.reload(timeout=65000)
  esperar('!!window.LAB',timeout=60000)
  assert p.evaluate("LAB.estilo.ajustes.tela==='metal' && LAB.estilo.ajustes.gol==='alas' && LAB.estilo.ajustes.red==='bicolor'")
  print(tipo,'Taller, importación y guardado OK',flush=True)
  clicar('#partida')
  p.evaluate('LAB.previa.salir()')
  esperar("LAB.partido.estado==='juego'")
  p.evaluate("""()=>{const a=LAB.partido;
    window.ordenes7=[];LAB.eventos.on('pase',({de,a})=>ordenes7.push([de.numero,a?.numero]));
    for (const j of a.equipos[1]){j.piensa=100;j.enfriar=100;j.plan={tipo:'quieto'}}
  }""")
  if tacto:
   clicar('#acciones7');clicar('#pieIzq7')
  else:p.keyboard.press(',')
  esperar('LAB.partido.pie===-1')
  if tacto:clicar('#pieDer7')
  else:p.keyboard.press('.')
  esperar('LAB.partido.pie===1')
  if tacto:clicar('#activar7')
  else:p.keyboard.press('0')
  esperar('LAB.talentos.estado().activo')
  if tacto:
   clicar('#pausaT');clicar('#rutasT')
  else:p.keyboard.press('m')
  esperar('LAB.pizarra.abierta && LAB.bucle.pausa')
  box=p.locator('.pv-campo').bounding_box()
  reloj=p.evaluate('LAB.partido.reloj')
  for i,dx,dy in [(4,.72,.25),(5,.76,.52),(9,.65,.82)]:
   sel='.pv-campo [data-i="'+str(i)+'"]'
   x,y=box['x']+box['width']*dx,box['y']+box['height']*dy
   if tacto:
    clicar(sel);p.touchscreen.tap(x,y)
   else:
    r=p.locator(sel).bounding_box()
    p.mouse.move(r['x']+r['width']*.5,r['y']+r['height']*.5)
    p.mouse.down();p.mouse.move(x,y,steps=8);p.mouse.up()
  foto('rutas')
  assert p.evaluate('LAB.partido.reloj')==reloj
  clicar('#pv-aplicar')
  esperar('!LAB.bucle.pausa')
  assert p.evaluate('LAB.pizarra.cantidad')==3,p.evaluate('LAB.pizarra.cantidad')
  if tacto:
   clicar('#acciones7');clicar('#combinar7')
  else:p.keyboard.press('Shift+j')
  esperar('ordenes7.length>=1')
  print(tipo,'Tres rutas activas, pase ensayado',p.evaluate('ordenes7'),flush=True)
  p.evaluate("()=>{LAB.partido.reiniciar();LAB.director.automatico=false;LAB.director.elegir('tv')}")
  esperar("LAB.partido.estado==='juego' && LAB.partido.balon.dueno===LAB.partido.activo")
  if tacto:clicar('#enganar7')
  else:p.keyboard.press('n')
  esperar('LAB.pizarra.enEngano')
  if tacto:clicar('#mirada7')
  else:p.keyboard.press('9')
  esperar('LAB.instinto.activo && LAB.bucle.escala<1')
  foto('instinto')
  esperar('!LAB.instinto.activo && LAB.bucle.escala===1')
  assert p.evaluate('LAB.instinto.restante>0')
  foto('campo')
  p.evaluate("LAB.partido.reiniciar()")
  esperar("LAB.partido.estado==='juego' && LAB.partido.balon.dueno===LAB.partido.activo")
  p.evaluate("ordenes7.length=0")
  if tacto:clicar('#mirada7')
  else:p.keyboard.press('9')
  # El porcentaje se muestra solo un segundo. Localizarlo y tomar sus
  # coordenadas en el mismo cuadro evita esperar imágenes idénticas.
  x,y,dorsal=esperar("""()=>{const boton=document.querySelector('#instinto7 button:not([hidden])');
    if(!LAB.instinto.activo||!boton)return false;
    const r=boton.getBoundingClientRect();
    return [r.left+r.width/2,r.top+r.height/2,Number(boton.dataset.dorsal)]}""").json_value()
  if tacto:p.touchscreen.tap(x,y)
  else:p.mouse.click(x,y)
  esperar('ordenes7.length>0 && !LAB.instinto.activo')
  assert p.evaluate("ordenes7[0][1]")==dorsal,p.evaluate("ordenes7")
  print('Pase de Instinto al dorsal seleccionado',dorsal,flush=True)
  if not tacto:assert p.evaluate("!!LAB.director.cine && !!LAB.escena.userData.look7")
  p.evaluate("LAB.eventos.emitir('falta',{distancia:22,lateral:3})")
  esperar('LAB.libre.activo && LAB.libre.oficial')
  clicar('#rutaLibre7')
  esperar('LAB.pizarra.abierta && LAB.bucle.pausa')
  assert p.evaluate("LAB.partido.reanuda.tipo==='falta' && !LAB.libre.activo")
  clicar('#pv-aplicar')
  esperar('!LAB.bucle.pausa')
  assert not errores,errores
  print(tipo,'Pie, talento, carrera, instinto y salida de falta OK',flush=True)
  p.close()
 b.close()
