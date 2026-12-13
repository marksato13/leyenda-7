"""Chrome sin red. python -X utf8 -B tests/narracion.py [ruta/al/juego.html]

Solo se comprueban nombres y tiempos. No se graba la salida de audio ni se
accede al micrófono. El partido arranca en la interfaz y el gol se simula.
"""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


RAIZ = Path(__file__).resolve().parents[1]
LOTE = dict(inicio=2, gol=5, final=3, pase=2, tiro=2, atajada=2, poste=1,
            quite=2, falta=1, salida=2, minuto=1, lluvia=1)
PARTIDO = {**LOTE, 'gol':8, 'final':5, 'minuto':4, 'poste':2, 'falta':2, 'atajada':3}
CIERRES = ['final-3', 'final-chile']

# Las referencias débiles enlazan cada recurso con su AudioBuffer sin copiar
# muestras. Los sonidos del estadio no pasan por el decodificador de relatos.
SONDEO = r"""
(() => {
  const s=window.sondeo7={sistema:0,micro:0,cargados:[],relatos:[],fallos:[]};
  const nombres=new Map(), etiquetas=new WeakMap();
  if(window.speechSynthesis)window.speechSynthesis.speak=()=>{s.sistema++};
  if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{
    s.micro++;return Promise.reject(new Error('El partido no debe pedir micrófono'));
  };
  s.catalogar=()=>{
    const codigo=document.querySelector('script[type="module"]')?.textContent||'';
    const m=codigo.match(/\bconst\s+NARRADOR\s*=\s*(\{[^\r\n]*?\});/);
    if(!m)throw Error('Falta el catálogo incrustado de NARRADOR');
    const conteos={};
    for(const [clave,urls] of Object.entries(JSON.parse(m[1]))){
      conteos[clave]=urls.length;
      // recursos.mjs ordena los sufijos -2, -3, ... antes del archivo simple.
      urls.forEach((url,i)=>{
        if(!url.startsWith('data:audio/'))throw Error('Audio no incrustado en '+clave);
        if(nombres.has(url))throw Error('Clip duplicado en '+clave);
        nombres.set(url,i===urls.length-1?clave:clave+'-'+(i+2));
      });
    }
    const extra=codigo.match(/\bconst\s+RELATOS\s*=\s*(\{[^\r\n]*?\});/);
    const eventos={area:'gol',animas:'gol',patria:'gol',hora:'final',chile:'final',
      ajustado:'minuto',parpadear:'minuto',tiempo:'minuto',palo:'poste',nada:'atajada',parada:'falta'};
    for(const [clave,url] of Object.entries(extra?JSON.parse(extra[1]):{})){
      if(!url.startsWith('data:audio/')||nombres.has(url))throw Error('Variante inválida '+clave);
      const evento=eventos[clave];
      if(!evento)continue;
      nombres.set(url,evento+'-'+clave);
      conteos[evento]++;
    }
    s.total=nombres.size;
    return conteos;
  };
  const leer=Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer=function(...args){
    const promesa=leer.apply(this,args), nombre=nombres.get(this.url);
    if(nombre)promesa.then(bytes=>etiquetas.set(bytes,nombre),()=>s.fallos.push(nombre));
    return promesa;
  };
  const decodificar=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(bytes,...args){
    const nombre=etiquetas.get(bytes), promesa=decodificar.call(this,bytes,...args);
    promesa.then(buffer=>{
      if(!nombre||!(buffer.duration>0)){s.fallos.push(nombre||'audio sin identificar');return}
      etiquetas.set(buffer,nombre);
      s.cargados.push(nombre);
    },()=>s.fallos.push(nombre||'decodificación'));
    return promesa;
  };
  const iniciar=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    const nombre=etiquetas.get(this.buffer);
    const resultado=iniciar.apply(this,args);
    if(nombre){
      const dato={nombre,inicio:args[0]??this.context.currentTime,duracion:this.buffer.duration};
      s.relatos.push(dato);
      this.addEventListener('ended',()=>{dato.fin=this.context.currentTime},{once:true});
    }
    return resultado;
  };
})();
"""


