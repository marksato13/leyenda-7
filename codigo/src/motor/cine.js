// cine.js — Posproceso «de película» para la cámara principal.
//
//   escena → oclusión ambiental (GTAO: sombras de contacto entre piernas, bajo los brazos)
//          → bloom suave (brillo que se derrama de las zonas muy iluminadas)
//          → tono ACES y sRGB (OutputPass)
//          → gradación: contraste, sombras frías y luces cálidas, viñeta, grano y una pizca
//            de aberración cromática en los bordes, como un lente real.
//
// Calidad Alta activa el posproceso completo. Las otras vistas dibujan directamente.

import * as THREE from 'three';
import { optimizarPiel } from '../mundo/piel.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const GRADO = {
  uniforms: {
    tDiffuse: { value: null }, tiempo: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    contraste: { value: 1.12 }, saturacion: { value: 1.12 }, vineta: { value: 0.32 }, grano: { value: 0.035 }, aberracion: { value: 0.0018 },
    sombra: { value: new THREE.Vector3(0.95, 1.0, 1.06) }, luz: { value: new THREE.Vector3(1.05, 1.0, 0.94) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float tiempo, contraste, saturacion, vineta, grano, aberracion;
    uniform vec2 res; uniform vec3 sombra, luz; varying vec2 vUv;
    float azar(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float borde = dot(c, c);
      vec2 d = c * aberracion * borde * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + d).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d).b);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, saturacion);
      col = (col - 0.5) * contraste + 0.5;
      col *= mix(sombra, luz, smoothstep(0.15, 0.85, l));
      col *= 1.0 - vineta * smoothstep(0.1, 0.65, borde * 1.6);
      col += (azar(vUv * res + tiempo) - 0.5) * grano;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export function crearCine(renderer, escena, camara, partido) {
  // Solo la geometría necesita MSAA. Los filtros leen el color ya resuelto
  // píxel a píxel y conservan tamaño, precisión HDR, oclusión y gradación.
  const campo=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,
    // Los filtros solo leen el color. La profundidad de GTAO viene de normalRenderTarget.
    resolveDepthBuffer:false,resolveStencilBuffer:false});
  const filtro=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  const render = new RenderPass(escena, camara);
  const gtao = new GTAOPass(escena, camara, 1, 1);
  // Conservamos las pasadas de normales, oclusión y reducción de ruido.
  // El compuesto se hace una sola vez sobre la imagen resuelta de la cancha.
  optimizarPiel(gtao.normalMaterial);
  gtao.output = GTAOPass.OUTPUT.Off;
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.55, 0.88);
  const salida = new OutputPass();
  const grado = new ShaderPass(GRADO);
  // Una sola textura escalar para la oclusión sin filtrar. El último paso
  // bilateral compone la luz directamente sobre el color HDR de la cancha.
  gtao.gtaoRenderTarget.texture.format = THREE.RedFormat;
  const iluminado = gtao.pdRenderTarget;
  const pd = gtao.pdMaterial;
  pd.defines.SAMPLE_LUMINANCE = 'a.r';
  pd.uniforms.tCampo = {value: campo.texture};
  pd.uniforms.pesoAO = {value: gtao.blendIntensity};
  pd.defines.FRAGMENT_OUTPUT = 'textureLod(tCampo,vUv,0.0) * vec4(vec3(mix(1.0,denoised.r,pesoAO)),1.0)';
  pd.fragmentShader = 'uniform sampler2D tCampo; uniform float pesoAO;\n' +
    pd.fragmentShader.replace('discard;', 'gl_FragColor = textureLod(tCampo,vUv,0.0);')
      .replace('float normalSimilarity = pow(max(normalDiff, 0.), normalPhi);',
        'float n = max(normalDiff, 0.); float normalSimilarity = n*n*n;'); // normalPhi = 3
  gtao.gtaoMaterial.fragmentShader = gtao.gtaoMaterial.fragmentShader.replace('ao = pow(ao, scale);',''); // scale = 1

  // Exponente fijo del radio. El compilador puede sacar las potencias
  // constantes de los tres recorridos de seis pasos por píxel.
  gtao.gtaoMaterial.fragmentShader = gtao.gtaoMaterial.fragmentShader
    .replace('float(STEPS), distanceExponent)', 'float(STEPS), 1.5)');

  // Las cámaras del partido son de perspectiva. En la proyección y su
  // inversa se conocen los ceros, incluso con un encuadre descentrado.
  // Los dos filtros reconstruyen posiciones 54 veces por píxel en Alta.
  // Mantener el orden de las operaciones que sí aportan a xy, z y w.
  if(camara.isPerspectiveCamera){
    for(const m of [gtao.gtaoMaterial,pd]){
      m.fragmentShader=m.fragmentShader.replace(
        'vec4 viewSpacePosition = cameraProjectionMatrixInverse * clipSpacePosition;',
        `mat4 q = cameraProjectionMatrixInverse;
         vec4 viewSpacePosition = vec4(clipSpacePosition.xy * vec2(q[0].x,q[1].y) + q[3].xy,
                                       q[3].z, clipSpacePosition.z * q[2].w + q[3].w);`);
    }
    gtao.gtaoMaterial.fragmentShader=gtao.gtaoMaterial.fragmentShader.replace(
      'vec4 sampleClipPos = cameraProjectionMatrix * vec4(sampleViewPos, 1.);',
      `mat4 p = cameraProjectionMatrix;
       vec4 sampleClipPos = vec4(sampleViewPos.xy * vec2(p[0].x,p[1].y) + sampleViewPos.z*p[2].xy,
                                 0., -sampleViewPos.z);`);
  }

  // En el primer nivel no cambia el tamaño. Cada par de vecinos se
  // integra con interpolación bilineal usando sus dos pesos gaussianos.
  // Se conservan los cinco texeles del núcleo en ambas direcciones.
  const suave = bloom.separableBlurMaterials[0];
  const [centro,uno,dos] = suave.uniforms.gaussianCoefficients.value;
  const lado = uno + dos;
  suave.fragmentShader = suave.fragmentShader.replace(/float weightSum[\s\S]*?gl_FragColor[^;]*;/,
    `vec2 delta = direction * invSize * ${1+dos/lado};
     vec3 color = texture2D(colorTexture,vUv).rgb * ${centro/(centro+2*lado)};
     color += (texture2D(colorTexture,vUv+delta).rgb + texture2D(colorTexture,vUv-delta).rgb) * ${lado/(centro+2*lado)};
     gl_FragColor = vec4(color,1.0);`);

  // El primer desenfoque horizontal ya consumió el brillo cuando se dibuja
  // el primer vertical. Pueden compartir destino sin leerse a sí mismos.
  bloom.renderTargetBright.dispose();
  bloom.renderTargetBright = bloom.renderTargetsVertical[0];
  const soloColor = [gtao.gtaoRenderTarget, iluminado,
    ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical];
  for (const t of soloColor) t.depthBuffer = false;

  // Suma aditiva de UnrealBloom (SRC_ALPHA, ONE) justo antes de ACES.
  // Se conservan los cinco niveles de brillo, sin otra copia a pantalla completa.
  bloom.blendMaterial.visible = false;
  salida.uniforms.tBloom = {value: bloom.renderTargetsHorizontal[0].texture};
  salida.material.fragmentShader = salida.material.fragmentShader
    .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse, tBloom;')
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );',
      `gl_FragColor = texture2D( tDiffuse, vUv );
       vec4 brillo = texture2D(tBloom, vUv);
       gl_FragColor.rgb += brillo.rgb * brillo.a;`);
  gtao.renderToScreen = false;
  grado.renderToScreen = true;

  // GTAOPass normalmente guarda todos los nodos en un Map y recorre de
  // nuevo la escena para restaurarlos. Solo puntos y líneas cambian.
  const ocultos = [];
  function excluir(o){
    if(o.isPoints || o.isLine){ ocultos.push(o); o.visible=false; }
  }
  gtao.overrideVisibility=()=>escena.traverseVisible(excluir);
  gtao.restoreVisibility=()=>{
    for(const o of ocultos)o.visible=true;
    ocultos.length=0;
  };
  // Three genera una llamada por grupo incluso con overrideMaterial. GTAO
  // dibuja toda la superficie con una única normalMaterial. Al pasarle una
  // malla con material simple, usa el índice entero sin alterar sus grupos.
  const agrupadas = [], poses = [];
  function dibujarOclusion() {
    const original = escena.overrideMaterial;
    try {
      if (partido) for (const j of partido.todos) {
        const c = j.cuerpo;
        if (!c.raiz.visible || !c.mallas) continue;
        for (const m of c.mallas) {
          if (!m.visible || !m.materialesOpacos || m.material !== m.materialesOpacos) continue;
          agrupadas.push(m);
          m.material = m.materialesOpacos[0];
        }
      }
      gtao.render(renderer, null, campo);
    } finally {
      if(ocultos.length)gtao.restoreVisibility();
      for (const m of agrupadas) m.material = m.materialesOpacos;
      agrupadas.length = 0;
      escena.overrideMaterial = original;
    }
  }

  let ancho = 1, alto = 1;
  return {
    calidad(n) { gtao.enabled = n >= 3; },
    liberar(){
      // Desasignar los destinos de alta resolución sin desechar los shaders.
      // Three vuelve a reservar las texturas al regresar a Alta.
      campo.dispose();
      for(const target of [filtro,
        gtao.normalRenderTarget,...soloColor]){
        target?.dispose();
      }
    },
    ajustar(w, h, pr) {
      ancho = w; alto = h;
      const px=Math.floor(w*pr),py=Math.floor(h*pr);
      campo.setSize(px,py);gtao.setSize(px,py);
      filtro.setSize(px,py);
      bloom.setSize(px,py);
      grado.uniforms.res.value.set(w * pr, h * pr);
    },
    dibujar(cam, dt) {
      render.camera = cam; gtao.camera = cam;
      grado.uniforms.tiempo.value = (grado.uniforms.tiempo.value + dt * 60) % 1000;
      const objetivo=renderer.getRenderTarget();
      // Los huesos de la pasada de normales son los mismos de la pasada de color.
      escena.updateMatrixWorld();
      const automatico=escena.matrixWorldAutoUpdate;
      escena.matrixWorldAutoUpdate=false;
      try {
        // Los dos niveles de detalle comparten un esqueleto. Three cambia
        // render.frame entre preparar la lista de color y dibujar sombras.
        // Actualizar al primer uso también cubre cuerpos que solo dan sombra.
        if(partido)for(const j of partido.todos){
          const s=j.cuerpo.mallas?.[0].skeleton;
          if(!s || !j.cuerpo.raiz.visible)continue;
          poses.push(s);
          s.poseFija=true;
          s.poseCalculada=false;
        }
        render.render(renderer,null,campo);
        dibujarOclusion();
        bloom.render(renderer,null,iluminado,dt,false);
        salida.render(renderer,filtro,iluminado);
        grado.render(renderer,null,filtro);
      } finally {
        for(const s of poses)s.poseFija=s.poseCalculada=false;
        poses.length=0;
        renderer.setRenderTarget(objetivo);
        escena.matrixWorldAutoUpdate=automatico;
      }
    },
    get tam() { return [ancho, alto]; },
  };
}
