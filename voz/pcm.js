class Grabador extends AudioWorkletProcessor {
 constructor(){
  super();this.abierto=true;
  this.port.onmessage=()=>{this.abierto=false;this.port.postMessage(null)}
 }
 process(entradas){
  const x=entradas[0]?.[0];
  if(this.abierto && x?.length){
   const copia=x.slice();
   this.port.postMessage(copia,[copia.buffer])
  }
  return this.abierto
 }
}
registerProcessor('captura-local',Grabador);
