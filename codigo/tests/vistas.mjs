// node tests/vistas.mjs · Proyección real de Three.js sin GPU.
import {registerHooks} from 'node:module';
import {strict as assert} from 'node:assert';
registerHooks({resolve(id,ctx,next){
  if(id.startsWith('three/addons/'))return {shortCircuit:true,url:new URL('../vendor/'+id.slice(6),import.meta.url).href};
  return id==='three' ? {shortCircuit:true,url:new URL('../vendor/three.module.min.js',import.meta.url).href} : next(id,ctx);
}});
const {Vector3}=await import('three');
const {Director}=await import('../src/motor/camaras.js');
const reducir={matches:false};
globalThis.matchMedia=()=>reducir;
const {VISTAS,zoomDeJugada}=await import('../src/juego/vistas.js');
const cv={clientWidth:1280,clientHeight:720};
const d=new Director({domElement:cv},null,VISTAS);
const p=new Vector3(),v=new Vector3();
const estado={partido:{balon:{p,v},activo:{p,ataca:1}}};
const dt=1/60;
function proyectar(){
  d.actualizar(dt,estado);
  const cam=d.camaraActiva;
  cam.updateMatrixWorld();
  return p.clone().project(cam);
}
let casos=0;
const {CANCHA7,CANCHA11}=await import('../src/config.js');
for(const campo of [CANCHA7,CANCHA11]){
estado.partido.campo=campo;
const {largo:L,ancho:W}=campo;
for(const [w,h] of [[1280,720],[320,568],[390,844],[844,390],[760,240]]){
  cv.clientWidth=w;cv.clientHeight=h;
  d.mosaico=true;
  for (const rect of d.rectangulos(w,h)) {
    assert.ok(rect.x>=0 && rect.x+rect.w<=w && rect.y>=0 && rect.y+rect.h<=h);
  }
  d.mosaico=false;
  for(const k of ['tv','tactica','arco','dron']){
    d.elegir(k);
    for(const z of [-W/2,0,W/2]){
      v.set(30,0,0);
      d.camaraActiva.userData.primera=true;
      for(let i=0;i<=L*2;i++){
        p.set(-L/2+i/2,.11,z);
        const ndc=proyectar();
        assert.equal(d.camaraActiva.aspect,w/h);
        assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y))<.9 && ndc.z<1,
          [w,h,k,p.toArray(),ndc.toArray()].join(' / '));
        if(k==='arco')assert.ok(Math.abs(d.camaraActiva.position.x)>L/2);
        if(k==='dron'||(k==='tv'&&L>64))assert.ok(Math.abs(d.camaraActiva.position.z)<=W/2+6.001);
        casos++;
      }
    }
  }
}
}
estado.partido.campo=CANCHA7;
d.automatico=true;
d.tomar('arco',2.6);proyectar();
d.tomar('arco',1.4);
assert.equal(d.camaraActiva.userData.primera,false);
d.elegir('balon');
p.set(0,.11,0);v.set(10,0,0);proyectar();
v.x=-10;
for(let i=0;i<90;i++)proyectar();
assert.ok(d.camaraActiva.userData.dir.x<-.99);
console.log(casos,'encuadres válidos, dos arcos con corte, mosaico sin recortes y reversión de balón a 180°');

