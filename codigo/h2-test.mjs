import fs from 'node:fs';
import * as THREE from './vendor/three.module.min.js';
const src=['config','motor/fisica','juego/trayectoria'].map(k=>fs.readFileSync('src/'+k+'.js','utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n');
const out=[];new Function('THREE','guardar',src+'\nfor(const c of casos){const r=simularLibre(c);guardar(JSON.stringify(c),r.resultado,r.instante,JSON.stringify(r.cuadros[r.instante].p),JSON.stringify(r)===JSON.stringify(simularLibre(c)))}')(THREE,(...args)=>out.push(args.join(' '))); fs.writeFileSync('docs/evidencias/H2-casos.txt',out.join('\n'))

