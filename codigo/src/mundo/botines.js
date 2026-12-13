// Horma en milímetros, desde el talón hacia la punta. El eje del antepié se
// desplaza hacia el dedo gordo. Cada sección describe Z, centro X, semiancho,
// altura de la placa y altura total del cuero.
const horma = [
  [-75, 0, 5,16,47], [-71, 0,18,13,68], [-62, 0,31,11,79],
  [-46, 0,38,11,88], [-24, 0,41,11,93], [ -4, 0,41,12,94],
  [ 20, 1,40,14,99], [ 40, 3,39,16,96], [ 61, 5,40,16,87],
  [ 84, 6,44,13,76], [107, 6,48,11,66], [131, 5,50,11,59],
  [153, 3,49,12,54], [172,-1,44,15,51], [188,-6,35,19,47],
  [199,-9,22,23,43], [205,-10,5,27,37]
];

export function botines(b) {
  const lejos=b.lejos, filas=lejos ? horma.filter((_,i)=>i%2===0) : horma;
  const {sin,cos,PI}=Math, pasos=lejos?6:14;
  const hilo='#edf4ff', grafito='#192232';
  for(const lado of [1,-1]){
    const hueso=lado>0?'tobilloI':'tobilloD';
    const vert=(x,y,z,c,l=1)=>b.vert(lado*(90+x)/1000,y/1000,z/1000,c,l,hueso);
    function tri(i,j,k){
      if(lado>0)b.tri(i,j,k);else b.tri(i,k,j);
    }
    function coser(anillos,cerrar=false){
      for(let j=1;j<anillos.length;j++){
        const a=anillos[j-1],d=anillos[j];
        for(let i=0;i<a.length-(cerrar?0:1);i++){
          const k=(i+1)%a.length;
          tri(a[i],a[k],d[i]);tri(d[i],a[k],d[k]);
        }
      }
    }
    const serie=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
    // El cuero, la lengüeta y los bordados usan la misma sección. La altura
    // del empeine cae hacia el metatarso y queda un arco bajo el mediopié.
    function perfil(z){
      const i=filas.findIndex(p=>p[0]>=z);
      if(i<=0)return filas[i===0?0:filas.length-1];
      const p=filas[i-1],q=filas[i],t=(z-p[0])/(q[0]-p[0]);
      return p.map((k,j)=>k+(q[j]-k)*t);
    }
    function cuero(f,u,relieve=0){
      const [z,x,w,y,alto]=f,a=u*PI;
      return [x+(w+relieve)*cos(a),y+7+(alto-y-7+relieve)*Math.pow(Math.max(0,sin(a)),.78),z];
    }
    const anillos=filas.map(f=>{
      const [z,x,w,y]=f;
      const fila=serie(pasos+1,i=>vert(...cuero(f,i/pasos),'BOTA',.72+.34*sin(i*PI/pasos)));
      const placa=lejos ?
        [[-.99,4,'ACENTO'],[-.81,0,'SUELA'],[.81,0,'SUELA'],[.99,4,'ACENTO']] :
        [[-1.018,6,'ACENTO'],[-1.016,3.8,'ACENTO'],[-.985,3,'SUELA'],[-.883,0,'SUELA'],
         [.883,0,'SUELA'],[.985,3,'SUELA'],[1.016,3.8,'ACENTO'],[1.018,6,'ACENTO']];
      for(const [u,dy,c] of placa)fila.push(vert(x+u*w,y+dy,z,c,dy?1:.65));
      return fila;
    });
    coser(anillos,true);
    for(const j of [0,filas.length-1]){
      const [z,x,,y,h]=filas[j],fila=anillos[j],centro=vert(x,(h+y)/2,z,'BOTA',.85);
      for(let i=0;i<fila.length;i++){
        const k=(i+1)%fila.length;
        if(j)tri(centro,fila[i],fila[k]);else tri(centro,fila[k],fila[i]);
      }
    }

    // Contrafuerte envolvente, borde acolchado y media dentro del talón.
    // La última hilera se mete en la malla de la pierna al flexionar el pie.
    const caña=[
      [64,34,39,'BOTA',.72], [83,41,50,'BOTA',.97], [91,40,47,'BOTA',1],
      [93,39,46,'ACENTO',1], [96,38,44,grafito,.82], [97,36,40,'SUELA',.5],
      [98,35,36,'MEDIA',.62], [113,36,36,'MEDIA',.96], [123,30,30,'MEDIA',1]
    ];
    const n=lejos?8:18;
    coser(caña.filter((_,i)=>!lejos||[0,1,4,6,7,8].includes(i)).map(([y,rx,rz,c,l])=>
      serie(n,i=>{
        const a=i*2*PI/n,f=cos(a);
        return vert(rx*sin(a),y+(y<=97?f*f*9:0),-6+rz*f,c,l);
      })),true);

    // Panel central y dos refuerzos en los ojales. Los cordones se cruzan en
    // dos alturas, cubren la lengüeta y se hunden al entrar en los refuerzos.
    const picos=lejos?[24,63,107,142]:[23,29,38,49,61,73,84,95,107,120,131,143];
    const banda=lejos?[.32,.5,.68]:[.295,.318,.34,.394,.50,.606,.66,.682,.705];
    coser(picos.map(z=>banda.map(u=>{
      const d=Math.abs(.5-u),ribete=d>.173;
      const r=z===143||z===142?.3:ribete?2.15:2.6;
      return vert(...cuero(perfil(z),u,r),ribete?'BOTA':grafito,ribete?1.34:.75);
    })));
    const pares=lejos?3:5;
    for(let j=0;j<pares;j++)for(const dir of [1,-1]){
      const divisiones=lejos?3:7;
      coser(serie(divisiones+1,i=>{
        const t=i/divisiones;
        const a=t-.5, z=48+j*(lejos?32:17)+dir*a*16;
        const u=.5-.384*a,alza=sin(PI*t);
        const [x,y]=cuero(perfil(z),u,2.8+(dir===1?4.7:2.2)*alza);
        if(lejos)return [vert(x,y,z-2,hilo,.88),vert(x,y,z+2,hilo,.88)];
        return serie(5,k=>{
          const ang=k*2*PI/5;
          return vert(x,y+1.3*cos(ang),z+2.05*sin(ang),hilo,.82+.18*cos(ang));
        });
      }),!lejos);
    }
    // Motivo escalonado a ambos lados de la horma. Ribete de contraste
    // alrededor del panel a color y costuras curvas en la puntera.
    const dibujo=[[-61,.085,.112],[-45,.09,.165],[-24,.08,.171],[0,.072,.14],
      [24,.145,.228],[43,.14,.205],[61,.086,.15],[84,.123,.21],
      [105,.132,.185],[132,.106,.117]];
    for(const signo of [1,-1]){
      const filasPanel=dibujo.filter((_,i)=>!lejos||[0,2,3,4,6,7,9].includes(i));
      coser(filasPanel.map(([z,inf,sup])=>{
        const seccion=perfil(z);
        const borde=lejos?[inf,sup]:[inf-.009,inf,(inf+sup)/2,sup,sup+.009];
        if(signo<0)borde.reverse();
        return borde.map((v,i)=>{
          const marco=!lejos&&(i===0||i===borde.length-1);
          return vert(...cuero(seccion,signo>0?v:1-v,lejos?2.1:1.35),marco?hilo:'ACENTO',marco?.7:1.15);
        });
      }));
    }
    if(!lejos)for(const z0 of [145,151,170]){
      coser([0,1.9].map(dz=>serie(13,i=>{
        const u=.09+.82*i/12,z=z0+11*sin(PI*u)+dz;
        return vert(...cuero(perfil(z),u,1.1),'BOTA',dz?.55:1.42);
      })));
    }
    // Topecitos troncocónicos. Anchos en el talón y afinados en la zona
    // de despegue. En apoyo, los cuatro del talón y el metatarso tocan Y=0.
    const tacos=[[-18,-46],[18,-46],[-21,-9],[21,-9],[-25,85],[25,85],
      [-29,117],[29,117],[0,137],[-25,159],[25,159]];
    tacos.forEach(([dx,z],j)=>{
      if(lejos&&[2,3,8].includes(j))return;
      const [,cx,,h]=perfil(z),x=cx+dx;
      const radio=z<0?9:7.9, base=Math.max(0,h-12);
      const capas=lejos?[[base,.7,'ACENTO'],[h+2,1,'SUELA']]:
        [[base,.69,'ACENTO'],[base+3,.74,'ACENTO'],[h+2,1.13,'SUELA']];
      const m=lejos?4:6;
      const taco=capas.map(([y,r,c])=>serie(m,i=>{
        const a=2*PI*i/m+.35;
        return vert(x+radio*r*sin(a),y,z+radio*r*cos(a)*1.15,c,.95);
      }));
      coser(taco,true);
      for(let k=1;k<m-1;k++)tri(taco[0][0],taco[0][k+1],taco[0][k]);
    });
  }
}
