// Diseño sobre posición de reposo, antes de aplicar la matriz de cada hueso.
export function acabadoPolo(tela){
  const previo=tela.onBeforeCompile;
  tela.customProgramCacheKey=()=> 'polo-leyenda-2';
  tela.onBeforeCompile=shader=>{
    previo(shader);
    shader.vertexShader='attribute vec4 ribete7; attribute vec3 piel7; varying vec4 banda7; varying vec3 punto7,tono7;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbanda7=ribete7;tono7=piel7;punto7=position;');
    shader.fragmentShader=`
      varying vec4 banda7;
      varying vec3 punto7,tono7;
      float linea7(float x,float ancho,float aa){return 1.-smoothstep(ancho-aa,ancho+aa,abs(x));}
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p7=punto7;
      float x7=abs(p7.x), y7=p7.y;
      float aa7=clamp(length(fwidth(p7))*.47,.00048,.008);
      if(abs(banda7.w)>.4){
        vec3 basePolo=diffuseColor.rgb;
        vec3 acento=banda7.rgb;
        float largo=(x7-.186)*.15932+(1.42-y7)*.98723;
        float brazo=smoothstep(.157,.199,x7)*smoothstep(.03,.12,largo);
        float frente=smoothstep(-.009,.021,p7.z);
        float lateral=smoothstep(.136,.16,x7)*(1.-smoothstep(.171,.189,x7))*(1.-smoothstep(1.213,1.29,y7));
        vec3 tela7=mix(basePolo,acento,lateral*.86);
        float diagonal=p7.x+.704*(y7-1.22);
        float franja=frente*step(.0,banda7.w)*(1.-smoothstep(.176,.193,x7));
        tela7=mix(tela7,acento,franja*max(linea7(diagonal,.054,aa7),linea7(abs(diagonal)-.061,.0017,aa7)));
        float cuello=length(vec2(x7,(p7.z+.019)*.93))-.060;
        float manga=.169-largo;
        float borde=mix(cuello,manga,brazo);
        float arriba=smoothstep(1.27,1.395,y7);
        float aplicar=max(arriba,brazo);
        float ancho=mix(.017,.025,brazo);
        float cinta=1.-smoothstep(ancho-aa7,ancho+aa7,borde);
        tela7=mix(tela7,acento,aplicar*cinta);
        tela7=mix(tela7,basePolo,aplicar*linea7(borde-.004,.00155,aa7));
        tela7*=1.-.23*aplicar*linea7(borde-ancho-.002,.0012,aa7);
        tela7=mix(tela7,tono7,aplicar*(1.-smoothstep(-aa7,aa7,borde)));
        float hombro=abs(p7.x)-.118-.73*(1.45-y7);
        tela7=mix(tela7,acento,.55*linea7(hombro,.0021,aa7)*smoothstep(1.307,1.385,y7));
        // Escudo original en el pecho, con una divisa dorada y siete estilizado.
        vec2 e7=vec2(p7.x-.081,y7-1.338);
        float borde7=max(abs(e7.x)-.020,max(e7.y-.022,-e7.y-.027+.56*abs(e7.x)));
        float escudo7=frente*(1.-smoothstep(-aa7,aa7,borde7));
        vec3 oro7=vec3(.95,.60,.145);
        vec3 parche7=mix(vec3(.018,.037,.066),oro7,smoothstep(-.003-aa7,-.003+aa7,borde7));
        float siete7=max(linea7(e7.y-.010,.0023,aa7)*linea7(e7.x,.010,aa7),
          linea7(e7.x-.49*e7.y-.002,.0025,aa7)*linea7(e7.y+.002,.012,aa7));
        tela7=mix(tela7,mix(parche7,oro7,siete7),escudo7);
        float bajo7=.989+.004*cos(31.*p7.x);
        tela7*=1.-.16*linea7(y7-bajo7-.005,.0018,aa7);
        diffuseColor.rgb=mix(tono7,tela7,smoothstep(bajo7-aa7,bajo7+aa7,y7));
      }
    `);
  };
  return tela;
}
