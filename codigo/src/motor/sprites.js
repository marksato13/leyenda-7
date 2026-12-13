// Futbolistas originales en una cuadrícula de 36 píxeles, con anclaje en los
// botines. Una hoja por jugador, generada a demanda, también sirve al espejar.
const W = 58, H = 48, base = 42, tinta = '#121326';
const pieles = [
  ['#904436','#de8050','#ffc18a','#ffe3aa'],
  ['#7e3935','#c56b44','#f6a06b','#ffd398'],
  ['#552a32','#914436','#ce7951','#f8ad72'],
  ['#793e39','#c66540','#f8ac78','#ffd89d'],
  ['#452430','#763932','#a95b41','#dc885c']
];
const cortes = [
  ['    ########  ','  ##++===++## ',' #+======:::##','#+===::=:::::#','#:==::::::#::#','##:::::##   ##',' #:##::#     #',' #:# ##      #'],
  ['    ######    ','  ##+====###  ',' #+=++===::## ','#+====::::::##','#:==:::##:####','##::###  #   #',' #:##        #',' #:#         #'],
  ['  ###  ####   ',' #+==##+=++## ','#+==+===+===##','#:=::=:::=:::#','#:::::::#::###','##:#:### ##  #',' #::#        #',' #:#         #']
];
const cifras = [0x7b6f,0x2c97,0x73e7,0x73cf,0x5bc9,0x79cf,0x79ef,0x7292,0x7bef,0x7bcf];
function tonos(hex) {
  const c=parseInt(hex.slice(1),16);
  const tono=(k,b)=>'#'+[c>>16,(c>>8)&255,c&255].map(v=>Math.min(255,Math.round(v*k+b)).toString(16).padStart(2,'0')).join('');
  return [tono(.52,7),tono(.78,5),hex,tono(.68,82)];
}
function equipacion(j,e) {
  const local=e.peru&&!j.arquero, id=j.i, mark=+j.numero===7&&j.equipo===0;
  const ropa=tonos(local?e.detalle:e.camiseta);
  return {local,mark,ropa,orla:tonos(local?e.camiseta:e.detalle),
    corto:tonos(e.pantalon),piel:pieles[mark?0:(id*3+j.equipo)%5],
    pelo:mark?['#201926','#403343','#655061']:
      [['#231623','#4f2929','#955336'],['#251926','#3d3040','#65505b'],
       ['#291729','#5f302a','#ac6733'],['#161524','#31263b','#57455b']][(id+j.equipo)%4],
    corte:cortes[mark?0:(id+j.equipo)%3],claro:parseInt(ropa[2].slice(3,5),16)>150};
}

