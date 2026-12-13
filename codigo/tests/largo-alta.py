"""Partido sin red y sin acelerar. Mide los dibujos reales, incluyendo repeticiones."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from narracion import SONDEO, LOTE, PARTIDO
import os,sys,time,json,hashlib
root=Path(__file__).resolve().parents[1]
dir=root/'docs/evidencias/alta'
dir.mkdir(parents=True,exist_ok=True)
file=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'dist/TiroLibre.html'
tag=sys.argv[2] if len(sys.argv)>2 else 'partido'
minutos=int(sys.argv[3]) if len(sys.argv)>3 else 6
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome' if os.name=='nt' else None,args=['--use-angle=d3d11'] if os.name=='nt' else [])
 p=b.new_page(offline=True,viewport={'width':1280,'height':720})
 p.set_default_timeout(120000)
 errores=[]
 p.on('pageerror',lambda e:errores.append(str(e)[:200]))
 p.on('request',lambda req:errores.append(req.url[:90]) if req.url.startswith('http') else None)
 p.on('console',lambda m:errores.append(m.text[:200]) if m.type=='error' else None)
 p.add_init_script("let semillaL7=12345678;Math.random=()=>((semillaL7=Math.imul(1664525,semillaL7)+1013904223|0)>>>0)/4294967296")
 con_voz='--voz' in sys.argv[4:]
 if con_voz:p.add_init_script(SONDEO)
 p.goto(file.as_uri()+f'?formacion=433&minutos={minutos}#3d')
 p.wait_for_function('!!window.LAB')
 if con_voz:assert p.evaluate('sondeo7.catalogar()') in (LOTE,PARTIDO)
 p.select_option('#nivel','3')
 p.click('#partida')
 p.evaluate('LAB.previa.salir()')
 p.wait_for_function("LAB.partido.estado==='juego'&&!!LAB.director.cine")
 p.wait_for_timeout(1500)
 datos=p.evaluate("""()=>{
  const {partido:a,director:d,renderer:r,bucle:b,eventos:e,replay}=LAB;
  const g=r.getContext(),ext=g.getExtension('WEBGL_debug_renderer_info');
  const ini=performance.now(), registro={}, tiempos=[],costes=[],modos=new Set(),intervalos=[];
  let cuadrosCine=0,cuadrosReplay=0;
  const actividad=[],pausas=[],escenas={};
  let ultimoFin=0;
  // Medir la vuelta completa (incluye controles, física, dibujo y HUD)
  // y, por separado, el hueco hasta que Chrome vuelva a llamar al juego.
  // Ese hueco puede incluir GPU, compositor, SO y otras tareas de la página.
  const solicitar=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>cb.name!=='vuelta'?solicitar(cb):solicitar(t=>{
    const desde=performance.now();
    const vista=replay.activo?'repeticion':d.activa;
    const hueco=ultimoFin?desde-ultimoFin:0, anterior=total;
    cb(t);
    ultimoFin=performance.now();
    if(total===anterior)return;
    const coste=ultimoFin-desde;
    actividad.push(coste);pausas.push(hueco);
    const s=escenas[vista]??={cuadros:0,largos:0,entreLargos:0,ms:0};
    s.cuadros++;s.ms+=coste+hueco;
    if(coste>100)s.largos++;
    if(hueco>100)s.entreLargos++;
  });
  const pintar=d.cine.dibujar.bind(d.cine);
  d.cine.dibujar=(cam,dt)=>{pintar(cam,dt);cuadrosCine++};
  r.info.autoReset=false;
  let antes=ini,inicio=ini,total=0,perdida=false;
  r.domElement.addEventListener('webglcontextlost',()=>perdida=true);
  for(const n of ['gol','atajada','tiro','inicio','final','pase','tarjeta'])e.on(n,()=>registro[n]=(registro[n]||0)+1);
  for(const [objeto,clave] of [[d,'dibujar'],[replay,'ver']]){
    const f=objeto[clave].bind(objeto);
    objeto[clave]=(...args)=>{
      r.info.reset();
      const t=performance.now();
      f(...args);
      if(clave==='ver'&&!replay.activo)return;
      if(clave==='ver')cuadrosReplay++;
      const fin=performance.now();
      intervalos.push(fin-antes);
      tiempos.push(fin-antes);costes.push(fin-t);antes=fin;total++;
      modos.add([document.querySelector('#nivel').value,r.domElement.width,r.domElement.height,b.escala].join('/'));
    };
  }
  window.medirAlta=()=>{
    const n=tiempos.length,ms=antes-inicio;
    const percentil=(v,q)=>+(v.sort((a,b)=>a-b)[Math.min(v.length-1,Math.floor(q*v.length))]||0).toFixed(2);
    const m={segundos:(antes-ini)/1e3,ms,n,fps:ms?1e3*n/ms:0,total,p50:percentil(tiempos,.5),p95:percentil(tiempos,.95),lentos:tiempos.filter(t=>t>100).length,js:percentil(costes,.5),
       reloj:a.textoReloj,efectivo:a.reloj,estado:a.estado,marcador:a.marcador,segunda:a.segundaParte,
       energia:b.limite===30?'bateria':'sin limite',geometrias:r.info.memory.geometries,texturas:r.info.memory.textures,programas:r.info.programs.length,modos:[...modos],perdida,registro};
    Object.assign(m,{cuadrosCine,cuadrosReplay,vuelta95:percentil(actividad,.95),
      hueco95:percentil(pausas,.95),vueltasLargas:actividad.filter(t=>t>100).length,
      huecosLargos:pausas.filter(t=>t>100).length});
    actividad.length=pausas.length=0;
    if(a.estado==='final'){
      m.escenas=escenas;
      intervalos.sort((x,y)=>x-y);
      m.p95Total=+intervalos[Math.floor(total*.95)].toFixed(2);
      m.p99Total=+intervalos[Math.floor(total*.99)].toFixed(2);
      m.p50Total=+intervalos[Math.floor(total*.5)].toFixed(2);
    }
    tiempos.length=costes.length=0;inicio=antes;return m;
  };
  a.autopiloto=true;
  return {jugadores:a.todos.length,duracion:a.duracion,formacion:a.formacion,gpu:ext&&g.getParameter(ext.UNMASKED_RENDERER_WEBGL),cine:!!d.cine};
 }""")
 datos.update(sha256=hashlib.sha256(file.read_bytes()).hexdigest(),chrome=b.version,muestras=[],errores=errores)
 print(datos,flush=True)
 assert datos['jugadores']==22 and datos['duracion']==60*minutos
 inicio=time.perf_counter()
 while time.perf_counter()-inicio<minutos*100+100:
  p.evaluate("()=>new Promise(fin=>{const t=performance.now();function comprobar(){if(performance.now()-t>=15000||LAB.partido.estado==='final')fin();else requestAnimationFrame(comprobar)} comprobar()})")
  m=p.evaluate('medirAlta()')
  datos['muestras'].append(m)
  datos['fps']=round(m['total']/m['segundos'],2)
  (dir/(tag+'.json')).write_text(json.dumps(datos,indent=2),'utf8')
  print(m['reloj'],m['estado'],m['marcador'],round(m['fps'],1),'FPS · p95',m['p95'],'ms · vuelta',m['vuelta95'],'· hueco',m['hueco95'],'·',m['energia'],flush=True)
  assert not errores and not m['perdida'] and m['modos']==['3/1280/720/1'],(errores,m['modos'])
  assert m['cuadrosCine']==m['total'],m
  if m['estado']=='final':break
 assert m['estado']=='final' and m['segunda'] and m['registro'].get('final')==1 and m['reloj']=='90:00'
 assert sum(s['cuadros'] for s in m['escenas'].values()) >= .98*m['total']
 if con_voz:
  p.wait_for_function("sondeo7.relatos.some(r=>r.nombre.startsWith('final')&&r.fin)",timeout=20000)
  audio=p.evaluate("({...sondeo7, catalogar:undefined})")
  assert len(set(audio['cargados']))==audio['total'] and not audio['fallos'] and not audio['micro'] and not audio['sistema'],audio
  nombres=[a['nombre'].split('-')[0] for a in audio['relatos']]
  assert nombres.count('inicio')==1 and nombres.count('final')==1 and nombres.count('gol')==m['registro'].get('gol',0),nombres
  assert not errores,errores
  datos['voz']=audio
  (dir/(tag+'.json')).write_text(json.dumps(datos,indent=2),'utf8')
  print('Voz local ·',len(nombres),'relatos ·',nombres.count('gol'),'goles y cierre',audio['relatos'][-1]['nombre'],flush=True)
 p.screenshot(path=str(dir/(tag+'-final.jpg')),quality=92)
 print('Final',datos['fps'],'FPS',round(m['segundos'],2),'s',m['registro'],flush=True)
 b.close()
