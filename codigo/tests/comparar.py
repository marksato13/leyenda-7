"""Comparación ABBA secuencial sin red. Argumentos: HTML anterior, HTML nuevo opcional."""
from pathlib import Path
import sys,json,time,statistics
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
antes=Path(sys.argv[1]).resolve()
actual=Path(sys.argv[2]).resolve() if len(sys.argv)>2 else base/'dist/Leyenda7.html'
archivo=base/'docs/evidencias'/('comparacion-voz.json' if len(sys.argv)>2 else 'comparacion.json')
if len(sys.argv)>3 and sys.argv[3]=='--perfil-mark':
    archivo=base/'docs/evidencias/comparacion-perfil-mark.json'
archivo.parent.mkdir(exist_ok=True,parents=True)
medidas=[]
with sync_playwright() as pw:
    shell=sorted((Path.home()/'AppData/Local/ms-playwright').glob('chromium_headless_shell-*/**/chrome-headless-shell.exe'))
    b=pw.chromium.launch(args=['--use-angle=d3d11'],executable_path=str(shell[-1]) if shell else None)
    for cual in ['anterior','actual','actual','anterior']:
        p=b.new_page(offline=True,viewport={'width':1280,'height':720})
        errores=[]
        p.on('request',lambda q:errores.append(q.url[:100]) if q.url.startswith('http') else None)
        p.on('pageerror',lambda e:errores.append(str(e)[:160]))
        inicio=time.perf_counter()
        p.goto((antes if cual=='anterior' else actual).as_uri(),timeout=120000)
        p.wait_for_function('!!window.LAB',timeout=120000)
        arranque=time.perf_counter()-inicio
        p.click('#partida')
        p.evaluate('LAB.previa?.salir(); LAB.partido.autopiloto=true')
        p.wait_for_timeout(2400)
        v=p.evaluate("""async()=>{
        const r=LAB.renderer,cv=r.domElement,t=performance.now(),delta=[],tri=[],calls=[];
        let u=t;
        while(u-t<15000){
            await new Promise(requestAnimationFrame);
            const n=performance.now();delta.push(n-u);u=n;
            tri.push(r.info.render.triangles);calls.push(r.info.render.calls)
        }
        delta.sort((a,b)=>a-b);
        const mean=a=>a.reduce((l,x)=>l+x,0)/a.length;
        return {ancho:cv.width,alto:cv.height,frames:delta.length,seg:(u-t)/1000,fps:1000/mean(delta),p95:delta[Math.floor(.95*delta.length)],tri:mean(tri),llamadas:mean(calls)}
        }""")
        assert not errores,errores
        assert v['ancho']==1280 and v['alto']==720
        v.update(version=cual,arranque=arranque)
        medidas.append(v)
        print(v,flush=True)
        archivo.write_text(json.dumps(medidas,indent=2),'utf8')
        p.close()
    b.close()
for k in ['anterior','actual']:
    m=[t for t in medidas if t['version']==k]
    print(k,round(sum(t['frames'] for t in m)/sum(t['seg'] for t in m),2),{x:round(statistics.mean(t[x] for t in m),2) for x in ('arranque','tri','llamadas')})