// Cada pose se compone en un búfer reutilizable. Una sola escritura en
// la hoja sustituye cientos de cambios de color y rectángulos de un píxel.
const paletaRGB=new Map();
function cuadro(datos,j,kit,gesto,fase,paso,ritmo,espalda,espejo) {
  datos.fill(0);
  const {local,mark,ropa,orla,corto,piel,pelo,corte,claro}=kit;
  const gol=gesto==='gol'||gesto==='alas'||gesto==='puno'||gesto==='saludo'||gesto==='dupla',triste=gesto==='triste', tiro=gesto==='tiro',
    barrida=gesto==='barrida', vuelo=gesto==='estirada',finta=gesto==='finta'||gesto==='hombro'||gesto==='abrazo';
  const arco=Math.sin(Math.PI*fase), ciclo=Math.sin(paso);
  const salto=gol?Math.round(arco*5):0;
  const hundir=triste?2:finta?2:barrida?6:vuelo?5:0;
  const y=-12-salto+hundir-Math.round(Math.abs(ciclo)*ritmo);
  const inclina=barrida?-6:vuelo?9:triste?2:tiro?Math.round(2-4*arco):finta?-3:Math.round(2*ritmo);
  const hombro=y+(vuelo?-4:barrida?-8:-10);
  const cx=inclina+(vuelo?6:triste?2:1);
  const cy=hombro-14+(vuelo?5:triste?3:0);
  function px(x,y,c,w=1,h=1){
    let rgb=paletaRGB.get(c);
    if(rgb===undefined){
      rgb=parseInt(c.length===4?c.slice(1).replace(/./g,'$&$&'):c.slice(1),16);
      paletaRGB.set(c,rgb);
    }
    x=Math.round(x)+W/2;y=Math.round(y)+base;
    for(let fila=Math.max(0,y);fila<Math.min(H,y+h);fila++){
      let i=(fila*W+Math.max(0,x))*4;
      for(let u=Math.max(0,x);u<Math.min(W,x+w);u++){
        datos[i++]=rgb>>16;datos[i++]=(rgb>>8)&255;
        datos[i++]=rgb&255;datos[i++]=255;
      }
    }
  }
  function matriz(x,y,filas,paleta) {
    for(let v=0;v<filas.length;v++)for(let u=0;u<filas[v].length;u++){
      const c=paleta[filas[v][u]];
      if(c)px(x+u,y+v,c);
    }
  }
  // Tubos de ancho discreto con una luz cenital común, sin suavizado vectorial.
  function tramo(x1,y1,x2,y2,ancho,colores,oscuro) {
    const n=Math.ceil(Math.max(1,Math.abs(x2-x1),Math.abs(y2-y1)));
    for(let k=-1;k<=1;k++){
      const d=ancho-2*k, color=k<0?tinta:colores[oscuro?k:1+k];
      for(let u=0;u<=n;u++){
        const x=x1+(x2-x1)*u/n, v=y1+(y2-y1)*u/n;
        px(x-(d-1)/2,v-(d-1)/2,color,d,d);
      }
    }
  }
  function pierna(s) {
    const lejos=s===1, swing=ciclo*s*ritmo;
    let rodilla=2*s+1+3*swing, alto=y+5-Math.max(0,swing)*2;
    let pie=2*s+5*swing, tobillo=-3-salto-ritmo*Math.max(0,-Math.cos(paso)*s)*4;
    if(tiro&&!lejos){pie=-6+18*arco;tobillo=-5-7*arco;rodilla=5;alto=y+3}
    if(gol){pie=s*(3+.4*salto);rodilla=s*3;alto=y+4;tobillo-=salto*.45}
    if(barrida||vuelo){
      const dir=vuelo?-1:1;
      rodilla=dir*6;alto=y+(lejos?-2:2);
      pie=dir*12;tobillo=vuelo?y+3*s:y+3-s*2;
    }
    if(finta){pie+=s*3;rodilla+=s*2}
    tramo(2*s,y+1,rodilla,alto,3,piel,lejos);
    tramo(rodilla,alto+1,pie,tobillo,3,ropa,lejos);
    px(rodilla-1,alto+1,orla[lejos?1:2],3);
    matriz(Math.round(pie)-2,Math.round(tobillo),['####  ','#==+##','#:=::#',' #### '],
      {'#':tinta,'=':lejos?'#36314e':'#494568','+':'#f7edf3',':':mark?'#ffb329':orla[2]});
  }
  function brazo(s) {
    const lejos=s===1, swing=-s*ciclo*ritmo;
    const ax=inclina+4*s+(vuelo?2:0), ay=hombro+2;
    let ex=ax+2*s+swing*4,ey=ay+4,mx=ex+Math.max(0,swing*4),my=ey+3-4*Math.abs(swing);
    if(gol){ex=ax+5*s;ey=ay-3;mx=ex+s*(3-2*arco);my=ey-4-2*arco}
    if(triste){ex=ax+s;mx=ex;my=ey+4}
    if(tiro||finta||barrida){ex=ax+4*s;ey=ay+2;mx=ex+3*s;my=ey-2*s}
    if(gesto==='alas'||gesto==='abrazo'){ex=ax+5*s;ey=ay;mx=ex+4*s;my=ey-2*arco}
    if(gesto==='hombro'){ex=ax+3*s;ey=ay+3*s;mx=ex+s;my=ey+s*arco*4}
    if(gesto==='saludo'||gesto==='puno'){
      if(s<0){ex=ax-3;ey=ay-3;mx=gesto==='saludo'?ax+1:ex;my=ey-(gesto==='saludo'?1:4+arco*2)}
      else{ex=ax+2;ey=ay+3;mx=ax;my=ey+2}
    }
    if(gesto==='dupla'&&fase<.5){ex=ax+2*s;ey=ay+3;mx=ax-7*s;my=ay}
    if(vuelo){ex=ax+8;ey=ay-5*s;mx=inclina+16;my=ey-2}
    if(!lejos && swing>0){mx-=2*swing;my+=1}
    const mano=j.arquero?['#4b6796','#89bfd3','#e6fcff','#ffffff']:piel;
    tramo(ex,ey,mx,my,3,mano,lejos);
    tramo(ax,ay,ex,ey,3,ropa,lejos);
    px(ex-1,ey,mark&&!lejos?'#ffb020':orla[2],3);
    px(mx-1,my-1,mano[lejos?1:2],3,3);
    px(mx,my-1,mano[3],2);
  }
  pierna(1);brazo(1);pierna(-1);
  matriz(-6,y-2,[' ########## ','#++++++++++#','#::::::::::#','#::===::===#','#=::=##:::=#',' ####  #### '],
    {'#':tinta,'=':corto[1],':':corto[2],'+':corto[3]});
  if(vuelo)tramo(0,y-1,inclina,hombro,8,ropa,false);
  const largo=y-hombro;
  for(let i=0;i<largo;i++){
    const x=Math.round(inclina*(1-i/largo)), v=hombro+i;
    const r=i===0?4:5;
    px(x-r-1,v,tinta,2*r+2);
    px(x-r,v,ropa[1],r*2);
    px(x-r+2,v,ropa[i===largo-1?0:2],r*2-3);
    if(i<3)px(x+2,v,ropa[3],2);
    if(local&&!espalda)px(x+Math.round(2-i*.77),v,orla[i===largo-1?0:2],3);
    else if(i===1)px(x-3,v,orla[1],6);
    else if(i===2)px(x-2,v,orla[2],4);
  }
  if(!vuelo&&(espalda||mark||!local)){
    const digitos=String(j.numero).slice(-2);
    const x0=Math.round(inclina*.45)+(espalda?-2*digitos.length:mark?1:digitos.length===1?-1:-3);
    const numero=claro?tinta:'#fff8e9';
    for(let n=0;n<digitos.length;n++){
      const map=cifras[digitos[n]];
      for(let i=0;i<15;i++)if(map&(1<<(14-i))){
        const columna = n*4+i%3;
        px(x0+(espejo?digitos.length*4-2-columna:columna),hombro+3+Math.floor(i/3),numero);
      }
    }
  }
  brazo(-1);
  // Cabeza en tres cuartos, con una ceja y una sonrisa que cambian en el gol.
  const paleta={'#':tinta,'a':piel[0],'b':piel[1],'c':piel[2],'d':piel[3],
    '+':pelo[2],'=':pelo[1],':':pelo[0],'w':'#ffffee'};
  const cara=[
    '  ##########  ',
    ' #::::::::::# ',
    ' #::::::::::# ',
    ' #::::::::::# ',
    ' #::::bccccd# ',
    ' #:::bcccccd# ',
    ' #::bccccccc# ',
    ' ##:bc##cc### ',
    '#bc:bccw#ccw# ',
    '#acbbcww#ccw# ',
    ' ##bbcccccccd#',
    '  #abcccccdd# ',
    '   #abb####c# ',
    '    #abbbbc#  ',
    '     ######   '
  ];
  if(gol){cara[7]=' ##:bcc#ccc## ';cara[11]='  #abc#wwww## ';cara[12]='   #ab##aa### '}
  if(triste){cara[7]=' ##:bccc#cc## ';cara[8]='#bc:bcc#cccwc#';cara[9]='#acbbc###cc###';cara[12]='   #abbc##cc# '}
  if(espalda){
    cara.splice(5,9,' #::::::::::# ',' #::::::::::# ','##::::::::::##',
      '#b::::::::::b#','#c#::::::::#c#',' ##:::::::### ','  #a::::::ab# ','   #aa::aab#  ','    #aaaaa#   ');
  }
  matriz(cx-7,cy,cara,paleta);
  matriz(cx-7,cy,corte,paleta);
}

