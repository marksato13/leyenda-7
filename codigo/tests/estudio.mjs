import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {optimize} from "../src/estudio/optimizador.js"
const vendor=new URL("../vendor/three.module.min.js",import.meta.url).href
async function inline(path,replacements){
 let src=await readFile(new URL('../src/'+path,import.meta.url),'utf8')
 for(const [from,to] of Object.entries(replacements))src=src.replaceAll("'"+from+"'","'"+to+"'")
 return 'data:text/javascript;base64,'+Buffer.from(src).toString('base64')
}
const config=await inline('config.js',{three:vendor})
const physics=await inline('motor/fisica.js',{three:vendor,'../config.js':config})
const {readProject,detectAudio,fresh,trajectory}=await import(await inline('estudio/modelo.js',{'../motor/fisica.js':physics}))
assert.deepEqual(readProject(JSON.stringify(fresh())),fresh())
for(const change of [{version:1},{marks:[{}]},{kick:-1},{cam:[0,0,0,0,-3,0]},{params:[]}])assert.throws(()=>readProject(JSON.stringify({...fresh(),...change})))
console.log("JSON v2 correcto")
const a=new Float32Array(8*24000)
assert.equal(await detectAudio(a,24000,()=>false),null)
a.fill(.5,7*24000,7*24000+900)
assert.equal((await detectAudio(a,24000,()=>false)).when,7)
assert.equal(await detectAudio(a,24000,()=>true),null)
console.log("Silencio, impulso a 7 s y cancelación correctos")
const ref=trajectory([83,9.5,2.5,0,7,0])
const score=([x])=>{
 const ball=trajectory([99+42*x,9.5,2.5,0,7,0])
 let sum=0
 for(let j=0;j<=12;j++)sum+=(ref(j/10)[0]-ball(j/10)[0])**2
 return Math.sqrt(sum/13)
}
const fit=optimize([0],.3,score)
assert.ok(fit.y<.001)
console.log("Trayectoria ajustada",99+42*fit.a[0],"km/h, RMS",fit.y,"m")
