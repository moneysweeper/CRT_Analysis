// Input consists exclusively of closed candles. Confirm pivots one bar later.
function scanICTShort(b){
 const entries=[]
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
   if(!s && low && low.i>high.i && c<high.value && c>=low.value)
    s={sweep:i,stop:hi,protectedLow:low.value}
   high=null
  }
  if(low && c<low.value)low=null
 }
 return {entries,pending:s}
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
 return {entries,pending}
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
 ctx.font='11px system-ui'
 for(const e of setups){
  for(const [i,label,below] of ictSteps(e)){
   if(i<offset)continue
   const px=x(i-offset),py=y(closed[i][below?3:2])
   const width=Math.ceil(ctx.measureText(label).width)+10
   const left=Math.max(0,Math.min(w-width,px-width/2))
   marks.push({px,py,left,width,label,below,long:e.long,entry:i===e.i})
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
 for(const {left,top,width,label,color,entry} of placed){
  ctx.fillStyle=entry?color:'#101520'
  ctx.fillRect(left,top,width,16)
  ctx.fillStyle=color
  ctx.fillRect(left,top,2,16)
  text(label,left+5,top+12,entry?'#070d15':color)
 }
}

function paintICT({ctx,d,n,w,h,x,y,line,text}){
 const closed=d.past?d.bars:d.bars.slice(0,-1)
 const {entries,pending}=scanICT(closed)
 const offset=d.bars.length-n
 const stage=pending.map(ictStage).join(' / ')||'고점·저점 스윕 대기'
 const last=entries.at(-1)
 let label=(d.past?'과거 · ':'')+'ICT '+stage
 if(last && last.i>=offset){
  const bar=closed[last.i]
  const stamp=bar[6]!=null?bar[6]+1:bar[0]+900000
  label+=' · 최근 '+(last.long?'롱 ':'숏 ')+time(stamp,true)+' KST · 종가 '+fmt(last.price)+' · 손절 기준 '+fmt(last.stop)+(last.long?' 미만':' 초과')
  if(last.target!=null)label+=(last.long?" · 목표 고점 ":" · 목표 저점 ")+fmt(last.target)
 }
 label+=ictAlert(pending,closed,d.past)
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
 drawICTSteps(entries.concat(pending),closed,offset,{ctx,w,h,x,y,line,text})
 ctx.restore()
}
if(typeof module!=='undefined')module.exports=scanICT
if(typeof module!=='undefined')module.exports.steps=ictSteps

const alertState=new Map()
function ictAlert(pending,closed,past){
 if(past||document.hidden||!$('ict').checked||!confirmedFvg(pending,closed,display,Date.now()).length)return ''
 const key=new URLSearchParams({coin,period:display,end:closed.at(-1)[6]+1}).toString()
 for(const [id,item] of alertState)if(item.until<=Date.now())alertState.delete(id)
 if(!alertState.has(key)){
  const item={text:'전송 중',until:closed.at(-1)[6]+3600001}
  alertState.set(key,item)
  fetch('/api/ict?'+key,{method:'POST',headers:{'X-ICT':'5'},signal:AbortSignal.timeout(24000)})
   .then(r=>{
    if(r.status===503||[404,405].includes(r.status)||!r.headers.get('content-type')?.includes('application/json'))item.text='서버 설정 필요'
    else if(r.status===200)item.text='전송 완료'
    else throw Error()
   }).catch(()=>{item.text='확인 실패 · 재시도 대기';item.until=Date.now()+30000})
   .finally(()=>draw())
 }
 return ' · 텔레그램 '+alertState.get(key).text
}
