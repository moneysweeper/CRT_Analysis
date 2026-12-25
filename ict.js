// Input consists exclusively of closed candles. Confirm pivots one bar later.
function scanICT(b){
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

function paintICT({ctx,d,n,w,h,x,y,line,text}){
 const closed=d.past?d.bars:d.bars.slice(0,-1)
 const {entries,pending:s}=scanICT(closed)
 const offset=d.bars.length-n
 const stage=s?.gap?'FVG 반락 대기':s?.bos?'FVG 확인 중':s?.lh?'하락 BOS 대기':s?.choch?'CHoCH · 낮은 고점 대기':s?'스윕 · CHoCH 대기':'고점 스윕 대기'
 const last=entries.at(-1)
 let label=(d.past?'과거 · ':'')+'ICT '+stage
 if(last && last.i>=offset){
  const bar=closed[last.i]
  const stamp=bar[6]!=null?bar[6]+1:bar[0]+900000
  label+=' · 최근 숏 '+time(stamp,true)+' KST · 종가 '+fmt(last.price)+' · 손절 기준 '+fmt(last.stop)+' 초과'
  if(last.target!=null)label+=" · 목표 저점 "+fmt(last.target)
 }
 const info=$('ictInfo')
 if(info.textContent!==label)info.textContent=label
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 for(const e of s?.gap?[...entries,s]:entries){
  if(e.i!=null && e.i<offset)continue
  const left=x(e.gap.start-offset),right=e===s?w:x(e.i-offset)
  const upper=y(e.gap.upper),lower=y(e.gap.lower)
  ctx.fillStyle='rgba(255,177,66,.18)'
  ctx.fillRect(left,upper,right-left,lower-upper)
  line(left,lower,right,lower,'#ffc665',[3,3])
  if(e===s)continue
  const t=y(closed[e.i][2])
  line(right,t,right,t-10,'#ff617e')
  const l=Math.max(0,Math.min(w-48,right-24))
  ctx.fillStyle='#88233f';ctx.fillRect(l,t-23,48,14)
  text('ICT 숏',l+6,t-12,'#fff')
 }
 ctx.restore()
}
if(typeof module!=='undefined')module.exports=scanICT
