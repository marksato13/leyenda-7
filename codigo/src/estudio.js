import * as THREE from 'three';
import { specs, fresh, trajectory, readProject, dbLevel, detectAudio } from './estudio/modelo.js';
import { optimize } from './estudio/optimizador.js';

const $=s=>document.getElementById(s), v=$('v'),sim=$('sim'),ref=$('ref'),line=$('line'),msg=s=>$('msg').textContent=s

let data=fresh(),i=2,t=7,W=1280,H=720,file,db,playing=false,start=0,loop=false,token=0,stream,frame
let demo=false,raf=0,analysisContext,cacheKey='',metricKey='',currentTrajectory
const field=document.createElement('canvas')
const reference=trajectory([83,9.5,2.5,0,7,0])
const vector=new THREE.Vector3()
const cam=new THREE.PerspectiveCamera()
function camera(){
 const [a,b,x,y,d,f]=data.cam
 cam.fov=f;cam.aspect=W/H;cam.position.set(x+d*Math.sin(a)*Math.cos(b),1+y+d*Math.sin(b),d*Math.cos(a)*Math.cos(b))
 cam.lookAt(x,1+y,0);cam.updateProjectionMatrix();cam.updateMatrixWorld()
}
function xy(x,y,z=0){
 const p=vector.set(x,y,z).project(cam)
 return [(p.x+1)*W/2,(1-p.y)*H/2]
}
function predict(time,key,P=data.params[i],path=currentTrajectory){
 const [a,b,c,d,e,f]=P,u=time-data.kick

 if(i===2)return xy(...path(u))
 let x=0,y=1,z=0,h=1
 const side=key.endsWith('I')?-1:1,clip=x=>Math.max(0,Math.min(1,x))
 if(i===0)y-=b
 if(i===1){let r=-a*clip(-u/c);x=r*Math.cos(b);z=r*Math.sin(b)}
 if(i===3)y+=b*4*clip((u-a)/c)*(1-clip((u-a)/c))
 if(i===4)x=b*clip((u-a)/c)
 if(i===5){h=c;let r=a*Math.max(0,u-1.2);x=r*Math.cos(b);z=r*Math.sin(b);y-=d*clip(r-2)}
 if(key==='Cabeza'){x+=i===0?a:0;y+=.73*h}
 if(key.startsWith('Mano')){x+=side*(i===0?d:.65);y+=.24;z+=side*(i===0?c:0)}
 if(key.startsWith('Pie')){x+=side*(.2+(i===1?.45*Math.sin(u*12):0));y=.06}
 return xy(x,y,z)
}
function marks(){return data.marks.filter(m=>m.i===i)}

function rms(p=data.params[i]){
 const list=marks(),path=i===2?trajectory(p):null
 return Math.sqrt(list.reduce((sum,m)=>{const [x,y]=predict(m.t,m.key,p,path);return sum+(m.x-x)**2+(m.y-y)**2},0)/list.length)
}

function dot(ctx,[x,y],color,size=8){
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,size*W/1280,0,7);ctx.fill()
}

function backdrop(){
 field.width=W;field.height=H
 const g=field.getContext('2d')
 const grad=g.createLinearGradient(0,0,0,H)
 grad.addColorStop(0,'#151f31');grad.addColorStop(1,'#293f5e')
 g.fillStyle=grad;g.fillRect(0,0,W,H)
 function path(a,b,color){
  g.strokeStyle=color;g.lineWidth=1.7;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()
 }
 for(let j=-18;j<=18;j++){
  path(xy(j,0,-12),xy(j,0,12),'#37506e')
  path(xy(-18,0,j),xy(18,0,j),'#37506e')
 }
 for(const z of [-3.66,3.66])path(xy(13.8,0,z),xy(13.8,2.44,z),'#eee')
 path(xy(13.8,2.44,-3.66),xy(13.8,2.44,3.66),'#eee')
 if(i===2){
  currentTrajectory=trajectory(data.params[i])
  for(let j=0;j<=1.4;j+=.025)dot(g,predict(data.kick+j,'Balón'),'#f86374',5)
 }
}

