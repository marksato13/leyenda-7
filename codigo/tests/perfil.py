"""Mismo partido de un minuto en disco. Fija semilla y mide rAF, costes JS y llamadas acumuladas."""
import sys, time, json, os, hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/perfil'
out.mkdir(exist_ok=True,parents=True)
file=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else base/'dist/TiroLibre.html'
tag=sys.argv[2] if len(sys.argv)>2 else 'partido'
with sync_playwright() as w:
 args=['--use-angle=d3d11'] if os.name=='nt' else []
 b=w.chromium.launch(channel='chrome' if os.name=='nt' else None,args=args)
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(120000)
 errors=[]
 def err(v):
  errors.append(str(v)[:180])
  print(errors[-1],flush=True)
 p.on('pageerror',err)
 p.on('request',lambda r:err(r.url[:100]) if r.url.startswith('http') else None)
 p.on('console',lambda m:err(m.text) if m.type=='error' else None)
 p.add_init_script("""let semillaL7=12345678;Math.random=()=>((semillaL7=Math.imul(1664525,semillaL7)+1013904223|0)>>>0)/4294967296;
 const raF=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=cb=>raF(t=>{const ini=performance.now();cb(t);window.coste=Math.max(window.coste||0,performance.now()-ini)})""")
 inicio=time.perf_counter()
 directo=os.environ.get('LEYENDA_INICIO','rapido')
 p.goto(file.as_uri()+'#'+directo)
 p.wait_for_function('window.LAB && LAB.renderer.info')
 equipo=p.evaluate("""()=>{const g=document.querySelector('#juego canvas').getContext('webgl2'),x=g.getExtension('WEBGL_debug_renderer_info');return {gpu:x&&g.getParameter(x.UNMASKED_RENDERER_WEBGL),timer:!!g.getExtension('EXT_disjoint_timer_query_webgl2'),enchufado:LAB.bucle.limite!==30}}""")
 formacion=os.environ.get('LEYENDA_FORMACION','231')
 if formacion!='231':
  p.click('#vestuario')
  p.select_option('#forma7',formacion)
  p.click('#aplicar7')
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'")
 campo=p.evaluate('()=>({jugadores:LAB.partido.todos.length,largo:LAB.partido.campo?.largo||64,ancho:LAB.partido.campo?.ancho||40})')
 report={'acceso':directo,'formacion':formacion,'campo':campo,'chrome':b.version,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'equipo':equipo,'inicio':round(time.perf_counter()-inicio,2),'muestras':[]}
 print(report,flush=True)
 p.evaluate("""()=>{
 const {director:d,partido:a,renderer:r}=LAB;
 d.automatico=false; d.elegir('tv');r.info.autoReset=false;
 window.dibujo=0;window.sim=0;window.vis=0;window.pintados7=0;
 for (const [o,k,n] of [[d,'dibujar','dibujo'],[a,'paso','sim'],[a,'actualizarVisual','vis']]) {
   const f=o[k].bind(o);
   o[k]=(...args)=>{if(n==='vis')window.pintados7++;if(n==='dibujo')r.info.reset(); const t=performance.now();f(...args);window[n]+=performance.now()-t}
 }
 }""")
 def guardar():
  (out/(tag+'.json')).write_text(json.dumps(report,indent=2),'utf8')
 modes=sys.argv[3:] or ['2','3','2','2d']
 for i,n in enumerate(modes):
  if n=='2d':
   if not p.evaluate('LAB.renderer.cpu'):p.keyboard.press('b')
   p.wait_for_function('LAB.renderer.cpu')
  else:
   if p.evaluate('LAB.renderer.cpu'):p.keyboard.press('b')
   p.evaluate("n=>{const s=document.getElementById('nivel');if(s.value!==n){s.value=n;s.dispatchEvent(new Event('change'))}}",n)
  if i==0 or modes[i-1]!=n:
   p.wait_for_timeout(1500 if i else 800)
   p.screenshot(path=str(out/(tag+'-'+str(i)+'-'+n+'.jpg')),quality=92)
  if i==0:p.evaluate("LAB.partido.autopiloto=true")
  r=p.evaluate("""async()=>{
   const {partido:a,renderer:r}=LAB,series={frame:[],cpu:[],dib:[],sim:[],vis:[],draw:[],tri:[]};
   const t=performance.now(),inicio7=window.pintados7;let u=t;
   window.coste=window.dibujo=window.sim=window.vis=0;
   do{await new Promise(requestAnimationFrame);const v=performance.now();
     series.frame.push(v-u);u=v;
     series.cpu.push(window.coste);series.dib.push(window.dibujo);series.sim.push(window.sim);series.vis.push(window.vis);
     series.draw.push(r.cpu?0:r.info.render.calls);series.tri.push(r.cpu?0:r.info.render.triangles);
     window.coste=window.dibujo=window.sim=window.vis=0;
   }while(u-t<6800 && a.estado!=='final'&&!LAB.libre.activo)
   let count=series.frame.length,pintados=window.pintados7-inicio7;
   const v={modo:r.cpu?'2D':document.getElementById('nivel').value,seg:(u-t)/1000,raf:count,frames:pintados,fps:Math.round(1e5*pintados/(u-t))/100,px:r.domElement.width,estado:a.estado,reloj:a.textoReloj,marcador:a.marcador,texturas:r.info.memory.textures};
   for(const [k,x] of Object.entries(series)){
      x.sort((a,b)=>a-b);
      v[k]=[x[Math.floor(count*.5)],x[Math.floor(count*.95)],x.reduce((a,b)=>a+b,0)/count].map(y=>Math.round(y*100)/100);
   }
   return v
  }""")
  print(r,flush=True);report['muestras'].append(r);report['errores']=errors;guardar()
  if p.evaluate('LAB.libre.activo'):p.keyboard.press('Escape')
  if r['estado']=='final':
   p.screenshot(path=str(out/(tag+'-final.jpg')),quality=92)
   break
 assert not errors
 b.close()