// En ambas vistas el arco y el ejecutante del penal entran en el encuadre.
const {crearArcade}=await import('../src/motor/arcade.js');
const noop=()=>{};
const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({getContext:()=>ctx}),querySelector:()=>null,body:{classList:{contains:()=>false}}};
const arcade=crearArcade(ctx,[]);
const juego=estado.partido;
Object.assign(juego,{todos:[],t:0,autopiloto:true,balon3d:{position:p},manejado:()=>false});
const atacante={p,v,ataca:1};
d.automatico=false;d.elegir('tv');
for(const campo of [CANCHA7,CANCHA11]){
  juego.campo=campo;
  for (const [w,h] of [[1280,720],[390,844],[844,390],[320,568],[768,768]]) {
    cv.clientWidth=w;cv.clientHeight=h;
    const tv=d.camaraActiva,vertical=h>w*1.18;
    function cuadro(){
      juego.t+=dt;
      const clip=proyectar();
      arcade.render(juego,w,h,2,vertical,false);
      assert.ok(Math.max(Math.abs(clip.x),Math.abs(clip.y))<.92 && clip.z<1);
    }
    function enPlano(x,z){
      const clip=new Vector3(x,0,z).project(tv);
      assert.ok(Math.max(Math.abs(clip.x),Math.abs(clip.y))<.94 && clip.z<1,[w,h,x,z,clip.toArray()].join('/'));
      const {ox,oy,kx,ky}=juego.planoPantalla;
      const u=(ox+kx*(vertical?z:x))/w,v=(oy+ky*(vertical?-x:z))/h;
      assert.ok(u>.04&&u<.96&&v>.04&&v<.96,[w,h,x,z,u,v].join('/'));
    }
    for(const lado of [-1,1]){
      const linea=lado*campo.largo/2;
      p.set(linea-lado*campo.penal,.11,0);v.set(0,0,0);
      juego.estado='reanudar';juego.reanuda={tipo:'penal'};
      tv.userData.primera=true;arcade.reiniciar();cuadro();
      enPlano(p.x-lado*.5,0);
      for(const signo of [-1,1])enPlano(linea,signo*campo.arco.ancho/2);
      juego.estado='juego';juego.balon.dueno=atacante;atacante.ataca=lado;
      const acerca=zoomDeJugada(juego,campo);
      assert.ok(acerca>.12);
      juego.zoomAuto=false;
      assert.equal(zoomDeJugada(juego,campo),0);
      tv.userData.primera=true;arcade.reiniciar();cuadro();
      const k=juego.planoPantalla.kx;
      juego.zoomAuto=true;cuadro();
      assert.ok(tv.userData.zoomJugada>0&&tv.userData.zoomJugada<acerca);
      assert.ok(juego.planoPantalla.kx>k&&juego.planoPantalla.kx<k*(1+acerca));
      for(let i=0;i<60;i++)cuadro();
      assert.ok(juego.planoPantalla.kx>k*1.1);
      enPlano(p.x,0);
      juego.balon.dueno=null;v.set(-lado*24,4,0);
      for(let i=0;i<60;i++){p.x+=v.x*dt;cuadro()}
      assert.ok(tv.userData.zoomJugada<0&&juego.planoPantalla.kx<k);
      reducir.matches=true;cuadro();
      assert.equal(tv.userData.zoomJugada,0);
      assert.equal(juego.planoPantalla.kx,k);
      reducir.matches=false;
    }
  }
}
console.log('Zoom TV y Arcade, penales en ambos arcos, pases largos, modo estable y movimiento reducido OK');

const {crearRepeticion}=await import('../src/juego/repeticion.js');
const {Object3D}=await import('three');
globalThis.document={createElement:()=>({}),body:{append(){},classList:{add(){},remove(){},contains(){return false}}}};
for(const [fps,lado] of [[15,-1],[30,1],[60,-1],[120,1]]){
  globalThis.innerWidth=lado===1?1280:390;
  globalThis.innerHeight=lado===1?720:844;
  const partido={todos:[],balon3d:new Object3D(),marca:{},detalle(){},tGol:9,estado:'juego'};
  const raiz=new Object3D(), cuerpo=new Object3D();
  raiz.add(cuerpo);
  partido.todos.push({cuerpo:{raiz,cuerpo}});
  const hooks={},eventos={on:(id,fn)=>{hooks[id]=fn}};
  const planos=[];
  const renderer={shadowMap:{},setViewport(){},setScissorTest(){},render(_,cam){
    cam.updateMatrixWorld();
    const punto=partido.balon3d.position.clone().project(cam);
    assert.ok(Math.abs(punto.x)<.95 && Math.abs(punto.y)<.95);
    if(planos.at(-1)!==cam.position.x)planos.push(cam.position.x);
  }};
  let desplazamiento=false;
  const r=crearRepeticion({partido,renderer,escena:{},eventos,dibujarRepeticion(cam){
    if(cuerpo.position.x>.08)desplazamiento=true;
    renderer.render({},cam);
  }});
  for(let i=0;!r.activo && i<=fps*11;i++){
    partido.t=i/fps;
    if(i===fps*9){partido.estado='gol';hooks.gol({equipo:lado>0?0:1})}
    partido.balon3d.position.set(lado*Math.min(33,Math.max(0,32+(partido.t-9)*24)),.35,1);
    cuerpo.position.x=partido.t>8 && partido.t<9 ? .1 : 0;
    r.tomar();
  }
  assert.ok(r.activo);
  let n=0;
  while(r.activo && n<fps*12){r.ver(1/fps);n++}
  assert.ok(!r.activo && n/fps<5.8 && n/fps>5.2);
  assert.deepEqual(planos,[12*lado,39.3*lado]);
  assert.equal(partido.balon3d.position.x,33*lado);
  assert.ok(desplazamiento && cuerpo.position.x===0);
}
console.log('Repetición a 15, 30, 60 y 120 FPS, dos tomas por gol, pose restaurada y duración entre 5,2 y 5,8 s');
