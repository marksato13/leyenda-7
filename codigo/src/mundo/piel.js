// Una matriz de esqueleto cuesta cuatro lecturas de textura. Las zonas rígidas
// del cuerpo se mueven con un solo hueso. Se conservan las cuatro influencias
// y el mismo orden de suma cuando hay una mezcla, incluso en mallas externas.
import * as THREE from 'three';

const piel = `
#ifdef USE_SKINNING
  mat4 boneMatX = getBoneMatrix( skinIndex.x );
  mat4 boneMatY = mat4(0.0), boneMatZ = mat4(0.0), boneMatW = mat4(0.0);
  if ( skinWeight.y != 0.0 ) boneMatY = getBoneMatrix( skinIndex.y );
  if ( skinWeight.z != 0.0 ) boneMatZ = getBoneMatrix( skinIndex.z );
  if ( skinWeight.w != 0.0 ) boneMatW = getBoneMatrix( skinIndex.w );
#endif
`;

function aplicar(shader) {
  shader.vertexShader=shader.vertexShader.replace('#include <skinbase_vertex>',piel);
}
export function optimizarPiel(material) {
  material.onBeforeCompile=aplicar;
  return material;
}

// Three elige un material propio para sombras. Los cuerpos son opacos, con
// la misma profundidad RGBA que la pasada estándar de la luz direccional.
export const sombraPiel=optimizarPiel(new THREE.MeshDepthMaterial({
  depthPacking: THREE.RGBADepthPacking,
}));
