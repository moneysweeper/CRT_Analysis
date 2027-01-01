// Mirror OHLC so a short setup follows the same sequence as a long setup.
function weakLiquidity(rows,long){
 const b=long?rows:rows.map(([t,o,h,l,c])=>[t,-o,-l,-h,-c])
 const entries=[]
 let peak,trough,pair,setup
 function restore(s){
  if(long)return s
  const {gap,price,...rest}=s
  return {...rest,stop:-s.stop,target:-s.target,outer:-s.outer,
   price:price==null?undefined:-price,
   gap:gap&&{start:gap.start,lower:-gap.upper,upper:-gap.lower}}
 }
 for(let i=2;i<b.length;i++){
  const a=b[i-2],p=b[i-1],[,o,h,l,c]=b[i]
  if(p[2]>a[2]&&p[2]>=h){
   if(!setup&&peak&&p[2]<peak.value&&!pair){
    pair={first:peak.i,second:i-1,outer:peak.value,target:p[2],long,weak:true}
   }
   peak={i:i-1,value:p[2]}
  }
  if(p[3]<a[3]&&p[3]<=l)trough={i:i-1,value:p[3]}
  // Liquidity already taken cannot be a future target.
  if(pair&&h>=pair.target)pair=null
  if(peak&&h>peak.value)peak=null
  if(setup&&(h>=setup.target||l<setup.stop||(setup.gap&&c<setup.gap.lower)))setup=null
  if(setup){
   if(!setup.gap){
    if(i>=setup.sweep+2&&l>a[2]&&p[4]>p[1]&&c>setup.level)
     setup.gap={start:i-2,lower:a[2],upper:l}
   }else{
    const {lower,upper}=setup.gap
    if(l<=upper&&h>=lower)setup.touch??=i
    if(setup.touch!=null&&c>upper&&c>o){
     entries.push(restore({...setup,i,price:c}))
     setup=null
     peak=null
    }
   }
  }
  if(trough&&l<trough.value){
   if(pair&&!setup&&trough.i>pair.first&&i>pair.second){
    setup={...pair,sweep:i,stop:l,level:trough.value}
    pair=null
   }
   trough=null
  }
 }
 return {entries,pending:setup?restore(setup):pair}
}

function videoICT(rows){
 const sides=[weakLiquidity(rows,true),weakLiquidity(rows,false)]
 return {entries:sides.flatMap(v=>v.entries).sort((a,b)=>a.i-b.i),
  pending:sides.map(v=>v.pending).filter(Boolean)}
}
function weakStage(e){
 if(!e.sweep)return '2단계 · 스윕 대기'
 if(!e.gap)return '3단계 · FVG 대기'
 if(e.touch==null)return '4단계 · 재접촉 대기'
 return '5단계 · 반전 대기'
}
// Input consists exclusively of closed candles. Confirm pivots one bar later.
function scanICTShort(b){
 const entries=[]
 const sweeps=[]
 let high,low,s
 for(let i=2;i<b.length;i++){
  const a=b[i-2],p=b[i-1],[,,hi,lo,c]=b[i]
  const top=p[2]>a[2]&&p[2]>=hi
  const bottom=p[3]<a[3]&&p[3]<=lo
  if(top)high={i:i-1,value:p[2]}
  if(bottom)low={i:i-1,value:p[3]}

  if(s && (hi>s.stop || (s.gap && c>s.gap.upper)))s=null
  if(s?.gap){
   if(hi>=s.gap.lower && c<s.gap.lower){
    const target=b.slice(1,i-1).map((r,j)=>r[3]<b[j][3]&&r[3]<=b[j+2][3]?r[3]:Infinity).filter(v=>v<c).at(-1)
    entries.push({...s,i,price:c,target})
    s=null
   }
  }else if(s?.bos){
   // Allow the BOS candle to be the middle candle of the imbalance.
   if(hi<a[3])s.gap={lower:hi,upper:a[3],start:i-2}
   else s=null
  }else if(s?.choch){
   if(!s.lh && bottom && i-1>=s.choch)s.floor=p[3]
   if(s.floor!=null && top && p[2]<s.stop)s.lh=i-1
   if(s.lh && c<s.floor){
    s.bos=i
    if(hi<a[3])s.gap={lower:hi,upper:a[3],start:i-2}
   }
  }else if(s && c<s.protectedLow)s.choch=i

  if(high && hi>high.value){
   if(!s && low && low.i>high.i && c<high.value && c>=low.value){
    s={sweep:i,stop:hi,protectedLow:low.value}
    sweeps.push({i,level:high.value})
   }
   high=null
  }
  if(low && c<low.value)low=null
 }
 return {entries,pending:s,sweeps}
}