function draw(){
 const key=[W,H,i,...data.cam,...data.params[i]].join()
 if(cacheKey!==key){cacheKey=key;camera();backdrop()}
 const g=sim.getContext('2d'),r=ref.getContext('2d'),l=$('marks').getContext('2d')
 g.drawImage(field,0,0);r.clearRect(0,0,W,H)
 if(i!==2)for(const k of ['Cabeza','Mano-I','Mano-D','Pie-I','Pie-D']){
  g.strokeStyle='#86a3b0';g.lineWidth=3;g.beginPath();g.moveTo(...predict(t,'Cadera'));g.lineTo(...predict(t,k));g.stroke()
 }
 for(const key of specs[i][1].split(' ')){
  const pos=predict(t,key)
  if(key===$('target').value)dot(g,pos,'#c31736',17)
  dot(g,pos,'#fff',11)
 }
 g.font=r.font='bold '+Math.round(W/44)+'px Segoe UI'
 g.fillStyle='#fff';g.fillText('02   /   MODELO     '+specs[i][0],W*.04,H*.1)
 if(!file&&!frame){
  r.fillStyle='#fdfdfd';r.fillText('01   /   '+(demo?'TIRO DE REFERENCIA':'REFERENCIA'),W*.04,H*.1)
  if(demo){
   for(let j=0;j<=1.4;j+=.025)dot(r,xy(...reference(j)),'#b3c4d8',5)
   dot(r,xy(...reference(t-7)),'#ff5369',16)
  }else{
   r.font='italic '+W/19+'px Impact, sans-serif'
   r.fillText('ANALIZA TU PATADA',W*.08,H*.48)
   r.font=g.font;r.fillStyle='#becce0'
   r.fillText('Carga un video o elige «Ejemplo de tiro».',W*.08,H*.59)
  }
 }
 l.fillStyle='#dce2ec';l.fillRect(0,0,1200,15);l.fillStyle='#c31736';l.fillRect(1200*data.kick/line.max,0,4,15)
 for(const m of data.marks){l.fillStyle='hsl('+m.i*57+' 65% 40%)';l.fillRect(1200*m.t/line.max,3,3,10);if(m.i===i&&Math.abs(t-m.t)<.04)dot(r,[m.x,m.y],'#ffac50')}
 const metric=key+'|'+data.kick+'|'+data.marks.length
 if(metricKey!==metric){
  metricKey=metric
  $('info').textContent=marks().length+' marcas · RMS '+(marks().length?rms().toFixed(2):'—')+' px   |   '+specs[i][2].split(' ').map((n,j)=>n+' '+data.params[i][j].toFixed(3)).join('   ')
 }
 line.value=t;$('time').textContent=t.toFixed(3)+' s   /   Contacto '+data.kick.toFixed(3)+' s'
}

function sliders(){
 const names=['Inclinación','Flexión','Giro','Brazos','Distancia','Ángulo','Duración','Velocidad (km/h)','Efecto (rps)','Giro superior','Lateral','Elevación','Desfase (s)','Inicio','Altura','Duración','Reacción','Paso','Duración','Velocidad','Ángulo','Escala','Deslizamiento']
 const offset=specs.slice(0,i).reduce((n,s)=>n+s[3].length,0)
 $('controls').replaceChildren(...specs[i][3].map((base,j)=>{
  const label=document.createElement('label'),range=specs[i][4][j],input=document.createElement('input')
  const text=document.createTextNode('')
  const update=()=>text.textContent=names[offset+j]+' '+data.params[i][j].toFixed(2)
  Object.assign(input,{type:'range',min:base-range,max:base+range,step:'any',value:data.params[i][j]})
  input.oninput=()=>{cancel();data.params[i][j]=+input.value;update();draw()}
  input.onchange=save;update();label.append(text,input);return label
 }))
}
function change(){
 metricKey="";sliders();$("scene").value=i
 $('target').replaceChildren(...specs[i][1].split(' ').map(s=>new Option(s,s)))
 draw()
}
$('scene').replaceChildren(...specs.map((s,i)=>new Option(s[0],i)))
$('scene').value=i;$('scene').onchange=e=>{cancel();i=+e.target.value;change()}
$('target').onchange=draw
$('adv').onclick=e=>{const a=document.querySelector('aside');a.hidden=!a.hidden;e.target.setAttribute('aria-expanded',String(!a.hidden));e.target.textContent=a.hidden?'Modo avanzado':'Modo simple'}
$('layout').onchange=e=>document.querySelector('main').className=e.target.value
ref.onclick=e=>{
 if(document.querySelector('aside').hidden)return
 cancel();pause()
 data.marks.push({i,t,key:$('target').value,x:e.offsetX*W/ref.clientWidth,y:e.offsetY*H/ref.clientHeight});save();draw()
}
$('undo').onclick=()=>{let j=data.marks.findLastIndex(m=>m.i===i);if(j>=0)data.marks.splice(j,1);draw();save()}
sim.onmousemove=e=>{if(e.buttons===1){const j=e.shiftKey?2:0;data.cam[j]-=e.movementX*.01;data.cam[j+1]+=e.movementY*.01;draw()}}
sim.onmouseup=()=>save()
sim.onwheel=e=>{e.preventDefault();let j=e.altKey?5:4;data.cam[j]=Math.max(1,Math.min(140,data.cam[j]*Math.exp(e.deltaY*.001)));draw();save()}
$('camera').onclick=()=>navigator.clipboard.writeText(JSON.stringify(data.cam)).then(()=>msg('Cámara copiada'),()=>msg(JSON.stringify(data.cam)))
function size(){W=ref.width=sim.width=v.videoWidth||1280;H=ref.height=sim.height=v.videoHeight||720;line.max=file&&Number.isFinite(v.duration)?v.duration:12;document.documentElement.style.setProperty('--ratio',W+'/'+H);draw()}

