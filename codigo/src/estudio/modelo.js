import { Balon } from '../motor/fisica.js';

export const specs=[
 ['Postura','Cabeza Cadera Mano-I Mano-D Pie-I Pie-D','stLean stCrouch stYaw stArms',[.1,.1,.1,.3],[.6,.45,.6,.7]],
 ['Carrera y patada','Cadera Pie-I Pie-D','runL runAng runT',[3,.3,1.2],[2,.7,.9]],
 ['Física del balón','Balón','speed spin top tz ty offset',[99,9.5,2.5,0,7,0],[42,12,7,9,6,.3]],
 ['Barrera','Cabeza Cadera','wJumpT wJumpH wJumpD',[.22,.45,.48],[.3,.4,.35]],
 ['Arquero','Cadera Cabeza Mano-I Mano-D','gkDelay gkStep gkStepT',[.38,3,.62],[.37,4,.54]],
 ['Celebración','Cabeza Cadera','celSpeed celAng celScale slide',[3,.3,1,.4],[2,1,.4,.35]]]
export const fresh=()=>({version:2,kick:7,cam:[0,.18,0,0,32,34],marks:[],params:specs.map(s=>s[3].slice())})


// Una trayectoria incremental a 120 Hz sirve tanto para pintar como para medir.
export function trajectory([speed,spin,top,tz,ty,offset]){
 const ball=new Balon()
 ball.v.set(Math.sqrt(Math.max(0,(speed/3.6)**2-tz*tz-ty*ty)),ty,tz)
 ball.w.set(0,-spin*2*Math.PI,-top*2*Math.PI)
 const points=[]
 function add(){points.push([ball.p.x-12,ball.p.y,ball.p.z])}
 add()
 return seconds=>{
  const step=Math.max(0,Math.min(480,(seconds+offset)*120))
  while(points.length<=Math.ceil(step)){ball.paso(1/120);add()}
  const k=Math.floor(step)
  if(k===step)return points[k]
  return points[k].map((v,j)=>v+(points[k+1][j]-v)*(step-k))
 }
}

export function readProject(text){
 const p=JSON.parse(text)
 const tuple=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite)
 const bounded=(x,max)=>Number.isFinite(x)&&x>=0&&x<=max
 if(p?.version!==2||!Array.isArray(p.marks)||p.marks.length>2000||
    !bounded(p.kick,86400)||!tuple(p.cam,6)||p.cam.some(z=>Math.abs(z)>10000)||
    p.cam[4]<1||p.cam[4]>140||p.cam[5]<1||p.cam[5]>140||
    !Array.isArray(p.params)||p.params.length!==specs.length||
    !specs.every((s,j)=>tuple(p.params[j],s[3].length)&&p.params[j].every((z,k)=>Math.abs(z-s[3][k])<=s[4][k]+1e-8))||
    !p.marks.every(m=>Number.isInteger(m.i)&&specs[m.i]?.[1].split(' ').includes(m.key)&&bounded(m.x,65536)&&bounded(m.y,65536)&&bounded(m.t,86400)))throw Error('Proyecto inválido')
 const clean={version:2,kick:p.kick,cam:p.cam,marks:p.marks,params:p.params}
 if(typeof p.url==='string'&&/^https:\/\/youtu\.be\/[\w-]{11}$/.test(p.url))clean.url=p.url
 if(Number.isInteger(p.scene)&&specs[p.scene])clean.scene=p.scene
 return clean
}

export function dbLevel(a){
 let sum=0
 for(const x of a)sum+=x*x
 return 10*Math.log10(1e-9+sum/a.length)
}

export async function detectAudio(samples,rate,cancelled){
 const window=Math.max(1,Math.round(rate*.01))
 let best=0,when=0,prev=-90
 for(let j=0;j+window<=samples.length;j+=window){
  if(j%(window*1000)===0){
   await new Promise(r=>setTimeout(r,0))
   if(cancelled())return null
  }
  const level=dbLevel(samples.subarray(j,j+window))
  const score=level-prev+.25*level
  if(j>rate*.1&&level>-55&&score>best){best=score;when=j/rate}
  prev=level
 }
 return best>=4?{best,when}:null
}

