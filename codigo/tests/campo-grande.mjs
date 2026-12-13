/** Canchas independientes, reglas y partidos al alternar formatos. */
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({
  resolve(url,ctx,next) {
    if (url==='three') return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true};
    return next(url,ctx);
  },
  load(url,ctx,next) {
    if(url.endsWith('/cuerpo.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearCuerpo=()=>({raiz:new Group()}),animar=()=>{},elegirDetalle=()=>{}"};
    if(url.endsWith('/balon3d.js')) return {format:'module',shortCircuit:true,
      source:"import {Group} from 'three';export const crearBalon3d=()=>new Group()"};
    return next(url,ctx);
  }
});
const {Partido}=await import('../src/juego/partido.js');
const {Scene}=await import('three');
const { CANCHA7, CANCHA11 } = await import('../src/config.js');
const partido = () => new Partido(new Scene(),{emitir(){}});
const p=partido(), siete=partido(), dt=1/120;
siete.reiniciar();
function iniciar(forma) {
  p.alinear(forma);
  p.reglasPro=true;
  p.reiniciar();
  p.estado='juego';
  p.balon.quieto=false;
}
for (const forma of ['433','231','442','321','222']) {
  const once=forma==='433'||forma==='442', campo=once?CANCHA11:CANCHA7;
  const L=campo.largo/2, W=campo.ancho/2;
  iniciar(forma);
  assert.equal(p.campo,campo);
  assert.equal(p.balon.campo,campo);
  assert.equal(siete.balon.campo,CANCHA7);
  assert.equal(siete.todos.length,14);
  assert.equal(p.todos.length,once?22:14);
  assert.equal(p.equipos[0][6].numero,7);
  const b=p.balon;
  for(const e of [0,1]) {
    const a=e?-1:1, atacante=p.equipos[e][4], defensa=p.equipos[1-e][3];
    if (once) {
      // Ni las bandas ni los postes del campo pequeño deben seguir activos.
      iniciar(forma);
      b.p.set(a*31.95,.8,3.06);
      b.v.set(a*25,0,0);
      assert.equal(b.paso(dt).length,0);
      assert.equal(b.dentroArco,0);
      b.p.set(a*35,.8,23);
      p.reglas();
      assert.equal(p.estado,'juego');
      // El receptor puede perseguir la caída más allá del antiguo límite.
      b.p.set(a*30,.11,21);
      b.v.set(a*9,6,0);
      p.dosLocal=true;
      p.asignarReceptor(atacante);
      p.dosLocal=false;
      assert.ok(a*p.caidaPase.x>38);
    }
    iniciar(forma);
    b.ultimo=atacante;
    b.p.set(a*(L-.05),campo.arco.alto-.22,campo.arco.ancho/2-.32);
    b.v.set(a*25,0,0);
    b.paso(dt);
    p.reglas();
    assert.equal(p.marcador[e],1);
    assert.equal(p.estado,'gol');
    iniciar(forma);
    b.ultimo=defensa;
    b.p.set(a*(L+.2),.11,6);
    p.reglas();
    assert.equal(p.reanuda.tipo,'corner');
    assert.equal(p.reanuda.x,a*(L-.4));
    assert.equal(p.reanuda.z,W-.4);
    iniciar(forma);
    b.ultimo=atacante;
    b.p.set(a*(L+.2),.11,6);
    p.reglas();
    assert.equal(p.reanuda.tipo,'meta');
    assert.equal(p.reanuda.x,a*(L-(once?campo.meta:4)));
    iniciar(forma);
    b.ultimo=atacante;
    b.p.set(0,.11,a*(W+.2));
    p.reglas();
    assert.equal(p.reanuda.tipo,'banda');
    assert.equal(p.reanuda.z,a*(W-.15));
    iniciar(forma);
    atacante.p.set(a*(L-campo.area.largo+.3),0,campo.area.ancho/2-.3);
    defensa.p.copy(atacante.p);
    b.dueno=b.ultimo=atacante;
    p.sancionar(defensa,atacante);
    assert.equal(p.reanuda.tipo,'penal');
    assert.equal(b.p.x,a*(L-campo.penal));
    assert.equal(p.equipos[1-e][0].p.x,a*L);
    if (once) for (const j of p.todos) {
      if(!j.arquero && j!==p.reanuda.sacador){
        assert.ok(j.distA(b.p.x,0)>=campo.circulo);
        assert.ok(a*j.p.x<L-campo.area.largo);
      }
      if(j.arquero && j.equipo===e)assert.equal(j.p.x,-a*(L-2));
      for(const otro of p.todos)if(otro!==j)assert.ok(j.distA(otro.p.x,otro.p.z)>2);
      assert.ok(p.equipos[e].some(o=>!o.arquero && o.p.x*a<0));
    }
  }
}
// El rival no puede presionar hasta el primer toque. También se comprueba
// tras un gol, con el segundo mando intentando entrar al círculo central.
for (const forma of ['433','442']) {
  p.alinear(forma);
  p.titular=10;
  p.dosLocal=true;
  p.reiniciar();
  for (const e of [0,1]) {
    if(e===1) {
      p.estado='gol'; p.tGol=p.t-3.4; p.equipoGol=0;
      p.paso(dt);
    }
    const ctl=e?p.segundo:p.mando, rival=e?p.mando:p.segundo;
    const s=p.reanuda.sacador;
    assert.equal(s.equipo,e);
    rival.dir.set(s.ataca,0,0);
    const posiciones=p.todos.map(j=>j.p.clone());
    const reloj=p.reloj;
    for (let i=0;i<4*120;i++) {
      p.paso(dt);
      for (const [k,j] of p.todos.entries()) if (j!==s) {
        assert.ok(j.p.equals(posiciones[k]));
        assert.ok(j.ataca*j.p.x<0);
        if(j.equipo!==e)assert.ok(j.distA(0,0)>p.campo.circulo);
        for(const otro of p.todos)if(otro!==j)assert.ok(j.distA(otro.p.x,otro.p.z)>2);
      }
    }
    assert.equal(p.reloj,reloj);
    assert.equal(p.balon.dueno,s);
    if(e)ctl.dir.set(s.ataca,0,0);else ctl.pase=true;
    for(let i=0;i<80;i++)p.paso(dt);
    assert.equal(p.saqueCentro,null);
    assert.ok(p.reloj>reloj);
    assert.ok(Math.hypot(p.balon.p.x,p.balon.p.z)>.3);
    ctl.dir.set(0,0,0);rival.dir.set(0,0,0);
  }
}
p.dosLocal=false;
p.titular=6;
for (const forma of ['433','442','231']) {
  p.alinear(forma);
  p.reiniciar();
  p.autopiloto=true;
  for(let i=0;i<30*120;i++) p.paso(dt);
  assert.ok(p.reloj>5);
  for (const j of p.todos) {
    assert.ok(Math.abs(j.p.x)<=p.campo.largo/2+2.6);
    assert.ok(Math.abs(j.p.z)<=p.campo.ancho/2+2.1);
  }
}
// Presión voluntaria, dirección prioritaria y posesión efectiva.
for(const forma of ['231','433']){
  iniciar(forma);
  const j=p.activo,r=p.equipos[1][4];
  p.saqueCentro=null;p.autopiloto=false;p.fijo=0;
  j.p.set(-6,0,0);r.p.set(1,0,0);
  p.balon.dueno=r;p.balon.p.set(.6,.11,0);
  p.mando.presion=true;p.mando.dir.set(0,0,0);
  p.controlUsuario(dt);
  assert.ok(j.quiere.x>0 && !j.accion && j.sprint);
  p.mando.dir.set(0,0,-1);p.controlUsuario(dt);
  assert.ok(j.quiere.z<0 && j.quiere.x===0);
  p.mando.presion=false;p.mando.dir.set(0,0,0);
  p.paso(dt,.04);
  assert.deepEqual(p.porcentajes,[0,100]);
  p.reiniciar();assert.deepEqual(p.porcentajes,[0,0]);
  const a=p.equipos[0][0],m=p.equipos[0][3];
  a.p.set(-15,0,0);m.p.set(0,0,1);
  p.balon.dueno=a;a.sostiene=true;
  p.saqueArquero(a,null,m);assert.equal(p.receptor,m);
}
console.log('Campos 7 y 11 independientes, alternancia, caída, goles, córners, saques, penales y simulaciones OK');

// Opcional por el coste de ejecutar más de 648 000 pasos de física por partido.
if(process.argv.includes('--completo')){
  const {sembrar}=await import('../src/motor/rng.js');
  const {writeFileSync,mkdirSync}=await import('node:fs');
  const destino=new URL('../docs/evidencias/partido/',import.meta.url);
  mkdirSync(destino,{recursive:true});
  for(const semilla of [2026,2027,2028]){
    const registro={};
    const a=new Partido(new Scene(),{emitir(nombre,d){
      registro[nombre]=(registro[nombre]||0)+1;
      if(nombre==='tarjeta')registro[d.color]=(registro[d.color]||0)+1;
    }});
    a.alinear('433');a.duracion=5400;a.autopiloto=true;a.dosTiempos=true;a.reglasPro=true;a.reiniciar();
    if(semilla!==2026)sembrar(semilla);
    let pasos=0,descanso;
    while(a.estado!=='final'&&pasos<960000){
      a.paso(dt);
      if(!a.segundaParte&&a.reloj>=2700&&a.estado==='juego'){
        assert.equal(a.textoReloj,'45:00');
        descanso=a.marcador.slice();a.segundaParte=true;a.saqueInicial(1);
        for(const j of a.todos)if(!j.expulsado)j.energia=Math.min(1,j.energia+.25);
      }
      if(++pasos%2400===0)for(const j of a.todos)assert.ok(Number.isFinite(j.p.x+j.p.z));
    }
    const datos={semilla,reloj:a.textoReloj,estado:a.estado,posesion:a.porcentajes,descanso,marcador:a.marcador,pasos,registro};
    assert.equal(a.textoReloj,'90:00');assert.equal(registro.final,1);
    assert.equal(a.marcador[0]+a.marcador[1],registro.gol||0);
    assert.equal(a.porcentajes[0]+a.porcentajes[1],100);
    assert.ok(descanso);
    const nombre=semilla===2026?'simulacion-90.json':'simulacion-90-'+semilla+'.json';
    console.log(JSON.stringify(datos));writeFileSync(new URL(nombre,destino),JSON.stringify(datos,null,2));
  }
}
