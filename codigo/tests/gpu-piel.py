"""Compara los dos caminos de skinning sobre los mismos píxeles del mismo cuadro.
La medición fuerza la finalización de la GPU. No equivale a FPS durante una partida.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,os,subprocess
base=Path(__file__).resolve().parents[1]
out=base/'docs/evidencias/perfil'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as driver:
 b=driver.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(120000)
 errores=[]
 p.on('pageerror',lambda e:errores.append(str(e)))
 p.on('console',lambda m:errores.append(m.text) if m.type=='error' else None)
 p.on('request',lambda r:errores.append(r.url[:90]) if r.url.startswith('http') else None)
 p.goto((base/'dist/TiroLibre.html').as_uri()+'?formacion=433#3d')
 p.wait_for_function('!!window.LAB')
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'")
 p.keyboard.down('d')
 p.wait_for_function('LAB.partido.reloj>.55')
 p.keyboard.up('d')
 p.evaluate('LAB.bucle.pausa=true')
 originales=json.loads(subprocess.check_output(['node',str(base/'tests/indices.mjs'),'--alternativos']))
 p.evaluate("ar=>{window.indices7=ar.map(b=>new Uint16Array(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer))}",originales)
 datos=[]
 for modo in ['2','3']:
  p.select_option('#nivel',modo,force=True) if p.is_visible('#nivel') else p.evaluate("v=>{let s=document.getElementById('nivel');s.value=v;s.dispatchEvent(new Event('change'))}",modo)
  p.wait_for_timeout(350)
  r=p.evaluate("""modo=>{
   const {director:d,partido:a,renderer:r,escena:s}=LAB;
   const gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   const mallas=a.todos.flatMap(j=>j.cuerpo.mallas),mat=[...new Set(mallas.flatMap(m=>m.material))];
   const original=mat.map(m=>m.onBeforeCompile),sombra=mallas[0].customDepthMaterial;
   if(!sombra)throw Error('Falta material de sombra');
   const info=r.info;info.autoReset=false;
   const indices=a.todos[0].cuerpo.mallas.map(m=>m.geometry.index),base=indices.map(g=>g.array.slice());
   function grupo(on,orden=false){
     for(const [i,g] of indices.entries()){g.array.set(orden?window.indices7[i]:base[i]);g.needsUpdate=true}
     for(const [i,m] of mat.entries()){
       m.onBeforeCompile=on?original[i]:function originalThree(){};
       m.needsUpdate=true;
     }
     for(const m of mallas)m.customDepthMaterial=on?sombra:undefined;
   }
   const pixel=new Uint8Array(4);
   function pintar(){
     d.ultimaSombra=null;info.reset();d.dibujar(0);
   }
   function leer(buf){
     gl.readPixels(0,0,buf?w:1,buf?h:1,gl.RGBA,gl.UNSIGNED_BYTE,buf||pixel);
   }
   const ref=new Uint8Array(w*h*4),nuevo=new Uint8Array(ref.length);
   const series=[[],[],[]],conteos=[];
   for(const on of [0,1]){
     grupo(on);pintar();pintar();leer(on?nuevo:ref);
     conteos.push({tri:info.render.triangles,llamadas:info.render.calls});
   }
   let max=0,cambio=0,suma=0;
   for(let i=0;i<ref.length;i+=4){
     const e=Math.max(Math.abs(ref[i]-nuevo[i]),Math.abs(ref[i+1]-nuevo[i+1]),Math.abs(ref[i+2]-nuevo[i+2]));
     if(e)cambio++;suma+=e;max=Math.max(max,e);
   }
   // 0 base, 1 versión de juego, 2 experimento de reordenamiento.
   for(const on of [0,1,2,2,1,0,1,2,0,0,2,1,2,0,1,1,0,2]){
     grupo(on,on===2);pintar();leer();
     const t=performance.now();
     for(let i=0;i<3;i++)pintar();
     leer();series[on].push(+((performance.now()-t)/3).toFixed(2));
   }
   grupo(true);info.autoReset=true;
   const mediana=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[2]+b[3])/2};
   return {modo,w,h,conteos,cambio,max,media:suma/(w*h),series,medianas:series.map(mediana),gl:gl.getError()}
  }""",modo)
  print(r,flush=True)
  datos.append(r)
  assert r['gl']==0 and r['conteos'][0]==r['conteos'][1] and r['max']==0,r
  assert not errores,errores[:2]
 p.evaluate('LAB.bucle.pausa=false')
 p.keyboard.press('b')
 p.wait_for_function('LAB.renderer.cpu')
 assert p.evaluate('LAB.escena.children.filter(o=>o.isDirectionalLight).every(o=>!o.shadow.map)')
 p.keyboard.press('b')
 p.wait_for_function('!LAB.renderer.cpu && LAB.escena.children.some(o=>o.isDirectionalLight&&o.shadow.map)')
 assert not errores,errores
 (out/'piel.json').write_text(json.dumps(datos,indent=2),'utf8')
 b.close()