function scanICT(b){
 // Reflect prices so both directions share exactly the same confirmation rules.
 const short=scanICTShort(b)
 const long=scanICTShort(b.map(([t,o,h,l,c])=>[t,-o,-l,-h,-c]))
 function restore(e){
  const {gap,stop,protectedLow,floor,lh,price,target,...rest}=e
  return {...rest,long:true,stop:-stop,protectedHigh:-protectedLow,hl:lh,
   ceiling:floor==null?undefined:-floor,price:price==null?undefined:-price,
   target:target==null?undefined:-target,
   gap:gap && {start:gap.start,lower:-gap.upper,upper:-gap.lower}}
 }
 const entries=short.entries.concat(long.entries.map(restore)).sort((a,b)=>a.i-b.i)
 const pending=[short.pending,long.pending && restore(long.pending)].filter(Boolean)
 // Stage one remains a historical event even if later stages invalidate.
 const valid=new Set([...pending,...entries].map(e=>e.sweep+'-'+Boolean(e.long)))
 const sweeps=short.sweeps.map(e=>({...e,bull:false}))
  .concat(long.sweeps.map(({i,level})=>({i,level:-level,bull:true})))
  .sort((a,b)=>a.i-b.i)
  .map(e=>({...e,invalid:!valid.has(e.i+'-'+e.bull),start:b[e.i][0],at:b[e.i][6]+1,close:b[e.i][4]}))
 const last=sweeps.at(-1)
 const lastSweep=last?{i:last.i,long:last.bull,at:last.at}:null
 return {entries,pending,lastSweep,sweeps}
}

function ictStage(s){
 const side=s.long?'롱 ':'숏 '
 if(s.gap)return side+(s.long?'FVG 반등 대기':'FVG 반락 대기')
 if(s.bos)return side+'FVG 확인 중'
 if(s.hl||s.lh)return side+(s.long?'상승 BOS 대기':'하락 BOS 대기')
 if(s.choch)return side+(s.long?'높은 저점 대기':'낮은 고점 대기')
 return side+'스윕 · CHoCH 대기'
}

// Place pivots on their source candle and gaps on their third (confirmation) candle.
function ictSteps(e){
 const up=!!e.long
 if(e.weak)return [
  [e.first,up?'① 고점':'① 저점',!up],
  [e.second,up?'② LH 목표':'② HL 목표',!up],
  [e.sweep,'③ 스윕',up],
  [e.gap&&e.gap.start+2,'④ FVG',up],
  [e.touch,'⑤ 재접촉',up],
  [e.i,up?'⑥ 롱 반전':'⑥ 숏 반전',up]
 ].filter(([i])=>i!=null)
 return [
  [e.sweep,'1 SWEEP',up],
  [e.choch,'2 CHoCH',!up],
  [up?e.hl:e.lh,up?'3 HL':'3 LH',up],
  [e.bos,'4 BOS',!up],
  [e.gap && e.gap.start+2,'5 FVG',up],
  [e.i,up?'6 ICT 롱':'6 ICT 숏',up]
 ].filter(([i])=>i!=null)
}

function drawICTSteps(setups,closed,offset,{ctx,w,h,x,y,line,text}){
 const marks=[]
 ctx.font=desktopTools.matches?'500 11px Pretendard, sans-serif':'11px system-ui'
 for(const e of setups){
  for(const [i,label,below] of ictSteps(e)){
   if(i<offset)continue
   const px=x(i-offset),py=y(closed[i][below?3:2])
   const width=Math.ceil(ctx.measureText(label).width)+10
   const left=Math.max(0,Math.min(w-width,px-width/2))
   marks.push({px,py,left,width,label,below,long:e.long,weak:e.weak,entry:i===e.i&&(!e.weak||label.startsWith("⑥"))})
  }
 }
 // Reserve entry labels first. Stagger adjacent steps, including simultaneous BOS/FVG.
 const placed=[]
 for(const m of marks.sort((a,b)=>Number(b.entry)-Number(a.entry)||b.px-a.px)){
  const {px,py,left,width,below}=m
  findSlot: for(const down of [below,!below]){
   for(let distance=7;distance<h;distance+=18){
    const top=Math.round(down?py+distance:py-distance-16)
    if(top<1||top+16>=h)break
    if(placed.some(r=>Math.abs(top-r.top)<18 && left<r.left+r.width+2 && left+width+2>r.left))continue
    m.top=top
    m.color=m.long?'#36d5bb':'#ff7893'
    placed.push(m)
    line(px,py,px,down?top:top+16,m.color,[2,2])
    ctx.fillStyle=m.color
    ctx.fillRect(px-1.5,py-1.5,3,3)
    break findSlot
   }
  }
 }
 for(const {left,top,width,label,color,entry,weak} of placed){
  if(weak&&!entry){
   text(label,left+5,top+12,color)
   continue
  }
  ctx.fillStyle=entry?color:'#101520'
  ctx.fillRect(left,top,width,16)
  ctx.fillStyle=color
  ctx.fillRect(left,top,2,16)
  text(label,left+5,top+12,entry?'#070d15':color)
 }
}

