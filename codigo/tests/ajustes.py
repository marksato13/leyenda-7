"""Ajustes por teclado y multitáctil durante un partido local sin red."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
raiz=Path(__file__).resolve().parents[1]
salida=raiz/'docs/evidencias/alta'
salida.mkdir(parents=True,exist_ok=True)
url=(raiz/'dist/TiroLibre.html').as_uri()+'?formacion=433&minutos=6'
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 for tactil in (False,True):
  tam={'width':390,'height':844} if tactil else {'width':1280,'height':720}
  p=b.new_page(offline=True,viewport=tam,has_touch=tactil,is_mobile=tactil)
  p.set_default_timeout(45000)
  errores=[]
  p.on('pageerror',lambda e:errores.append(str(e)[:250]))
  p.on('console',lambda e:errores.append(e.text[:250]) if e.type=='error' else None)
  p.on('request',lambda r:errores.append(r.url[:120]) if r.url.startswith('http') else None)
  def foto(nombre):
   p.screenshot(path=str(salida/(nombre+'.jpg')),quality=91)
  def limpio():
   assert not errores,errores
  def ajustes():
   return p.evaluate('()=>{const a=LAB.partido;return [a.asistenciaPase,a.cambioDefensa,a.tiempoCarga,LAB.entrada.zonaMando,a.sprintTactil]}')
  def esperar(expr):
   p.wait_for_function(expr)
  tocar=p.tap if tactil else p.click
  p.goto(url+('#2d' if tactil else '&calidad=alta#3d'))
  esperar('!!window.LAB')
  if not tactil:assert p.evaluate("!!LAB.director.cine && document.querySelector('#nivel').value==='3'")
  limpio()
  foto('portada-'+('movil' if tactil else 'alta'))
  tocar('#personalizar7')
  foto('controles-'+('movil' if tactil else 'pc'))
  assert p.evaluate("document.querySelector('#controles7').scrollWidth<=document.querySelector('#controles7').clientWidth")
  if tactil:
   p.set_viewport_size(dict(width=844,height=390))
   foto('controles-horizontal')
   assert p.locator('#controles7 .opciones7').bounding_box()['height']>110
   p.set_viewport_size(tam)
  for id,valor in zip(['asistenciaPase','cambioDefensa','tiempoCarga','zonaMando','sprintTactil'],['guiada','manual','1.15','0.1','0.65']):
   p.select_option('#ctrl-'+id,valor)
  tocar('#controles7 [type=submit]')
  esperado=['guiada','manual',1.15,.1,.65]
  assert ajustes()==esperado
  p.reload()
  esperar('!!window.LAB')
  assert ajustes()==esperado
  tocar('#partida')
  p.evaluate("""()=>{LAB.previa.salir(); const a=LAB.partido;
   for (const j of a.todos)if(j.equipo===1){j.piensa=120;j.enfriar=120;j.plan={tipo:'quieto'}}}""")
  esperar("LAB.partido.estado==='juego'")
  if tactil:
   cdp=p.context.new_cdp_session(p)
   def dedo(tipo,*puntos):
    cdp.send('Input.dispatchTouchEvent',dict(type='touch'+tipo,touchPoints=list(puntos)))
   def punto(sel,i,dx=.5):
    r=p.locator(sel).bounding_box()
    return dict(x=round(r['x']+r['width']*dx),y=round(r['y']+r['height']*.5),id=i)
   palanca=punto('.palanca',1,.89)
   dedo('Start',palanca)
   esperar("LAB.partido.activo.sprint && LAB.partido.balon.dueno===LAB.partido.activo")
   esperar("document.querySelector('[data-key=KeyQ]').textContent==='Cubrir'")
   dedo('Start',palanca,punto('[data-key=KeyQ]',2))
  else:
   p.keyboard.down('d')
   esperar("LAB.partido.activo.v.length()>3&&LAB.partido.balon.dueno===LAB.partido.activo&&!LAB.partido.saqueCentro")
   p.keyboard.down('t')
   p.keyboard.press('2')
  esperar('LAB.partido.activo.protegiendo && LAB.partido.activo.v.length()<2.6')
  foto('cubrir-'+('movil' if tactil else 'pc'))
  if tactil:
   dedo('Cancel')
   esperar('!LAB.partido.mando.proteger && !LAB.tactil.proteger')
   tocar('#pausaT')
  else:
   p.keyboard.press('p')
   p.keyboard.up('d')
   p.keyboard.up('t')
  esperar('LAB.bucle.pausa&&!LAB.partido.mando.proteger')
  foto('pausa-'+('movil' if tactil else 'pc'))
  reloj=p.evaluate('LAB.partido.reloj')
  tocar('#ajustarT')
  tocar('#controles7 .predeterminado7')
  p.keyboard.press('Escape')
  esperar("!document.querySelector('#controles7').open")
  assert ajustes()==esperado and p.evaluate("LAB.bucle.pausa && document.querySelector('#portada').hidden")
  tocar('#ajustarT')
  tocar('#controles7 .predeterminado7')
  tocar('#controles7 [type=submit]')
  assert ajustes()==['normal','auto',.9,.22,.84] and p.evaluate('LAB.partido.reloj')==reloj
  tocar('#seguirT')
  esperar('!LAB.bucle.pausa && !LAB.partido.activo.protegiendo && LAB.partido.reloj>'+str(reloj))
  limpio()
  print('OK', 'Táctil' if tactil else 'Teclado', '· preferencias, reinicio, posesión, pausa y vuelta al juego',flush=True)
  p.close()
 b.close()
