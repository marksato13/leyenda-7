"""Controles en Chrome, en la cancha grande, sin red."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
destino=root/'docs/evidencias/ritmo'
destino.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(90000)
 errores=[]
 p.on('pageerror',lambda e:errores.append(str(e)))
 p.on('request',lambda r:errores.append(r.url[:80]) if r.url.startswith('http') else None)
 p.on('console',lambda m:errores.append(m.text) if m.type=='error' else None)
 p.goto((root/'dist/TiroLibre.html').as_uri()+'?formacion=433&minutos=6#3d')
 p.wait_for_function('!!window.LAB')
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'")
 p.evaluate("""()=>{
  const {partido:a,eventos,director:d}=LAB;
  window.gestos7=[];
  for(const n of ['pase','tiro','finta'])eventos.on(n,v=>gestos7.push([n,v.j?.numero||v.de?.numero,v.rapidez]));
  // Aislar la secuencia manual. El motor conserva el control de los 22 cuerpos.
  d.automatico=false;d.elegir('tv');
  for(const j of a.todos)if(j.equipo===1){j.piensa=120;j.enfriar=120;j.plan={tipo:'quieto'}}
 }""")
 def esperar(exp):p.wait_for_function(exp,timeout=18000)
 def foto(n):p.screenshot(path=str(destino/(n+'.jpg')),quality=93)
 p.keyboard.down('Shift')
 p.keyboard.down('d')
 esperar("LAB.partido.activo.v.x>6 && LAB.partido.balon.dueno===LAB.partido.activo")
 p.keyboard.press('u')
 esperar("gestos7.some(x=>x[0]==='finta')")
 p.keyboard.up('d')
 p.keyboard.up('Shift')
 esperar('LAB.partido.activo.v.length()<.35')
 assert p.evaluate('LAB.partido.activo.numero===7&&LAB.partido.balon.dueno===LAB.partido.activo')
 p.keyboard.press('Space')
 esperar("gestos7.some(x=>x[0]==='pase')")
 esperar('LAB.partido.activo.numero!==7 && LAB.partido.balon.dueno===LAB.partido.activo')
 print('MARK 7 · sprint, finta, freno, pase y control con el receptor OK',flush=True)
 p.keyboard.press('2')
 esperar("LAB.director.activa==='jugador'")
 p.keyboard.down('w')
 esperar('LAB.partido.activo.v.length()>3')
 foto('carrera')
 p.keyboard.up('w')
 p.keyboard.down('k')
 esperar('LAB.partido.carga>.38')
 p.keyboard.up('k')
 esperar("gestos7.some(x=>x[0]==='tiro')")
 gestos=p.evaluate('gestos7')
 assert [x[0] for x in gestos]==['finta','pase','tiro'],gestos
 assert 19<gestos[-1][-1]<=32
 p.keyboard.press('1')
 esperar("LAB.director.activa==='tv'")
 p.keyboard.press('c')
 esperar('LAB.director.mosaico')
 foto('mosaico')
 p.keyboard.press('c')
 esperar('!LAB.director.mosaico')
 p.keyboard.press('b')
 esperar('LAB.renderer.cpu')
 p.keyboard.press('b')
 esperar('!LAB.renderer.cpu')
 esperar("LAB.escena.children.some(o=>o.isDirectionalLight&&o.shadow.map)")
 assert not errores,errores
 print('Disparo cargado, mosaico y regreso al 3D OK',gestos,flush=True)
 b.close()
