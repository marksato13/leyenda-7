import * as THREE from 'three';
import { CAMPO } from '../config.js';

// Historial visual circular. No se reejecutan reglas, entradas ni eventos de audio.
export function crearRepeticion({partido,renderer,escena,eventos,cine,dibujarRepeticion}){
  const capacidad=150,fechas=new Float64Array(capacidad);
  let objetos, largo, anillo, salida, zancadas, plantilla, esPlano;
  function preparar(){
    if(plantilla===partido.todos&&esPlano===renderer.cpu)return;
    plantilla=partido.todos;esPlano=renderer.cpu;
    objetos=[partido.balon3d];
    for(const j of plantilla){
      objetos.push(j.cuerpo.raiz);
      if(!esPlano){
        // El grupo del cuerpo también se desplaza al rodar en una barrida
        // o estirada. Su posición no forma parte de los huesos.
        if(j.cuerpo.cuerpo)objetos.push(j.cuerpo.cuerpo);
        j.cuerpo.raiz.traverse(o=>{if(o.isBone)objetos.push(o)});
      }
    }
    largo=objetos.length*7;
    anillo=new Float32Array(capacidad*largo);
    salida=new Float32Array(largo);
    zancadas=new Float32Array(capacidad*plantilla.length*4);
    cantidad=primero=0;anterior=-1;
  }
  // Los sprites necesitan la fase de carrera del instante grabado. Las poses
  // del esqueleto se reservan para la repetición en tres dimensiones.
  const gestos=['normal','tiro','barrida','estirada','finta','gol','triste'];
  function guardarMovimiento(indice){
    let k=indice*partido.todos.length*4;
    for(const j of partido.todos){
      const a=j.accion, gol=partido.estado==='gol';
      const gesto=gol?(partido.equipoGol===j.equipo?5:6):a?.tipo==='patada'?1:
        a?.tipo==='barrida'?2:a?.tipo==='estirada'?3:j.fintaHasta>partido.t?4:0;
      zancadas[k++]=j.zancada;
      zancadas[k++]=Math.min(1,Math.hypot(j.v.x,j.v.z)/6);
      zancadas[k++]=gesto;
      zancadas[k++]=gol?partido.t-partido.tGol:gesto===4?1-(j.fintaHasta-partido.t)/.34:
        a?a.t/(gesto===1?a.contacto+.42:.8):0;
    }
  }
  const camara=new THREE.PerspectiveCamera(40,1,.1,240);
  let primero=0,cantidad=0,tiempo=0,pendiente=false,activo=false,lado=1;
  let anterior=-1;
  const etiqueta=document.createElement('button');
  etiqueta.id='repetir';etiqueta.hidden=true;
  etiqueta.textContent='Repetición  ·  Espacio para volver';
  document.body.append(etiqueta);

  function guardar(buffer,base){
    for(const o of objetos){
      o.position.toArray(buffer,base);o.quaternion.toArray(buffer,base+3);base+=7;
    }
  }
  function aplicar(buffer,base){
    for(const o of objetos){
      o.position.fromArray(buffer,base);o.quaternion.fromArray(buffer,base+3);base+=7;
    }
  }
  function salir(){
    if(activo)aplicar(salida,0);
    partido.instanteRepeticion=null;
    for(const j of partido.todos)j.pose2D=null;
    activo=pendiente=false;etiqueta.hidden=true;
    document.body.classList.remove('repeticion');
    cantidad=primero=0;anterior=-1;
  }
  etiqueta.onclick=salir;
  eventos.on('inicio',salir);
  eventos.on('gol',({equipo})=>{
    if(partido.estado!=='gol')return;
    lado=equipo===0?1:-1;
    pendiente=true;
  });
  function tomar(){
    preparar();
    if(partido.t-anterior<.032 || partido.estado==='final')return;
    anterior=partido.t;
    fechas[(primero+cantidad)%capacidad]=anterior;
    if(renderer.arcade)guardarMovimiento((primero+cantidad)%capacidad);
    guardar(anillo,((primero+cantidad)%capacidad)*largo);
    if(cantidad<capacidad)cantidad++;
    else primero=(primero+1)%capacidad;
    if(!pendiente || partido.t-partido.tGol<1.2)return;
    // A 15 FPS el anillo puede contener diez segundos. Mantener el mismo
    // tramo de juego que a 60 FPS y conservar la muestra previa al inicio.
    while(cantidad>2 && fechas[(primero+1)%capacidad]<=partido.tGol-3){
      primero=(primero+1)%capacidad;
      cantidad--;
    }
    guardar(salida,0);
    pendiente=false;activo=true;tiempo=0;
    etiqueta.textContent=document.body.classList.contains('conTacto')?'Repetición · Toca para volver':'Repetición · Espacio para volver';
    etiqueta.hidden=false;
    document.body.classList.add('repeticion');
  }
  function ver(dt){
    tiempo+=dt*.78;
    const inicio=fechas[primero],actual=inicio+tiempo;
    let i=0;
    while(i<cantidad-1 && fechas[(primero+i+1)%capacidad]<=actual)i++;
    if(i>=cantidad-1){salir();return}
    const previo=fechas[(primero+i)%capacidad];
    const fraccion=(actual-previo)/(fechas[(primero+i+1)%capacidad]-previo);
    const base=((primero+i)%capacidad)*largo, proximo=((primero+i+1)%capacidad)*largo;
    aplicar(anillo,base);
    if(renderer.arcade){
      partido.instanteRepeticion=actual;
      let k=((primero+i)%capacidad)*partido.todos.length*4;
      for(const j of partido.todos){
        const pose=j.pose2D??={};
        pose.paso=zancadas[k++];pose.corre=zancadas[k++];
        pose.gesto=gestos[zancadas[k++]];pose.fase=zancadas[k++];
      }
    }
    for(let j=0;j<objetos.length;j++){
      const o=objetos[j],k=proximo+j*7;
      o.position.lerp(destino.fromArray(anillo,k),fraccion);
      o.quaternion.slerp(rotacion.fromArray(anillo,k+3),fraccion);
    }
    partido.marca.visible=false;if(partido.marca2)partido.marca2.visible=false;
    const b=partido.balon3d.position;
    // Dos cámaras fijas al mismo lado del eje de ataque. Un solo corte,
    // antes de la definición, deja ver al arquero y la entrada a la red.
    const remate = actual >= partido.tGol-.95;
    const aspecto = innerWidth/innerHeight;
    const fov = (remate ? 44 : 39) + Math.min(12,Math.max(0,1-aspecto)*20);
    if(camara.aspect!==aspecto || camara.fov!==fov){
      camara.aspect=aspecto;camara.fov=fov;camara.updateProjectionMatrix();
    }
    const campo=partido.campo||CAMPO;
    if(remate)camara.position.set(lado*(campo.largo/2+7.3),5,5.5);
    else camara.position.set(lado*(campo.largo/2-20),campo.largo>64?15:11,campo.ancho/2+4);
    camara.lookAt(b.x,Math.max(b.y,1),b.z);
    const alta=!renderer.cpu && cine?.();
    partido.detalle(camara,!!alta);
    renderer.setViewport(0,0,innerWidth,innerHeight);
    renderer.setScissorTest(false);renderer.shadowMap.needsUpdate=true;
    if(!renderer.cpu && dibujarRepeticion)dibujarRepeticion(camara,dt);
    else if(alta)alta.dibujar(camara,dt);
    else renderer.render(escena,camara);
  }
  const destino=new THREE.Vector3(), rotacion=new THREE.Quaternion();
  return {tomar,ver,salir,get activo(){return activo}};
}