// Cuatro orientaciones para cada una de las 17 poses de carrera.
// Conservar siempre esas celdas evita redibujar al equipo tras un festejo.
const CORRER=68, CELDAS=120;
const gestos=['gol','triste','tiro','barrida','estirada','finta','alas','puno','saludo','hombro','abrazo','dupla'];
export function crearSprites() {
  const hojas=new WeakMap();
  let pose;
  return function dibujar(ctx,j,x,y,alto,e) {
    let hoja=hojas.get(j);
    if(!hoja || hoja.i!==j.i || hoja.equipo!==j.equipo || hoja.numero!==j.numero ||
       hoja.arquero!==j.arquero || hoja.camiseta!==e.camiseta || hoja.pantalon!==e.pantalon ||
       hoja.detalle!==e.detalle || hoja.peru!==e.peru) {
      const lienzo=document.createElement('canvas');
      lienzo.width=W*10;lienzo.height=H*12;
      hoja={i:j.i,equipo:j.equipo,numero:j.numero,arquero:j.arquero,
        camiseta:e.camiseta,pantalon:e.pantalon,detalle:e.detalle,peru:e.peru,
        kit:equipacion(j,e),lienzo,c:lienzo.getContext('2d'),
        mapa:new Int16Array(CORRER+24*gestos.length).fill(-1),
        claves:new Int16Array(CELDAS).fill(-1),siguiente:CORRER};
      hojas.set(j,hoja);
    }
    const especial=e.gesto&&e.gesto!=='normal'?gestos.indexOf(e.gesto):-1;
    const normal=especial<0,gesto=normal?'normal':e.gesto;
    const ritmo=normal?(e.corre>.68?1:e.corre>.05?.6:0):0;
    const paso=ritmo?Math.round(e.paso*4/Math.PI)&7:0;
    const fase=normal?0:gesto==='triste'?0:Math.round(Math.min(1,Math.max(0,e.fase||0))*5);
    const vista=(e.espalda?2:0)+(e.cara<0?1:0);
    const zancada=ritmo===0?0:paso+(ritmo===1?9:1);
    const clave=vista+(normal?4*zancada:CORRER+especial*24+fase*4);
    let celda=hoja.mapa[clave];
    if(celda===-1){
      const c=hoja.c;
      celda=normal?clave:hoja.siguiente++;
      if(hoja.siguiente===CELDAS)hoja.siguiente=CORRER;
      const previa=hoja.claves[celda];
      if(previa!==-1)hoja.mapa[previa]=-1;
      hoja.claves[celda]=clave;
      pose??=c.createImageData(W,H);
      cuadro(pose.data,j,hoja.kit,gesto,fase/5,paso*Math.PI/4,ritmo,!!e.espalda,e.cara<0);
      c.putImageData(pose,celda%10*W,Math.floor(celda/10)*H);
      hoja.mapa[clave]=celda;
    }
    const k=alto/36;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(Math.round(x),Math.round(y));
    if(e.cara<0)ctx.scale(-1,1);
    ctx.drawImage(hoja.lienzo,celda%10*W,Math.floor(celda/10)*H,W,H,
      -Math.round(W*k/2),-Math.round(base*k),Math.round(W*k),Math.round(H*k));
    ctx.restore();
  };
}
