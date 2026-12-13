"""Compara las sombras parciales y completas sin avanzar el reloj entre ambas."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,os
root=Path(__file__).resolve().parents[1]
destino=root/'docs/evidencias/perfil'
destino.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(120000)
 errores=[]
 p.on('pageerror',lambda e:errores.append(str(e)))
 p.on('console',lambda m:errores.append(m.text) if m.type=='error' else None)
 p.on('request',lambda r:errores.append(r.url[:100]) if r.url.startswith('http') else None)
 p.goto((root/'dist/TiroLibre.html').as_uri()+'?formacion=433#3d')
 p.wait_for_function('!!window.LAB')
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'")
 p.evaluate("""()=>{
  const {director:d,partido:a,renderer:r,escena:s}=LAB;
  const g=r.getContext(),w=g.drawingBufferWidth,h=g.drawingBufferHeight;
  const sol=s.children.find(o=>o.isDirectionalLight);
  const original=d.dibujar.bind(d),pista=s.getObjectByName('pista'),cielo=s.getObjectByName('cielo');
  a.autopiloto=true;d.automatico=false;
  const viejo=new Uint8Array(w*h*4),nuevo=new Uint8Array(viejo.length),pixel=new Uint8Array(4);
  const leer=buf=>g.readPixels(0,0,buf?w:1,buf?h:1,g.RGBA,g.UNSIGNED_BYTE,buf||pixel);
  const medir=(on,activar)=>{
    const map=sol.shadow.map;
    activar(on);
    const inicio=performance.now();
    for(let i=0;i<3;i++){r.shadowMap.needsUpdate=true;original(0)}
    leer();
    return +((performance.now()-inicio)/3).toFixed(2);
  }
  window.datos7=[];
  d.dibujar=dt=>{
    const m=sol.shadow.map;
    if(!m||(!m.scissorTest&&!d.cine)||datos7.length>=12){original(dt);return}
    const tapado=!pista.visible;
    const activar=on=>{
       m.scissorTest=on&&!d.cine;
       if(tapado)pista.visible=cielo.visible=!on;
    };
    const area=m.scissor.z*m.scissor.w/(m.width*m.height);
    r.shadowMap.needsUpdate=true;original(0);leer(nuevo);
    activar(false);r.shadowMap.needsUpdate=true;original(0);leer(viejo);
    let diferencia=0,max=0;
    for(let i=0;i<viejo.length;i++)if(viejo[i]!==nuevo[i]){
      diferencia++;max=Math.max(max,Math.abs(viejo[i]-nuevo[i]));
    }
    const orden=datos7.length%2,tiempos=[];
    for(const k of [orden,1-orden])tiempos[k]=medir(!!k,activar);
    activar(true);datos7.push({area,diferencia,max,tiempos,tapado});
  };
 }""")
 resultado={}
 for modo in ('2','3'):
  p.evaluate("""n=>{const s=document.getElementById('nivel');
   if(n!==s.value){s.value=n;s.dispatchEvent(new Event('change'))}window.datos7=[];
  }""",modo)
  p.wait_for_function("datos7.length>=12")
  r=p.evaluate('datos7')
  resultado[modo]=r
  print(modo,'Máxima diferencia',max(x['max'] for x in r),'Área',round(sum(x['area'] for x in r)/len(r),3),
        'Medias recortadas de 12 pares',[round(sum(sorted(x['tiempos'][i] for x in r)[2:-2])/8,2) for i in [0,1]],flush=True)
  assert not errores,errores[:2]
 (destino/'recorte-final.json').write_text(json.dumps(resultado,indent=2),'utf8')
 assert all(d['diferencia']==0 for tramo in resultado.values() for d in tramo)
 b.close()
