// Nelder–Mead en límites normalizados. Compartir los resultados de cada vértice.
export function optimize(x,scale,score){
 const point=a=>{a=a.map(z=>Math.min(1,Math.max(-1,z)));return {a,y:score(a)}}
 const order=(a,b)=>a.y-b.y,n=x.length
 let pool=[point(x),...x.map((v,j)=>point(x.map((z,k)=>j===k?z+(v>0?-scale:scale):z)))]
 for(let step=0;step<48;step++){
 pool.sort(order)
 const hi=pool[n],lo=pool[0]
 const center=x.map((_,j)=>pool.slice(0,n).reduce((s,p)=>s+p.a[j]/n,0))
 const move=k=>point(center.map((z,j)=>z+k*(z-hi.a[j])))
 const r=move(1)
 if(r.y<lo.y){const e=move(2);pool[n]=e.y<r.y?e:r}
 else if(r.y<pool[n-1].y)pool[n]=r
 else{
 const c=move(-.5)
 if(c.y<hi.y)pool[n]=c
 else pool=pool.map(p=>point(p.a.map((z,j)=>(z+lo.a[j])/2)))
 }
 }
 return pool.sort(order)[0]
}