def probar(archivo):
    errores = []
    with sync_playwright() as pw:
        navegador = pw.chromium.launch(channel="chrome" if os.name == "nt" else None,
                                        args=["--use-angle=d3d11"] if os.name == "nt" else [])
        try:
            p = navegador.new_page(offline=True, viewport={"width": 1280, "height": 720})
            p.set_default_timeout(60000)
            p.on("pageerror", lambda e: errores.append(str(e)[:150]))
            p.on("console", lambda m: errores.append(m.text[:150]) if m.type == "error" else None)
            p.on("request", lambda r: errores.append("Solicitud externa") if r.url.startswith("http") else None)
            p.add_init_script(SONDEO)
            p.goto(archivo.as_uri()+"?formacion=433&minutos=6#2d", timeout=90000)
            p.wait_for_function("!!window.LAB")
            conteos = p.evaluate("sondeo7.catalogar()")
            assert conteos in (LOTE,PARTIDO), conteos
            total=sum(conteos.values())
            p.click("#partida")
            p.evaluate("LAB.previa.salir()")
            p.wait_for_function("LAB.partido.estado==='juego'")
            # Detener solo la simulación. El reloj de Web Audio debe seguir activo.
            p.evaluate("LAB.bucle.pausa=true")
            p.wait_for_function("""sondeo7.fallos.length || sondeo7.sistema ||
                (sondeo7.cargados.length>=sondeo7.total && sondeo7.relatos[0]?.fin>0)""")
            s = p.evaluate("({ ...sondeo7, catalogar:undefined })")
            assert not errores and not s["fallos"], (errores,s["fallos"])
            assert not s["sistema"] and not s["micro"]
            assert len(s["cargados"]) == len(set(s["cargados"])) == total
            assert [r["nombre"] for r in s["relatos"]] == ["inicio"], s["relatos"]
            print(total,"relatos de partido distintos decodificados sin red y una sola apertura", flush=True)

            # El cierre se pide en el mismo turno que el gol. Debe esperar
            # incluso si todavía no se creó la fuente del grito de MARK.
            p.evaluate("""()=>{
              const {partido:a,eventos:e}=LAB;
              const autor=a.equipos[0].find(j=>j.numero===7&&j.apodo==='MARK');
              if(!autor||!document.querySelector('.marcador .eq')?.textContent.includes('PER'))
                throw Error('Se esperaba a MARK 7 con Perú');
              e.emitir('inicio',{equipo:1,trasGol:true});
              a.estado='gol';a.equipoGol=0;a.marcador=[1,0];
              e.emitir('gol',{equipo:0,autor,minuto:90,marcador:[...a.marcador]});
              a.estado='final';a.reloj=a.duracion;
              e.emitir('final',{marcador:[...a.marcador]});
            }""")
            p.wait_for_function("""sondeo7.sistema || sondeo7.fallos.length ||
                sondeo7.relatos.some(r=>r.nombre.startsWith('final')&&r.fin>0)""")
            s = p.evaluate("({ ...sondeo7, catalogar:undefined })")
            assert not errores and not s["fallos"], (errores,s["fallos"])
            assert not s["sistema"] and not s["micro"]
            pistas = s["relatos"]
            assert [r["nombre"] for r in pistas] == ["inicio","gol-5",CIERRES[conteos==PARTIDO]], pistas
            for pista in pistas:
                assert pista["fin"]-pista["inicio"] >= pista["duracion"]-.06, pista
            assert pistas[2]["inicio"] >= pistas[1]["fin"], pistas
            print("Gol de MARK 7 y victoria de Perú sin cortes, superposición ni voz del sistema")
        finally:
            navegador.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archivo", nargs="?", type=Path, default=RAIZ/"dist/TiroLibre.html")
    probar(parser.parse_args().archivo.resolve(strict=True))
