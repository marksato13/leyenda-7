"""Prueba sostenida de partida local sin internet. Instala Playwright y Chromium en tu entorno de desarrollo."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,time,os
root=Path(__file__).resolve().parents[1]
out=root/'docs/evidencias/mark'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as w:
 args=['--use-angle=d3d11'] if os.name=='nt' else []
 opts={}
 if os.name=='nt':
  shells=list((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
  if shells:opts['executable_path']=str(sorted(shells)[-1])
 b=w.chromium.launch(args=args,**opts)
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:150]))
 p.on('console',lambda e:errors.append(e.text[:160]) if e.type=='error' else None)
 p.on('request',lambda r:errors.append(r.url[:100]) if r.url.startswith('http') else None)
 t=time.perf_counter()
 p.set_default_timeout(120000)
 p.goto((root/'dist/Leyenda7.html').as_uri())
 p.wait_for_function('!!window.LAB',timeout=120000)
 cold=time.perf_counter()-t
 p.click('#partida')
 p.evaluate('LAB.previa?.salir(); LAB.partido.autopiloto=true')
 p.wait_for_timeout(2000)
 info=p.evaluate("""async()=>{
 let gl=LAB.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),battery=await navigator.getBattery?.()
 return {gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),enchufado:battery?.charging, width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
 }""")
 report=dict(version=b.version,arranque=cold,equipo=info,errores=errors,muestras=[])
 archivo=out/('perfil-final.json' if len(sys.argv)>1 else 'sesion.json')
 print(info,flush=True)
 for i in range(int(sys.argv[1]) if len(sys.argv)>1 else 60):
  r=p.evaluate("""async()=>{
   const {partido:a,renderer:r}=LAB
   const datos=[];let u=performance.now(),t=u
   do{await new Promise(requestAnimationFrame);let v=performance.now();datos.push(v-u);u=v}while(u-t<10000)
   datos.sort((a,b)=>a-b)
   return {seg:(u-t)/1000,frames:datos.length,fps:1000*datos.length/(u-t),p50:datos[datos.length>>1],p95:datos[Math.floor(datos.length*.95)],draw:r.info.render.calls,tri:r.info.render.triangles,geometrias:r.info.memory.geometries,texturas:r.info.memory.textures,heap:performance.memory?.usedJSHeapSize,estado:a.estado,reloj:a.textoReloj,marcador:a.marcador}
  }""")
  report['muestras'].append(r)
  archivo.write_text(json.dumps(report,indent=2),encoding='utf8')
  if r['estado']=='final':
   p.screenshot(path=str(out/('final-corto.png' if len(sys.argv)>1 else 'final-sostenido.png')))
   p.keyboard.press('r')
  if i%6==5:print(i+1,r,flush=True)
 b.close()
 assert not errors,errors
