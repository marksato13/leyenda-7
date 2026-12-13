import { EQUIPOS, PATROCINADORES } from '../config.js';

const marino='#101d35',rojo='#c31434',papel='#fff6e7',oro='#ffce67';
const W=1080,H=1350;

// La postal solo admite imágenes de mapa de bits incluidas en el propio HTML.
function cargarLogo(marca){
  if(!/^data:image\/(?:png|webp|jpe?g);base64,/i.test(marca?.imagen))return null;
  return new Promise(resolve=>{
    const imagen=new Image();
    imagen.onload=()=>resolve(imagen.naturalWidth&&imagen.naturalHeight?{imagen,fondo:marca.fondo}:null);
    imagen.onerror=()=>resolve(null);
    imagen.src=marca.imagen;
  });
}

function cartel(c,partido,datos,posesion){
  const [a,b]=partido.marcador;
  const n=partido.equipos[0].length;
  function caja(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function texto(s,x,y,t,color,alinear='center',max=W,peso=900,cursiva=false){
    c.font=(cursiva?'italic ':'')+peso+' '+t+'px "Segoe UI",Arial,sans-serif';
    c.fillStyle=color;c.textBaseline='middle';c.textAlign=alinear;
    c.fillText(String(s),x,y,max);
  }
  function poligono(puntos,color){
    c.beginPath();c.moveTo(...puntos[0]);
    for(let i=1;i<puntos.length;i++)c.lineTo(...puntos[i]);
    c.closePath();c.fillStyle=color;c.fill();
  }
  function circulo(x,y,r,color,ancho=0){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(ancho){c.strokeStyle=color;c.lineWidth=ancho;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function camiseta(x,y,e){
    c.save();c.translate(x,y);
    poligono([[-19,-19],[-7,-23],[0,-17],[7,-23],[19,-19],[32,-5],[21,4],[17,-1],
      [17,24],[-17,24],[-17,-1],[-21,4],[-32,-5]],e.camiseta);
    c.strokeStyle='#fff8e5';c.lineWidth=2.5;c.lineJoin='round';c.stroke();
    c.clip();
    poligono([[-20,-20],[-10,-20],[20,8],[20,18]],e.detalle);
    caja(-17,18,34,3,e.detalle);c.restore();
  }

  // Cabecera y firma.
  caja(0,0,W,H,papel);
  caja(0,0,W,12,rojo);
  texto('LEYENDA',58,70,60,marino,'left',258,900,true);
  poligono([[335,35],[399,35],[383,104],[319,104]],rojo);
  texto('7',357,68,64,'#fff','center',53,900,true);
  texto('MARK',1018,53,39,rojo,'right',255,900,true);
  texto('Lima, Perú',1018,93,25,marino,'right',270,700);

  // Plano de la cancha detrás del marcador, con dos bandas diagonales.
  c.save();c.beginPath();c.rect(0,130,W,459);c.clip();
  caja(0,130,W,459,marino);
  poligono([[0,130],[200,130],[0,540]],rojo);
  poligono([[W,589],[W-200,589],[W,179]],rojo);
  for(let i=0;i<3;i++){
    const d=224+i*21;
    poligono([[d,130],[d+8,130],[d-218,589],[d-226,589]],'#ffefe02e');
    poligono([[W-d,589],[W-d-8,589],[W-d+218,130],[W-d+226,130]],'#ffefe02e');
  }
  caja(538,130,4,459,'#fff2de18');
  circulo(540,353,151,'#fff2de18',4);
  circulo(540,353,128,'#fff2de0b');
  for(const x of [0,W]){
    const s=x?-1:1;
    c.lineWidth=3;c.strokeStyle='#fff2de30';
    c.strokeRect(x,246,107*s,215);c.strokeRect(x,299,41*s,110);
    circulo(x+72*s,353,4,'#fff2de44');
  }
  caja(355,166,370,54,oro);
  texto('RESULTADO FINAL',540,192,29,marino,'center',334);
  for(const [i,x] of [[0,273],[1,807]]){
    texto(i?b:a,x,339,230,papel,'center',325);
    camiseta(x,468,EQUIPOS[i]);
    texto(EQUIPOS[i].nombre.toLocaleUpperCase('es-PE'),x,535,47,papel,'center',415,900,true);
  }
  caja(500,340,80,19,oro);
  c.restore();

  // Valores reales y barras relativas por categoría. El 0–0 deja la pista vacía.
  caja(0,589,W,74,rojo);
  texto(n+' CONTRA '+n,64,625,30,'#fff','left',310);
  texto(partido.textoReloj,540,625,37,'#fff','center',260);
  texto(partido.campo.largo+' × '+partido.campo.ancho+' m',1016,625,30,'#fff','right',310);
  const filas=[['Posesión',posesion],...['Pases','Remates','Quites','Atajadas'].map(k=>[k,datos[k]])];
  for(const [i,[nombre,par]] of filas.entries()){
    const y=714+i*91, [izq,der]=par, suma=izq+der;
    const sufijo=i===0?' %':'';
    texto(izq+sufijo,68,y,42,rojo,'left',200);
    texto(nombre.toUpperCase(),540,y,30,marino,'center',500,800);
    texto(der+sufijo,1012,y,42,marino,'right',200);
    caja(68,y+34,944,10,'#dfd8cd');
    if(suma>0){
      const corte=Math.round(944*izq/suma),hueco=izq&&der?4:0;
      caja(68,y+34,corte-hueco,10,rojo);
      caja(68+corte+hueco,y+34,944-corte-hueco,10,marino);
    }
  }
  caja(0,1162,W,H-1162,'#fff');
  caja(0,1334,W,16,marino);
  caja(0,1334,W*.33,16,rojo);
  return texto;
}

export async function guardarPostal(partido,datos,posesion){
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw new Error('No se pudo crear la postal.');
  // Tomar el resultado antes de esperar los logos por si se inicia la revancha.
  const nombre='LEYENDA-7-'+partido.marcador.join('-')+'-'+Date.now()+'.png';
  const texto=cartel(c,partido,datos,posesion);
  const logos=(await Promise.all(PATROCINADORES.map(cargarLogo))).filter(Boolean);
  if(logos.length){
    const filas=Math.ceil(logos.length/6),columnas=Math.ceil(logos.length/filas);
    const w=978/columnas,h=146/filas;
    logos.forEach(({imagen,fondo},i)=>{
      const fila=Math.floor(i/columnas),cantidad=Math.min(columnas,logos.length-fila*columnas);
      const x=540+(i%columnas+.5-cantidad*.5)*w,y=1175+h*(fila+.5);
      const escala=Math.min(w*.82/imagen.naturalWidth,h*.78/imagen.naturalHeight);
      const a=imagen.naturalWidth*escala,b=imagen.naturalHeight*escala;
      c.fillStyle=fondo||'#fff';c.fillRect(x-w*.47,y-h*.46,w*.94,h*.92);
      c.drawImage(imagen,x-a/2,y-b/2,a,b);
    });
  }else texto('MARK  ·  LIMA, PERÚ',540,1249,43,marino,'center',940,900,true);
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!png)throw new Error('No se pudo guardar la postal.');
  const enlace=document.createElement('a');
  const url=URL.createObjectURL(png);
  enlace.href=url;enlace.download=nombre;
  document.body.append(enlace);
  try{enlace.click()}finally{
    enlace.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
}
