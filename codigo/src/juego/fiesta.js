// Celebraciones de gol y de fin de partido. Los trofeos son de Liga y Copa.
import { EQUIPOS } from '../config.js';
import { copa7 } from '../motor/copa.js';
import { crearSprites } from '../motor/sprites.js';

export function crearFiesta(p,hud,eventos){
  const copa=new Image();copa.src=copa7;
  const dibujar=crearSprites();
  const equipo=document.createElement('canvas');
  equipo.id='podio7';equipo.width=810;equipo.height=208;equipo.hidden=true;
  hud.querySelector('.acta h2').after(equipo);
  const g=equipo.getContext('2d');
  const reducir=matchMedia('(prefers-reduced-motion: reduce)');
  const gol=document.createElement('div');
  gol.id='gol7';gol.hidden=true;
  gol.setAttribute('role','status');
  gol.innerHTML='<div><b>¡GOL!</b><span></span></div><small></small>';
  hud.append(gol);
  let timer;
  function borrarGol(){gol.hidden=true;gol.querySelectorAll('i').forEach(el=>el.remove())}
  eventos.on('inicio',borrarGol);
  eventos.on('final',borrarGol);
  eventos.on('gol',({equipo:i,minuto,autor})=>{
    if(!p.festejo||p.estado!=='gol')return;
    borrarGol();
    const nombre=autor?.apodo||EQUIPOS[i].corto;
    gol.querySelector('span').textContent=EQUIPOS[i].nombre;
    gol.querySelector('small').textContent=(p.festejo.autogol?'Autogol':!autor?nombre:autor.numero+'  '+nombre)+'   /   '+Math.min(minuto,90)+'′';
    gol.style.setProperty('--banda',EQUIPOS[i].camiseta);
    if(!reducir.matches)for(let n=0;n<42;n++){
      const a=document.createElement('i');
      a.style.cssText='left:calc(50% + '+((n*37)%100)+'vw);background:'+['#ffdd53','#fff',EQUIPOS[i].camiseta][n%3]+
        ';animation-duration:'+(1.78+(n%11)*.1)+'s;animation-delay:'+((n*7)%21*.035)+'s';
      gol.append(a);
    }
    gol.hidden=false;
  });
  function podio(ver){
    clearInterval(timer);
    equipo.hidden=!ver;
    if(!ver)return;
    const titulo=p.titulo||'';
    equipo.setAttribute('aria-label',titulo?'Plantel campeón de '+titulo:'El equipo festeja el triunfo');
    const once=p.equipos[0].length===11;
    const e=EQUIPOS[0],orden=(once?[0,1,2,7,8,6,4,5,3,9,10]:[0,1,2,6,3,4,5]).map(i=>p.equipos[0][i]);
    const centro=(orden.length-1)/2;
    let t=0;
    function pintar(){
      g.setTransform(2,0,0,2,0,0);
      g.clearRect(0,0,405,104);
      g.fillStyle='#294256';g.fillRect(4,88,397,12);
      g.fillStyle='#d1a044';g.fillRect(4,88,397,2);
      for(let i=0;i<orden.length;i++){
        const j=orden[i],kit=j.arquero?e.arquero:e;
        const x=202.5+(i-centro)*(once?35:55),fase=(t+Math.abs(i-centro)*.19)%1;
        g.fillStyle='#091320';g.fillRect(x-19,92,38,4);
        dibujar(g,j,x,94,i===centro?54:once?36:47,{cara:i<=centro?1:-1,espalda:false,
          camiseta:kit.camiseta,pantalon:kit.short,detalle:e.detalle,peru:!j.arquero,
          gesto:'gol',fase,corre:0,paso:0,tiempo:t});
      }
      if(titulo&&copa.naturalWidth)g.drawImage(copa,179,1+Math.sin(t*Math.PI*2)*2,47,47);
      for(let i=0;i<36;i++){
        g.fillStyle=['#ffcd48','#d92441','#fff'][i%3];
        g.fillRect((i*31+t*5)%405,(i*23+t*52)%76,3,2);
      }
      t+=.09;
      if(t>6)clearInterval(timer);
    }
    pintar();
    if(!reducir.matches)timer=setInterval(pintar,90);
  }
  return podio;
}
