import {readdirSync, readFileSync, mkdirSync} from 'node:fs';
import {join, extname} from 'node:path';
const tipos={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg'};
export function empaquetarRecursos(raiz,codigo) {
  const lista=(carpeta,re)=>{
    mkdirSync(join(raiz,carpeta),{recursive:true});
    return readdirSync(join(raiz,carpeta),{withFileTypes:true}).filter(x=>x.isFile()&&re.test(x.name)).map(x=>x.name).sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));
  };
  function dato(carpeta,archivo){
    const buf=readFileSync(join(raiz,carpeta,archivo));
    const ext=extname(archivo).toLowerCase();
    if(buf.length>6*1024*1024||!buf.length)throw Error('Revisa el tamaño del recurso '+archivo+' (máximo 6 MB).');
    if(carpeta==='logos'){
      const imagen=ext==='.png'?buf.readUInt32BE(0)===0x89504e47:ext==='.webp'?buf.toString('ascii',8,12)==='WEBP':buf.readUInt16BE(0)===0xffd8;
      if(!imagen)throw Error('Revisa el formato de '+archivo);
    }
    return 'data:'+tipos[ext]+';base64,'+buf.toString('base64');
  }
  const marcas=lista('logos',/\.(png|webp|jpe?g)$/i).map(f=>{
    const nombre=f.slice(0,-extname(f).length).replace(/^\d+[-_ ]+/,'').replace(/-oscuro$/i,'').replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/_/g,' ').trim();
    if(!nombre)throw Error('Usa el nombre del patrocinador en '+f);
    return {nombre,imagen:dato('logos',f),fondo:/-oscuro\./i.test(f)?'#14223a':'#fff'};
  });
  const voces={inicio:[],gol:[],pase:[],quite:[],falta:[],lluvia:[],minuto:[],tiro:[],atajada:[],poste:[],salida:[],final:[]};
  const audios=lista('audio',/^(inicio|gol|pase|tiro|atajada|poste|salida|final|falta|quite|lluvia|minuto)(-\d+)?\.(mp3|ogg|wav)$/i);
  for(const f of audios)voces[f.split(/[-.]/)[0].toLowerCase()].push(dato('audio',f));
  const seguro=x=>JSON.stringify(x).replace(/</g,'\\u003c');
  const extras={};
  for(const f of lista('audio',/^relato-[a-z]+\.mp3$/)){
    extras[f.slice(7,-4)]=dato('audio',f);
  }
  for(const k of ['anuncio','benchips'])extras[k]=dato('assets',k+'.mp3');
  codigo=codigo.replace('export const RELATOS = {};',()=> 'export const RELATOS = '+seguro(extras)+';');
  console.log('Voz de MARK · variantes y final',Object.keys(extras).join(' · '));
  console.log('Logos incluidos',marcas.map(x=>x.nombre).join(' · ')||'0 (vallas provisionales)');
  console.log('Clips incluidos',audios.join(' · ')||'0 (respaldo local si existe)');
  if(marcas.length)codigo=codigo.replace(/export const PATROCINADORES = \[[\s\S]*?\];/,()=> 'export const PATROCINADORES = '+seguro(marcas)+';');
  return codigo.replace(/export const NARRADOR = \{[\s\S]*?\};/,()=> 'export const NARRADOR = '+seguro(voces)+';');
}
