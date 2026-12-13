"""Prueba sin red de los accesos directos, las esquinas y el festejo en cancha grande."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/once'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(args=['--use-angle=d3d11'] if os.name=='nt' else [])
 for modo,forma in [('2d','433'),('3d','442')]:
  p=b.new_page(offline=True,viewport={'width':1280,'height':720})
  p.set_default_timeout(90000)
  errores=[]
  def error(e):
   errores.append(str(e)[:200]);print(errores[-1],flush=True)
  p.on('pageerror',error)
  p.on('request',lambda r:error(r.url) if r.url.startswith('http') else None)
  p.on('console',lambda m:error(m.text) if m.type=='error' else None)
  def foto(n):
   p.screenshot(path=str(out/(modo+'-'+n+'.jpg')),quality=93)
   assert not errores
  p.goto((base/'dist/TiroLibre.html').as_uri()+'?formacion='+forma+'#'+modo)
  p.wait_for_function('!!window.LAB')
  assert p.evaluate("LAB.partido.formacion") == forma
  assert p.evaluate("LAB.renderer.cpu") == (modo=='2d')
  if modo=='3d':p.select_option('#previo','Lluvia')
  p.click('#partida')
  p.evaluate('LAB.previa.salir()')
  p.wait_for_function("LAB.partido.estado==='juego'")
  assert p.evaluate("LAB.partido.todos.length===22 && LAB.partido.campo.ancho===68 && LAB.partido.campo.largo===105 && LAB.partido.equipos[0][6].numero===7")
  p.wait_for_timeout(450)
  foto('saque')
  if modo=='3d':
   for x,z in [(51,33),(-51,-33)]:
    p.evaluate("""([x,z])=>{
      const {partido:a,director:d}=LAB;
      d.automatico=false;d.elegir('tv');d.camaraActiva.userData.primera=true;
      a.balon.colocar(x,z);a.balon.dueno=null;a.activo.p.set(x-.4,0,z);
      LAB.bucle.escala=0;
    }""",[x,z])
    p.wait_for_function("""()=>{const a=LAB.partido,c=LAB.director.camaraActiva;
       const clip=a.balon3d.position.clone().project(c);
       return Math.abs(a.balon3d.position.x)>50 && Math.abs(clip.x)<.85 && Math.abs(clip.y)<.85 && clip.z<1 && c.position.z<=40.01}""")
    foto('banda-'+str(z))
   p.evaluate("LAB.bucle.escala=1;LAB.partido.reiniciar();LAB.director.automatico=true")
   p.wait_for_function("LAB.partido.estado==='juego'")
  p.keyboard.press('Space')
  p.wait_for_function("LAB.partido.reloj>.85",timeout=20000)
  print(modo,'Saque con un toque OK',flush=True)
  p.keyboard.down('d')
  p.wait_for_function("LAB.partido.reloj>1.45")
  p.keyboard.up('d')
  p.evaluate("""()=>{
    const {partido:a,bucle:q}=LAB,b=a.balon,j=a.equipos[0][6];
    j.p.set(43,0,0);a.equipos[0][5].p.set(39,0,3);a.equipos[0][4].p.set(42,0,-1);
    b.colocar(52.95,0);b.ultimo=j;b.dentroArco=1;b.dueno=null;a.reglas();q.escala=.85;
    window.segundo=a.reloj;
  }""")
  p.wait_for_function("!document.querySelector('#gol7').hidden && LAB.partido.estado==='gol'")
  assert 'MARK' in p.inner_text('#gol7')
  p.wait_for_function('LAB.replay.activo')
  p.wait_for_timeout(280)
  foto('repeticion')
  p.keyboard.press('Space')
  p.wait_for_function("!LAB.replay.activo && LAB.partido.festejo && LAB.partido.t-LAB.partido.tGol>1.54")
  p.evaluate("LAB.bucle.pausa=true")
  foto('gol')
  assert p.evaluate("LAB.partido.marcador.join()==='1,0' && LAB.partido.reloj===segundo")
  p.evaluate("LAB.bucle.pausa=false;LAB.bucle.escala=1")
  p.wait_for_function("LAB.partido.estado==='juego'&&LAB.partido.reloj>segundo")
  assert not errores
  p.close()
  print(modo,forma,'once, pase, gol, festejo, repetición y saque rival OK',flush=True)
 b.close()