const files=new Map()
function add(item){if(!files.has(item.file.name))$('clips').add(new Option(item.file.name,item.file.name));files.set(item.file.name,item)}
try{
 const req=indexedDB.open('tl-estudio-v2',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('clips')
 req.onsuccess=()=>{db=req.result;const q=db.transaction('clips').objectStore('clips').getAll();q.onsuccess=()=>q.result.forEach(add)}
}catch{}
function save(){
 if(!file)return
 const item={file,data};add(item)
 if(db){const tx=db.transaction('clips','readwrite');tx.objectStore('clips').put(item,file.name);tx.onabort=()=>msg('Espacio insuficiente. Exporta el JSON.')}
}
function yt(cmd,...args){frame?.contentWindow.postMessage(JSON.stringify({event:'command',func:cmd,args}),'https://www.youtube.com')}
function seek(s){t=Math.min(+line.max,Math.max(0,s));if(file)v.currentTime=t;yt('seekTo',t,true);draw()}
function pause(){cancelAnimationFrame(raf);playing=false;v.pause();yt('pauseVideo');$('play').textContent='▶ Reproducir'}
function tick(n){
 if(!playing)return
 t=file?v.currentTime:t+(n-start)/1000*(+$('rate').value);start=n
 if(loop&&(t>=data.kick+5||t>=line.max-.03)){seek(data.kick-2);if(file&&v.paused)v.play()}
 else if(t>=line.max||v.ended&&file)pause()
 draw();if(playing)raf=requestAnimationFrame(tick)
}
function play(){
 if(playing)return
 if(t>=line.max)seek(0)
 if(file)v.play().catch(e=>{if(e.name==='AbortError')return;pause();msg('El navegador no reproduce este formato.')})
 yt('playVideo');playing=true;start=performance.now();$('play').textContent='Ⅱ Pausar';raf=requestAnimationFrame(tick)
}
$('play').onclick=()=>{loop=false;playing?pause():play()}
$('rate').onchange=e=>{v.playbackRate=+e.target.value;yt('setPlaybackRate',v.playbackRate)}
$('repeat').onclick=()=>{loop=true;seek(data.kick-2);play()}
line.oninput=()=>{pause();seek(+line.value)}
$('next').onclick=()=>{pause();seek(t+.1)}
$('back').onclick=()=>{pause();seek(t-.1)}
function cancel(){token++;if(analysisContext){analysisContext.close();analysisContext=null;yt("pauseVideo");yt("setPlaybackRate",+$("rate").value)}stream?.getTracks().forEach(x=>x.stop());stream=null}
$('stop').onclick=()=>{cancel();pause();msg('Análisis detenido.')}
$('now').onclick=()=>{cancel();data.kick=Math.max(0,t-.18);save();draw();msg('Contacto manual ajustado.')}
addEventListener('keydown',e=>{if(e.repeat||['INPUT','SELECT'].includes(e.target.tagName)||e.target.tagName==='BUTTON'&&e.key==='Enter')return;if(['Enter','a','A'].includes(e.key))$('now').click()})
function clear(){metricKey='';demo=false;$('clips').value='';v.ondurationchange=v.onerror=v.onloadedmetadata=null;cancel();pause();frame?.remove();frame=null;URL.revokeObjectURL(v.src);v.removeAttribute('src');v.load();file=null;data=fresh();t=0;loop=false}
function openClip(name){
 if(!files.has(name)){clear();size();change();return}
 clear();({file,data}=files.get(name));$('clips').value=name
 v.ondurationchange=()=>{if(file&&Number.isFinite(v.duration)&&v.duration>0){line.max=v.duration;draw()}}
 v.onloadedmetadata=()=>{size();data.kick=Math.min(+line.max,data.kick);change();seek(0);msg('Video listo. Sincroniza por audio o marca con AHORA.')}
 v.onerror=()=>msg('No se puede reproducir el archivo.')
 v.src=URL.createObjectURL(file);save()
}
$('file').onchange=e=>{const list=[...e.target.files].filter(f=>f.size<=256*1024**2);if(!list.length)return msg('Elige un video de hasta 256 MB.');for(const f of list){add({file:f,data:fresh()});db?.transaction('clips','readwrite').objectStore('clips').put(files.get(f.name),f.name)}openClip(list[0].name);e.target.value=""}
$('clips').onchange=e=>openClip(e.target.value)
$('yt').onclick=()=>{
 const id=$('url').value.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)?.[1]
 if(!id)return msg('Revisa el enlace de YouTube.')
 if(location.protocol==='file:'){
  msg('YouTube necesita conexión y servidor local (error 153). Usa el lanzador del Estudio.')
  const ping=document.createElement('script');ping.src='http://127.0.0.1:47321/ping.js';ping.onload=()=>{const a=document.createElement('a');a.href='http://127.0.0.1:47321/EstudioEscenas.html#'+id;a.textContent='Abrir Estudio local';$('msg').replaceChildren(a)};document.head.append(ping);return
 }
 clear();data.url='https://youtu.be/'+id;frame=document.createElement('iframe');frame.allow='autoplay';frame.src='https://www.youtube.com/embed/'+id+'?enablejsapi=1&controls=0';ref.before(frame);size();change();line.max=120;draw();msg('Si el enlace no permite reproducción, usa un archivo local.')
}
if(/^#[\w-]{11}$/.test(location.hash)){$('url').value='https://youtu.be/'+location.hash.slice(1);$('yt').click()}
$('sync').onclick=async()=>{
 cancel();pause();const id=token;msg('Analizando audio…')
 try{
 let best=0,when=0,prev=-85
 if(file){
 if(!v.readyState)return msg('Espera a que termine de cargar el video.')
 if(Number.isFinite(v.duration)&&v.duration>600)return msg('Usa un clip de hasta 10 minutos para detectar el contacto.')
 try{
  const audio=await new OfflineAudioContext(1,1,24000).decodeAudioData(await file.arrayBuffer())
  if(id!==token)return
  if(audio.duration>600)return msg('Usa un clip de hasta 10 minutos para detectar el contacto.')
  if(!Number.isFinite(v.duration))line.max=audio.duration
  const result=await detectAudio(audio.getChannelData(0),audio.sampleRate,()=>id!==token)
  if(id!==token)return
  if(!result)throw Error()
  ;({best,when}=result)
 }catch{
  if(id===token)msg('Sin audio útil. Reproduce y marca con ⚡ AHORA.')
  return
 }
 }else if(frame){
 const s=await navigator.mediaDevices.getDisplayMedia({preferCurrentTab:true,video:true,audio:true})
 if(id!==token){s.getTracks().forEach(x=>x.stop());return}
 stream=s;const ac=analysisContext=new AudioContext(),an=ac.createAnalyser(),a=new Float32Array(an.fftSize)
 if(s.getAudioTracks().length)ac.createMediaStreamSource(s).connect(an)
 const video=document.createElement('video');video.muted=true;video.srcObject=s;await video.play()
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=36;const ctx=canvas.getContext('2d',{willReadFrequently:true})
 let last=null;pause();seek(0);yt('setPlaybackRate',1.5);yt('playVideo')
 const begin=performance.now()
 while(performance.now()-begin<12000&&id===token&&s.active){
 ctx.drawImage(video,0,0,64,36);const pixels=ctx.getImageData(0,0,64,36).data;let motion=0
 if(last)for(let j=1;j<pixels.length;j+=4)motion+=Math.abs(last[j]-pixels[j])/2304
 an.getFloatTimeDomainData(a);let level=dbLevel(a),score=level-prev+.3*level+motion*.5
 t=(performance.now()-begin)*.0015
 if(t>1&&motion<40&&score>best){best=score;when=t-.4}
 last=pixels;prev=level;await new Promise(r=>setTimeout(r,30))
 }
 if(id!==token)return;ac.close();analysisContext=null
 if(!s.active)throw Error()
 yt('pauseVideo');yt('setPlaybackRate',+$('rate').value);s.getTracks().forEach(x=>x.stop())
 }else if(demo){when=7;best=50}else return msg('Abre un video primero.')
 if(id!==token)return
 if(best<4)throw Error()
 data.kick=when;save();pause();seek(when);msg('Confianza '+(best>30?'alta':best>12?'media':'baja')+' · Verifica el contacto.')
 }catch{if(id===token){cancel();pause();msg('Sin señal suficiente o permiso. Reproduce y marca con ⚡ AHORA.')}}
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('json').onclick=()=>download(new Blob([JSON.stringify({...data,scene:i},null,2)],{type:'application/json'}),'escenas-v2.json')
$('restore').onchange=async e=>{
 try{
 const selected=e.target.files[0]
 if(!selected||selected.size>2e6)throw Error()
 const p=readProject(await selected.text())
 if(file&&p.kick>v.duration)throw Error()
 cancel();pause();data=p;i=p.scene??i;metricKey=''
 if(!file)line.max=Math.max(+line.max,p.kick+5,...p.marks.map(m=>m.t))
 if(p.url)$('url').value=p.url
 save();change();seek(p.kick);msg('Proyecto importado.')
 }catch{msg('JSON v2 inválido o incompatible con el clip.')}finally{e.target.value=''}
}
$('png').onclick=()=>{
 const c=document.createElement('canvas');c.width=2*W;c.height=H
 const g=c.getContext('2d');if(file&&v.readyState>=2)g.drawImage(v,0,0,W,H);g.drawImage(ref,0,0);g.drawImage(sim,W,0)
 c.toBlob(b=>download(b,'comparacion.png'))
}
$('fit').onclick=async()=>{
 if(marks().length*2<specs[i][3].length)return msg('Agrega más marcas en distintos instantes o articulaciones.')
 cancel();const id=token,scene=i,base=specs[i][3],range=specs[i][4],convert=a=>a.map((z,j)=>base[j]+range[j]*z)
 let before=rms(),best=before,p=data.params[i],seed=747
 pause()
 for(let k=0;k<5;k++){
 let x=p.map((v,j)=>k?2*((seed=seed*16807%2147483647)/2147483647)-1:(v-base[j])/range[j])
 for(const scale of [.3,.15,.06,.02]){
 msg('Entrenando '+(k+1)+'/5 · Escala '+scale)
 await new Promise(r=>setTimeout(r,5))
 if(token!==id||scene!==i)return
 const result=optimize(x,scale,a=>rms(convert(a)));x=result.a
 if(result.y<best){best=result.y;p=convert(x)}
 }
 }
 data.params[i]=p;sliders();draw();save();msg('RMS '+before.toFixed(2)+' → '+best.toFixed(2)+' px · '+(best<before?'Se redujo el error de posición.':'Se conservaron los parámetros.'))
}

$('demo').onclick=()=>{
 clear();demo=true;i=2;t=7.8;size();change()
 for(let j=0;j<=12;j++){
  const [x,y]=xy(...reference(j/10))
  data.marks.push({i,key:'Balón',x,y,t:7+j/10})
 }
 if(document.querySelector('aside').hidden)$('adv').click()
 draw();msg('Ejemplo sintético · Ajusta la velocidad o pulsa Entrenar para reducir el error de las 13 marcas.')
}
size();change()

