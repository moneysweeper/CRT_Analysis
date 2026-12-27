// Adapted from moneysweeper/turtlesoup index.html, Liquidity tab.
const liquidity=(()=>{
function priceGaps(bars){
  const gaps=[]
  for(let i=2;i<bars.length;i++){
    const a=bars[i-2],b=bars[i]
    const d=b.l>a.h?1:b.h<a.l?-1:0
    if(!d)continue
    const lo=d>0?a.h:b.h,hi=d>0?b.l:a.l
    const z={i,d,lo,hi}
    for(let k=i+1;k<bars.length;k++){
      const r=bars[k]
      if(d>0?r.l<=hi:r.h>=lo)z.touch??=k
      if(d>0?r.l<=lo:r.h>=hi){z.fill=k;break}
    }
    gaps.push(z)
  }
  return gaps
}
function extreme(rows,d){return d>0?Math.min(...rows.map(b=>b.l)):Math.max(...rows.map(b=>b.h))}
function inversions(rows){
  const flips=[]
  for(const z of priceGaps(rows)){
    if(z.fill==null)continue
    for(let i=z.fill;i<rows.length;i++){
      if(z.d>0?rows[i].c<z.lo:rows[i].c>z.hi){
        flips.push({...z,flip:i,d:-z.d})
        break
      }
    }
  }
  return flips.sort((a,b)=>a.flip-b.flip)
}
function minuteShift(rows,n){
  const signals=[]
  for(const d of [1,-1]){
    let level,watch
    for(let i=2*n;i<rows.length;i++){
      const j=i-n,b=rows[i],p=extreme([rows[j]],d)
      if(rows.slice(j-n,i+1).every((r,k)=>k===n||d*(extreme([r],d)-p)>0))level=p
      const edge=extreme([b],d)
      if((level!=null&&d*(edge-level)<0)||(watch&&d*(edge-watch.edge)<0)){
        let k=d*(b.c-b.o)<0?i:i-1
        watch=null
        if(d*(rows[k].c-rows[k].o)<0){
          while(k>0&&d*(rows[k-1].c-rows[k-1].o)<0)k--
          watch={v:rows[k].o,edge,d,k}
        }
        level=null
      }
      if(watch&&d*(b.c-watch.v)>0){
        signals.push({...watch,i,t:b.t})
        watch=null
      }
    }
  }
  return signals.sort((a,b)=>a.i-b.i)
}
function resting(rows,n,d){
  const out=[]
  for(let j=n;j<rows.length-n;j++){
    const v=extreme([rows[j]],d)
    if(rows.slice(j-n).every((r,k)=>k===n||d*(extreme([r],d)-v)>0))out.push({j,v})
  }
  return out.sort((a,b)=>d*(b.v-a.v))
}
// A remaining high must have displaced a prior low, and vice versa.
function qualified(rows,n,d){
  const pivots=[]
  for(let i=n;i<rows.length-n;i++){
    const v=extreme([rows[i]],-d)
    if(rows.slice(i-n,i+n+1).every((r,k)=>k===n||d*(extreme([r],-d)-v)<0))pivots.push({i,v})
  }
  return resting(rows,n,d).filter(({j})=>{
    const p=pivots.findLast(p=>p.i+n<=j)
    return p&&rows.slice(j+1).some(r=>d*(r.c-p.v)>0)
  })
}
function closed(d){
 return (d.past||d.closed?d.bars:d.bars.slice(0,-1)).map(([openTime,o,h,l,c,volume,end])=>
  ({openTime,o,h,l,c,volume,t:end==null?openTime+900000:end+1}))
}
function overlay(d,n){
 const bars=closed(d),start=d.bars.length-n
 const events=inversions(bars).filter(z=>z.flip>=start).slice(-5)
 const shifts=minuteShift(bars,3).filter(s=>s.i>=start).slice(-4)
 const targets=[-1,1].map(dir=>qualified(bars,3,dir)[0]).filter(Boolean)
 const levels=targets.map(t=>t.v).concat(events.flatMap(z=>[z.lo,z.hi]))
 return {events,shifts,targets,levels,bars,start,live:d.past?null:d.bars.at(-1)}
}
function paint({events,shifts,targets,bars,start,live},{ctx,w,h,x,y,line,text}){
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.font=desktopTools.matches?'500 11px Pretendard, sans-serif':'11px system-ui'
 const X=i=>Math.max(0,x(i-start))
 const labels=[]
 const occupied=[]
 function label(s,u,v,c){
  const width=ctx.measureText(s).width
  const left=Math.max(0,Math.min(w-width,u-width/2))
  if(v<10||v>h-2||occupied.some(([l,r,t])=>left<r+3&&left+width>l-3&&Math.abs(t-v)<14))return
  occupied.push([left,left+width,v])
  text(s,left,v,c)
 }
 for(const z of events){
  const a=X(z.i-2),b=X(z.flip),c=z.d>0?'#33cfb2':'#ff657b',v=y(z.d>0?z.hi:z.lo)
  ctx.fillStyle=c+'2e'
  ctx.fillRect(a,y(z.hi),b-a,Math.max(2,y(z.lo)-y(z.hi)))
  line(a,v,b,v,c,[4,3])
  labels.push(['IFVG',b,v-6,c])
 }
 for(const s of shifts){
  line(X(s.k),y(s.v),X(s.i),y(s.v),'#bb98ff')
  labels.push(['CISD',X(s.i),y(s.v)-6,'#bb98ff'])
 }
 for(const t of targets){
  const upper=t.v>bars.at(-1).c,c=upper?'#ffbf6e':'#66c9ff'
  const crossed=live&&(upper?live[2]>t.v:live[3]<t.v)
  line(X(t.j),y(t.v),w,y(t.v),c,[6,3])
  label((upper?'BSL ':'SSL ')+fmt(t.v)+(crossed?' 잠정 돌파':''),w,y(t.v)-5,c)
 }
 for(const item of labels.sort((a,b)=>b[1]-a[1]))label(...item)
 ctx.restore()
}
return {overlay,paint}
})()
