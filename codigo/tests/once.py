"""Comprobar en Chrome la alineación, el penal en partido y el retorno a fútbol 7."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/arcade'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(args=['--use-angle=d3d11'] if os.name=='nt' else [])
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(90000)
 errores=[]
 def error(e):
  errores.append(str(e)[:220]);print(errores[-1],flush=True)
 p.on('pageerror',error)
 p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
 p.on('console',lambda m:error(m.text) if m.type=='error' else None)
 def foto(n):
  p.screenshot(path=str(out/(n+'.jpg')),quality=93)
  assert not errores
 p.goto((base/'dist/TiroLibre.html').as_uri()+'#2d')
 p.wait_for_function('!!window.LAB')
 p.click('#once7')
 assert p.get_attribute('#once7','aria-pressed')=='true'
 assert '105 × 68 m' in p.inner_text('#partida')
 for ancho,alto in [(320,568),(390,844),(568,320),(844,390),(768,820),(1280,720)]:
  p.set_viewport_size({'width':ancho,'height':alto})
  p.wait_for_timeout(130)
  assert p.evaluate("""()=>{
   const fila=document.querySelector('.filaVista'),f=fila.getBoundingClientRect();
   const botones=[...fila.querySelectorAll('button')].map(x=>x.getBoundingClientRect());
   return botones.every((a,i)=>a.left>=f.left-1&&a.right<=f.right+1&&a.right<=innerWidth&&a.width>=29&&(!i||a.left>=botones[i-1].right-1))
  }"""),(ancho,alto)
  if ancho in (320,390,1280):foto('formato-'+str(ancho))
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'")
 assert p.evaluate("LAB.partido.formacion==='433'&&LAB.partido.todos.length===22")
 p.keyboard.press('Escape')
 p.click('#siete7')
 p.click('#continuar')
 assert p.evaluate("LAB.partido.todos.length===22")
 p.keyboard.press('Escape')
 p.click('#once7')
 print('Selector de formato, tamaños y continuar sin alterar el partido OK',flush=True)
 for forma,n in [('433',11),('442',11),('231',7)]:
  p.click('#vestuario')
  if forma=='433':assert p.input_value('#forma7')=='433'
  p.select_option('#forma7',forma)
  p.select_option('#carta7','remate' if forma=='433' else 'sprint')
  assert p.locator('#campo7 button').count()==n
  if forma=='433':
   p.locator('#campo7 button').nth(10).click()
   foto('vestuario')
  p.click('#entrar7')
  p.wait_for_function('LAB.previa.activa')
  assert p.evaluate('LAB.partido.carta')==('remate' if forma=='433' else 'sprint')
  p.wait_for_timeout(200)
  foto('charla-'+forma)
  p.evaluate('LAB.previa.salir()')
  p.wait_for_function("LAB.partido.estado==='juego'")
  assert p.evaluate("""n=>{const a=LAB.partido;return a.todos.length===2*n && a.equipos.every(eq=>new Set(eq.map(j=>j.numero)).size===n)
    &&a.todos.every(j=>isFinite(j.p.x+j.p.z)&&j.cuerpo.raiz.visible)&&a.activo.i===(n===11?10:6)}""",n)
  assert p.evaluate('LAB.partido.campo.largo')==(105 if n==11 else 64)
  if forma=='433':
   p.keyboard.press('v')
   p.wait_for_function('!LAB.renderer.arcade')
   p.wait_for_timeout(130)
   foto('tactica-once')
   p.keyboard.press('v')
   p.wait_for_function("LAB.renderer.arcade")
   p.evaluate("""()=>{const a=LAB.partido,j=a.equipos[0][6];
      j.p.set(a.campo.largo/2-6,0,4);a.sancionar(a.equipos[1][3],j);
      window.reloj7=a.reloj;window.tiros7=0;LAB.eventos.on('tiro',()=>window.tiros7++);
   }""")
   p.wait_for_function("LAB.partido.reanuda.tipo==='penal' && document.querySelector('#pistaJ').textContent.includes('Penal')")
   assert p.evaluate('LAB.partido.balon.p.x===41.5')
   p.keyboard.down('w');p.keyboard.down('k')
   p.wait_for_function('LAB.partido.carga>.35')
   foto('penal')
   assert p.evaluate("LAB.partido.reloj===reloj7")
   p.keyboard.up('k')
   p.keyboard.up('w')
   p.wait_for_function('tiros7===1')
   assert p.evaluate('LAB.partido.carga===null')
   print('Penal con 22 jugadores, puntería, carga, reloj y contacto OK',flush=True)
  else:
   p.keyboard.press('Space')
  p.wait_for_function('LAB.partido.reloj>0')
  if forma=='442':
   p.keyboard.press('b')
   p.wait_for_function('!LAB.renderer.cpu')
   p.wait_for_timeout(750)
   foto('once-3d')
   assert p.evaluate("LAB.partido.todos.every(j=>Number.isFinite(j.cuerpo.raiz.position.x))")
  p.keyboard.press('Escape')
  p.wait_for_selector('#portada')
  print(forma,'OK',flush=True)
 p.click('#once7')
 p.click('#vestuario')
 assert p.input_value('#forma7')=='442'
 assert p.locator('#campo7 button').count()==11
 assert p.evaluate("LAB.partido.plantel.every(eq=>eq.slice(7).every(j=>!j.cuerpo.raiz.visible))")
 assert not errores
 b.close()
