// Tejido deportivo, en la pose de reposo del cuerpo. Las franjas conservan
// los colores del uniforme cuando se cambia de club o se equipa al arquero.
export function medias(b) {
  const { pos, zona, ao } = b.base;
  const { sin, cos, abs, PI } = Math;
  const corto=b.zona('SHORT'), borde=b.zona('SHORT_DET');
  const media=b.zona('MEDIA'), vuelta=b.zona('MEDIA_DET'), piel=b.zona('PIEL');
  function paso(a,d,x){
    const t=Math.min(1,Math.max(0,(x-a)/(d-a)));
    return t*t*(3-2*t);
  }
  const mezcla=(x,y,t)=>x+(y-x)*t;
  const peso=y=>1-paso(.86,1,y);
  // Costura curva de la pernera. El delantero gira hacia fuera al subir.
  const costura=y=>1.21+.48*paso(.712,.977,y);
  const ancho=y=>.101+.005*paso(.7,.93,y)-.005*paso(.948,.986,y);
  // Se redondea el tejido bajo cada ribete para que no asomen los triángulos
  // de la superficie original. Se conservan índices, UV y pesos del esqueleto.
  for(let i=0;i<zona.length;i++){
    const k=i*3, lado=Math.sign(pos[k]), x=abs(pos[k]), y=pos[k+1], z=pos[k+2];
    if(zona[i]===media || zona[i]===vuelta){
      const a=Math.atan2(x-.092,z+.007);
      const t=paso(.343,.37,y)*(1-paso(.419,.446,y));
      const rx=.0555-.08*(y-.37), rz=.064-.105*(y-.37);
      const arruga=(.0016*sin(y*183+sin(3*a))+.0008*cos(260*y-2*a))*
        paso(.121,.15,y)*(1-paso(.182,.215,y));
      pos[k]=lado*(mezcla(x,.092+rx*sin(a),t)+arruga*sin(a));
      pos[k+2]=mezcla(z,-.007+rz*cos(a),t)+arruga*cos(a);
      zona[i]=y>.403?piel:media;
      if(y<.403){
        const canal=b.lejos?0:.033*cos(12*a)*paso(.19,.26,y);
        ao[i]*=1+canal+arruga*26-.13*paso(.355,.372,y);
      }
    }else if(zona[i]===corto || zona[i]===borde){
      const a=Math.atan2(x-.094,z-.004);
      const orilla=(1-paso(.725,.764,y))*paso(.091,.1,Math.hypot(x-.094,z-.004));
      const lateral=(1-paso(.16,.42,abs(a-costura(y))))*(1-paso(.975,1.005,y));
      const ajuste=Math.max(orilla,lateral*paso(.09,.1,Math.hypot(x-.094,z-.004)));
      // Pliegues que caen desde la cadera y se abren con el muslo.
      const tela=paso(.71,.75,y)*(1-paso(.932,.995,y))*paso(.015,.063,x);
      const pliegue=(.0025*cos(10*a+9*y)+.0015*sin(16*a-7*y)+
        .002*sin(74*y+6*cos(a))*paso(.78,.94,y))*tela*(1-lateral);
      pos[k]=lado*(mezcla(x,Math.max(.008,.094+ancho(y)*sin(a)),ajuste)+pliegue*sin(a));
      pos[k+2]=mezcla(z,.004+ancho(y)*cos(a),ajuste)+pliegue*cos(a);
      zona[i]=y<.717?borde:corto;
      ao[i]*=1+pliegue*17-.18*paso(.977,1.012,y)-.16*(1-paso(.708,.717,y));
    }
  }
  for(const lado of [1,-1]){
    const sufijo=lado>0?'I':'D', pierna='rodilla'+sufijo, muslo='cadera'+sufijo;
    // Un panel puede cerrar la vuelta o quedar abierto por los costados.
    function panel(n,filas,cerrado,crear){
      let previo;
      for(let j=0;j<filas;j++){
        const fila=[];
        for(let k=0;k<n+(cerrado?0:1);k++)fila.push(crear(k/n,j,k));
        if(previo)for(let k=0;k<n;k++){
          const i=(k+1)%fila.length;
          const a=previo[k], c=fila[i];
          const d=lado>0?previo[i]:fila[k], e=lado>0?fila[k]:previo[i];
          b.tri(a,d,c); b.tri(a,c,e);
        }
        previo=fila;
      }
    }
    // Puño de punto con dos bandas de color y remate enrollado.
    const puntos=b.lejos?[367,373,379,387,391,406,419]:[367,371,373,378,380,387,389,403,405,417,420];
    panel(b.lejos?12:22,puntos.length,true,(u,j)=>{
      const mm=puntos[j], y=mm*.001, a=2*PI*u;
      const color=(mm>=373&&mm<=378)||(mm>=389&&mm<=406)?'MEDIA_DET':'MEDIA';
      const r=(b.lejos?.0037:.0023)-(mm===367||mm===420?.003:0);
      const x=.092+(.0555-.08*(y-.37)+r)*sin(a);
      const z=-.007+(.064-.105*(y-.37)+r)*cos(a);
      const luz=mm===367?.7:mm===417?1.08:.96+.04*cos(10*a);
      return b.vert(lado*x,y,z,color,luz,pierna,.35*u,y);
    });
    // Dobladillo fino. A distancia su color queda en la propia pernera.
    if(!b.lejos)panel(28,4,true,(u,j)=>{
      const a=2*PI*u, y=[.709,.712,.718,.72][j];
      const r=ancho(y)+[.0017,.0027,.0027,.0017][j];
      const x=Math.max(.006,.094+r*sin(a));
      return b.vert(lado*x,y,.004+r*cos(a),j===3?'SHORT':'SHORT_DET',
        [.65,1,1.03,.85][j],muslo,.6*u,y);
    });
    const pasos=b.lejos?8:16;
    const cinta=b.lejos?[-1,-.8,.8,1]:[-1,-.87,-.63,-.5,.87,1];
    panel(cinta.length-1,pasos+1,false,(_,j,k)=>{
      const t=j/pasos, y=.712+.258*t;
      const a=costura(y)+cinta[k]*(.10+.049*(1-t));
      const r=ancho(y)+.0024+.0013*(1-t);
      const w=peso(y), hueso=w===1?muslo:[[muslo,w],['pelvis',1-w]];
      const ribete=k===0||k===cinta.length-1||(!b.lejos&&k===2);
      return b.vert(lado*(.094+r*sin(a)),y,.004+r*cos(a),
        ribete?'SHORT':'SHORT_DET',ribete?.9:1,hueso,.1*a,y);
    });
  }
}
