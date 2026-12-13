import { EQUIPOS, NARRADOR, PATROCINADORES, RELATOS } from '../config.js';
import { activarAudio, precargar, estaMudo, efecto, atenuar } from '../audio/mezcla.js';

// recursos.mjs ordena en español los nombres completos. Por ejemplo,
// gol-2.mp3, gol-3.mp3, …, gol.mp3. Los paquetes anteriores son rotativos.
export function crearSelector(){
  const contextual=NARRADOR.gol?.length===5 && NARRADOR.final?.length===3;
  const indices={};
  let ultimoGol;
  function rotar(clave,lista){
    const i=indices[clave]||0;
    indices[clave]=(i+1)%lista.length;
    return lista[i];
  }
  function peru(i){
    const equipo=EQUIPOS[i];
    return equipo?.corto==='PER' && equipo.nombre==='Perú';
  }
  // Rotación por situación. El mismo audio puede ser válido para más de una jugada.
  const ultimo={};
  function alternar(evento,grupo,opciones){
    const lista=opciones.filter(Boolean);
    let url=rotar('variante-'+grupo,lista);
    if(lista.length>1 && url===ultimo[evento])url=rotar('variante-'+grupo,lista);
    ultimo[evento]=url;
    return url;
  }
  return (clave,{equipo,autor,marcador,enArea,angulo,atrapada}={})=>{
    const lista=NARRADOR[clave];
    if(!lista?.length)return;
    if(!contextual)return rotar(clave,lista);
    const valido=Array.isArray(marcador) && marcador.length===2 &&
      marcador.every(n=>Number.isInteger(n)&&n>=0);
    if(clave==='final'){
      const [empate,victoria,general]=lista;
      if(!valido)return general;
      if(marcador[0]===marcador[1])return alternar(clave,'tablas',[empate,RELATOS.hora]);
      const ganador=marcador[0]>marcador[1]?0:1,rival=EQUIPOS[1-ganador];
      if(!peru(ganador))return alternar(clave,'fin',[general,RELATOS.hora]);
      if(rival?.corto==='CHI' && rival.nombre==='Chile' && RELATOS.chile)
        return alternar(clave,'clasico',[RELATOS.chile,victoria]);
      return alternar(clave,'triunfo',[victoria,RELATOS.hora]);
    }
    if(clave==='gol'){
      const [otro,peruano,empate,mark,general]=lista;
      let especial;
      // Una práctica sin puntos o un autogol no acreditan el tanto al 7.
      if(valido && (equipo===0||equipo===1) && marcador[equipo]>0 &&
         (!autor || autor.equipo===equipo)){
        const local=peru(equipo);
        if(local && autor?.numero===7 && autor.apodo==='MARK')especial=mark;
        else if(marcador[0]===marcador[1])especial=empate;
        else if(local)especial=peruano;
      }
      if(RELATOS.area){
        const propio=valido && (equipo===0||equipo===1) && marcador[equipo]>0 && autor?.equipo===equipo;
        if(propio && angulo)return alternar(clave,'angulo',[RELATOS.animas,especial,general]);
        if(propio && enArea)return alternar(clave,'area',[RELATOS.area,especial,otro]);
        if(especial===mark)return alternar(clave,'siete',[mark,RELATOS.siete,RELATOS.patria,general]);
        if(especial===empate)return alternar(clave,'iguales',[empate,otro]);
        if(especial===peruano)return alternar(clave,'peru',[RELATOS.patria,peruano,otro]);
        return alternar(clave,'neutro',[general,otro]);
      }
      ultimoGol=especial && especial!==ultimoGol ? especial : rotar('gol',[general,otro]);
      return ultimoGol;
    }
    if(clave==='minuto' && RELATOS.tiempo){
      if(valido && Math.abs(marcador[0]-marcador[1])<=1)
        return alternar(clave,'ajustado',[RELATOS.ajustado,RELATOS.parpadear,RELATOS.tiempo,...lista]);
      return alternar(clave,'reloj',[RELATOS.tiempo,...lista]);
    }
    if(clave==='falta' && RELATOS.parada)return alternar(clave,clave,[RELATOS.parada,RELATOS.libre,...lista]);
    if(clave==='poste' && RELATOS.palo)return alternar(clave,clave,[RELATOS.palo,RELATOS.madera,...lista]);
    if(clave==='atajada' && atrapada && RELATOS.nada)return alternar(clave,'segura',[RELATOS.nada,...lista]);
    if(clave==='lluvia' && RELATOS.agua)return alternar(clave,clave,[RELATOS.agua,...lista]);
    if(clave==='atajada' && RELATOS.reflejos)return alternar(clave,'desvio',[RELATOS.reflejos,...lista]);
    // En la primera apertura y las demás jugadas, primero el archivo sin sufijo.
    return rotar(clave,[lista.at(-1),...lista.slice(0,-1)]);
  };
}