// Candles are chronological. The exchange end timestamp is inclusive.
function closedICTBars(bars,asOf=Date.now()){
 const cutoff=Math.min(asOf,Date.now())
 let count=bars.length
 while(count&&!(Number.isFinite(bars[count-1][6])&&bars[count-1][6]<cutoff))count--
 return count===bars.length?bars:bars.slice(0,count)
}
const ictChartCache=new WeakMap()
function prepareICT(d,n){
 // Never promote an unfinished snapshot simply because local time advanced.
 const available=d.closed?d.bars:d.bars.slice(0,-1)
 const closed=d.past?d.bars:closedICTBars(available,d.asOf)
 let snapshot=ictChartCache.get(d.bars)
 if(!snapshot||snapshot.closed.length!==closed.length){
  snapshot={closed,original:scanICT(closed),video:videoICT(closed)}
  ictChartCache.set(d.bars,snapshot)
 }
 return {...snapshot,offset:d.bars.length-n}
}
function shadeICTSweeps({original,offset},ctx,x,step,bottom){
 ctx.save()
 for(const {i,bull,invalid} of original.sweeps){
  if(invalid||i<offset)continue
  ctx.fillStyle=bull?'rgba(45,211,133,.18)':'rgba(255,82,105,.18)'
  ctx.fillRect(x(i-offset)-step/2,0,step,bottom)
 }
 ctx.restore()
}
function paintICT({closed,original,video,offset},{ctx,d,w,h,x,y,line,text}){
 const entries=original.entries.concat(video.entries).sort((a,b)=>a.i-b.i)
 const pending=original.pending.concat(video.pending)
 const stage=original.pending.map(ictStage).join(' / ')||'고점·저점 스윕 대기'
 const last=entries.at(-1)
 let label=(d.past?'과거 · ':'')+'ICT '+stage
 if(last && last.i>=offset){
  const bar=closed[last.i]
  const stamp=bar[6]!=null?bar[6]+1:bar[0]+900000
  label+=' · 최근 '+(last.long?'롱 ':'숏 ')+time(stamp,true)+' KST · 종가 '+fmt(last.price)+' · 손절 기준 '+fmt(last.stop)+(last.long?' 미만':' 초과')
  if(last.target!=null)label+=(last.long?" · 목표 고점 ":" · 목표 저점 ")+fmt(last.target)
 }
 const recent=video.entries.at(-1)
 const progress=video.pending.map(e=>(e.long?'롱 ':'숏 ')+weakStage(e)+' · 목표 '+fmt(e.target))
 if(recent&&recent.i>=offset)progress.push('⑥ '+(recent.long?'롱':'숏')+' 반전 '+time(closed[recent.i][0],true)+' 봉')
 label+=' | 약한 유동성 · '+(progress.join(' / ')||'① 스윙 쌍 대기')
 const info=$('ictInfo')
 if(info.textContent!==label)info.textContent=label
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 for(const e of entries.concat(pending.filter(e=>e.gap))){
  if(e.i!=null && e.i<offset)continue
  const left=x(e.gap.start-offset),right=e.i==null?w:x(e.i-offset)
  const upper=y(e.gap.upper),lower=y(e.gap.lower)
  ctx.fillStyle=e.long?'rgba(54,213,187,.18)':'rgba(255,177,66,.18)'
  ctx.fillRect(left,upper,right-left,lower-upper)
  const edge=e.long?upper:lower
  line(left,edge,right,edge,e.long?'#36d5bb':'#ffc665',[3,3])
 }
 for(const e of [...video.pending,...video.entries.slice(-1)]){
  if(!e.sweep&&e.second<offset)continue
  if(e.i!=null&&e.i<offset)continue
  const right=e.i==null?w:x(e.i-offset)
  for(const [j,value] of [[e.first,e.outer],[e.second,e.target]]){
   line(Math.max(0,x(j-offset)),y(value),right,y(value),e.long?'#36d5bb':'#ff7893',[5,4])
  }
 }
 drawICTSteps(entries.concat(pending),closed,offset,{ctx,w,h,x,y,line,text})
 ctx.restore()
}
if(typeof module!=='undefined')module.exports=scanICT
if(typeof module!=='undefined')module.exports.steps=ictSteps

if(typeof module!=='undefined')module.exports.video=videoICT

if(typeof module!=='undefined')module.exports.closedBars=closedICTBars
