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
// Track the opening price of the opposing delivery leg. A sweep can
// qualify a single candle; otherwise require a multi-candle leg.
function deliveryShifts(rows,n){
 const signals=[]
 for(const d of [1,-1]){
  let level,watch,run
  for(let i=0;i<rows.length;i++){
   const b=rows[i],edge=d>0?b.l:b.h
   if(i>=2*n){
    const j=i-n,p=extreme([rows[j]],d)
    if(rows.slice(j-n,i+1).every((r,k)=>k===n||d*(extreme([r],d)-p)>0))level=p
   }
   const sweep=level!=null&&d*(edge-level)<0
   if(sweep)level=null
   const body=d*(b.c-b.o)
   if(body<0){
    run??={k:i,v:b.o,d}
    if(!watch||(!watch.swept&&run.k!==watch.k)||d*(edge-watch.edge)<0||sweep){
     watch={...run,edge,swept:sweep||(run.k===watch?.k&&watch.swept)}
    }
   }else{
    if(watch&&d*(edge-watch.edge)<0)watch.edge=edge
    run=null
   }
   if(!watch)continue
   if(sweep)watch.swept=true
   if(body<0&&i>watch.k&&run.k===watch.k)watch.multi=true
   if(d*(b.c-watch.v)>0){
    if(body>0&&d*(b.o-watch.v)<=0&&(watch.swept||watch.multi)){
     signals.push({...watch,i,t:b.t})
    }
    watch=null
   }
  }
 }
 return signals.sort((a,b)=>a.i-b.i)
}
function context(s,bars,base,flips){
 const {i,d,edge}=s,b=bars[i],prior=bars.slice(Math.max(0,i-14),i)
 const avg=prior.reduce((sum,r)=>sum+r.h-r.l,0)/prior.length
 const body=Math.abs(b.c-b.o)
 const strong=body>=avg&&body>=.6*(b.h-b.l)
 // Only use higher timeframe levels already known at the start of the leg.
 const ref=base.findLast(r=>r[6]<bars[s.k].openTime)
 const aligned=ref?d*(ref[4]-ref[1])>0:null
 const key=ref?Math.abs(edge-ref[d>0?3:2])<=avg*.5:null
 const target=resting(bars.slice(0,i+1),3,-d).find(p=>d*(p.v-b.c)>0)?.v
 const room=target==null?null:d*(target-b.c)>=avg
 const confluent=flips.some(z=>z.d===d&&z.flip>=s.k&&z.flip<=i)
 const checks=[['스윕',s.swept],['강한 몸통',strong],['상위 고저점',key],['상위 방향',aligned],['목표 여유',room],['IFVG',confluent]]
 return {target,checks,high:checks.slice(0,5).every(([,ok])=>ok)}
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
function overlay(d,n,base=[]){
 const bars=closed(d),start=d.bars.length-n
 const flips=inversions(bars)
 const events=flips.filter(z=>z.flip>=start).slice(-5)
 const shifts=deliveryShifts(bars,3).filter(s=>s.i>=start).slice(-4)
 for(const s of shifts){
  Object.assign(s,context(s,bars,base,flips))
  s.nextOpen=d.bars[s.i+1]?.[1]
 }
 const targets=[-1,1].map(dir=>qualified(bars,3,dir)[0]).filter(Boolean)
 const levels=shifts.map(s=>s.v).concat(targets.map(t=>t.v)).concat(events.flatMap(z=>[z.lo,z.hi]))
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
  const color=s.d>0?'#45e3bb':'#ff8097',v=y(s.v)
  line(X(s.k),v,X(s.i),v,color,s.high?[]:[4,2])
  ctx.fillStyle=color
  ctx.beginPath();ctx.arc(X(s.i),v,3,0,Math.PI*2);ctx.fill()
  if(s.nextOpen!=null){
   const u=X(s.i+1),a=y(s.nextOpen)
   ctx.beginPath();ctx.moveTo(u,a-5);ctx.lineTo(u+5,a);ctx.lineTo(u,a+5);ctx.lineTo(u-5,a);ctx.fill()
  }
  labels.unshift([(s.high?'★ ':'')+'CISD '+(s.d>0?'↑':'↓'),X(s.i),v+(s.d>0?-7:15),color])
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
function describe({shifts},baseName){
 const s=shifts.at(-1)
 if(!s)return 'CISD · 표시 구간에 확정 신호 없음'
 const parts=['CISD '+(s.d>0?'상승':'하락')+(s.high?' ★ 5조건 충족':''),time(s.t,true)+' KST 마감','● 기준선 '+fmt(s.v),
  '◆ 다음 봉 시가 '+(s.nextOpen==null?'대기':fmt(s.nextOpen))]
 if(s.target!=null)parts.push((s.d>0?'BSL ':'SSL ')+fmt(s.target))
 const checks=s.checks.map(([name,ok])=>name+(ok==null?' —':ok?' ✓':' ×'))
 return parts.join(' · ')+'\n'+(baseName?'상위 '+baseName+' · ':'')+checks.join('  ')
}
return {overlay,paint,describe}
})()