export function conectarNarrador(eventos) {
  const elegir=crearSelector();
  const frases = {
    inicio: '¡Arranca Leyenda siete, desde Perú!', pase: '¡La toca de primera!', tiro: '¡Le pega!', atajada: '¡Qué atajada!', poste: '¡Al palo!',
    gol: '¡Golazo! Con el apoyo de ' + PATROCINADORES.map(x => x.nombre || x).join(', '),
    quite:'¡Bien recuperada esa pelota!', falta:'¡Tiro libre!', minuto:'¡Quedan diez minutos!', lluvia:'Comienza a llover en la cancha.',
    salida: 'Balón fuera.', final: '¡Terminó el partido!'
  };
  const voz = window.speechSynthesis;
  const locuciones = Object.values(NARRADOR).some(lista=>lista?.length);
  voz?.getVoices();
  const preparar = () => {
    activarAudio();
    // Solo el saque y el primer grito son urgentes. El resto se decodifica por tandas.
    // Los homenajes y el reto del penal se escuchan aparte. El partido no los carga.
    const variantes=['area','animas','patria','chile','hora','ajustado','parpadear',
      'tiempo','palo','nada','parada','reflejos','siete','agua','madera','libre'];
    const audios=[...(NARRADOR.inicio||[]),...(NARRADOR.gol||[]),...Object.values(NARRADOR).flat(),
      ...variantes.map(k=>RELATOS[k])];
    const cola=Array.from(new Set(audios.filter(Boolean)));
    function tanda(){
      for(let i=0;i<2&&cola.length;i++)precargar(cola.shift());
      if(cola.length)setTimeout(tanda,145);
    }
    tanda();
    removeEventListener('pointerdown', preparar, true);
    removeEventListener('keydown', preparar, true);
  };
  addEventListener('pointerdown', preparar, true);
  addEventListener('keydown', preparar, true);

  let ultimaJugada=-Infinity, pausaHasta=0;
  let actual, turno = 0, limite, hablando, pendiente;
  function apagar(){
    if(!actual)return;
    const {fuente,volumen,ctx}=actual,t=ctx.currentTime;
    actual=null;
    volumen.gain.cancelScheduledValues(t);
    volumen.gain.setTargetAtTime(.0001,t,.009);
    fuente.stop(t+.045);
  }
  document.addEventListener('cortarRelato',()=>{
    turno++;clearTimeout(limite);apagar();atenuar(false);
    hablando=pendiente=null;pausaHasta=0;
  });
  async function anunciar(clave,datos) {
    if (estaMudo() || !frases[clave]) return;
    // Al incorporar los tres relatos esenciales no alternar la voz de MARK con la del sistema.
    if (locuciones && !NARRADOR[clave]?.length) return;
    const ahora=performance.now();
    if(clave==='inicio'){
      if(hablando==='inicio')return;
      ultimaJugada=ahora;
    }else if(hablando==='final'||pendiente?.clave==='final')return;
    // Si suena el último gol, conservar la despedida hasta que acabe el grito.
    // La reacción de una atajada también puede esperar un remate breve.
    if((clave==='final' && hablando==='gol') ||
       (hablando==='tiro' && (clave==='atajada'||clave==='poste') && !pendiente)){
      pendiente={clave,datos,vence:clave==='final'?Infinity:ahora+1200};
      return;
    }
    const decisiva=clave==='inicio'||clave==='gol'||clave==='final';
    if(!decisiva && (hablando || ahora<pausaHasta))return;
    if(clave==='pase'||clave==='quite'){
      if(ahora-ultimaJugada<12500)return;
      ultimaJugada=ahora;
    }
    const id = ++turno;
    hablando=clave;pendiente=null;
    clearTimeout(limite);
    const interrumpe=!!actual;
    apagar();
    voz?.cancel();
    function terminar() {
      if (id !== turno) return;
      clearTimeout(limite);
      turno++;
      actual = null; hablando=null;
      const siguiente=pendiente;
      pendiente=null;
      pausaHasta=performance.now()+1100;
      if(siguiente && siguiente.vence>=performance.now() && !estaMudo()){
        pausaHasta=0;
        anunciar(siguiente.clave,siguiente.datos);
      }else atenuar(false);
    }
    limite = setTimeout(terminar, 18000);
    const url=elegir(clave,datos);
    if (url) {
      const buffer = await precargar(url);
      if (turno !== id) return;
      if (estaMudo()) return terminar();
      if (buffer) {
        // Al pausar se congela la pista, pero un temporizador de pared seguiría avanzando.
        // El fin de la fuente libera la prioridad cuando realmente acaba la frase.
        clearTimeout(limite);
        const {ctx, relato} = activarAudio(),fuente=ctx.createBufferSource(),volumen=ctx.createGain();
        actual={ctx,fuente,volumen};
        fuente.buffer=buffer;
        fuente.connect(volumen).connect(relato);
        fuente.onended=()=>{fuente.disconnect();volumen.disconnect();terminar()};
        const inicio=ctx.currentTime+({inicio:.23,final:.52,gol:interrumpe ? .05 : .035,atajada:.09,poste:.09}[clave]||.012);
        volumen.gain.setValueAtTime(0,inicio);
        volumen.gain.linearRampToValueAtTime(1,inicio+.008);
        atenuar(true);fuente.start(inicio);
        return;
      }
    }
    if(locuciones)return terminar();
    // La voz del sistema se oye localmente. Solo los clips pasan por el bus de grabación.
    const local = voz?.getVoices().find(v => v.localService && /^es/i.test(v.lang));
    if (!local) return terminar();
    const frase = new SpeechSynthesisUtterance(frases[clave]);
    frase.voice = local; frase.lang = local.lang; frase.rate = 1.08;
    frase.onend = frase.onerror = terminar;
    atenuar(true);
    voz.speak(frase);
  }
  // Los ensayos de tiro libre emiten gol sin sumar un tanto al marcador.
  // Usar una locución neutra aunque se practique en medio de un empate.
  let marcadorPrevio=[0,0];
  for (const clave of [...Object.keys(frases), 'silbato']) {
    eventos.on(clave,e=>{
      if(clave==='inicio' && e?.trasGol)return;
      if(clave==='inicio')marcadorPrevio=[0,0];
      if(clave==='gol' && Array.isArray(e?.marcador)){
        const anterior=marcadorPrevio;
        marcadorPrevio=[...e.marcador];
        if(marcadorPrevio[e.equipo]===anterior[e.equipo])e={};
      }
      efecto(clave);
      anunciar(clave,e);
    });
  }
}
