// The input arrays contain closed Binance candles, with inclusive end times.
const crtPairs={'1m':'1h','3m':'1h','5m':'4h','1h':'1d','4h':'1w'}
const nyHour=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'})
function crtKey(history,s,long){
 const side=long?3:2,sign=long?1:-1
 const touches=(low,high)=>s[2]>=low&&s[3]<=high
 for(let i=history.length-2;i>=1;i--){
  const p=history[i],v=p[side]*sign
  if(v<history[i-1][side]*sign&&v<history[i+1][side]*sign&&s[side]*sign<v&&
     history.slice(i+1).every(b=>b[side]*sign>=v))return long?'이전 저점':'이전 고점'
  const next=history[i+1],prev=history[i-1]
  const lo=long?prev[2]:next[2],hi=long?next[3]:prev[3]
  if(hi>lo&&touches(lo,hi)&&history.slice(i+2).every(b=>long?b[3]>lo:b[2]<hi))return 'FVG'
  if((p[4]-p[1])*sign<0&&(long?next[4]>p[2]:next[4]<p[3])&&touches(p[3],p[2])&&
     history.slice(i+2).every(b=>long?b[3]>=p[3]:b[2]<=p[2]))return 'OB'
 }
}
// Group complete child bars on UTC boundaries. The two inner candles must both be in C3.
function crtContinuation(base,i,long,period){
 const hour=3600000
 const sizes=period==='1h'?[4,24]:period==='4h'?[24]:[]
 for(const hours of sizes){
  const size=hours*hour,unit=period==='1h'?hour:4*hour
  const start=Math.floor(base[i][0]/size)*size
  if(base[i-1][0]<start)continue
  const group=t=>base.slice(0,i-1).filter(b=>b[0]>=t&&b[0]<t+size)
  const a=group(start-2*size),b=group(start-size)
  if(a.length!==size/unit||b.length!==size/unit)continue
  const edge=rows=>long?Math.max(...rows.map(r=>r[2])):Math.min(...rows.map(r=>r[3]))
  if(long?b.at(-1)[4]<=edge(a):b.at(-1)[4]>=edge(a))continue
  const target=edge(b)
  if(base.slice(0,i+1).some(r=>r[0]>=start&&(long?r[2]>=target:r[3]<=target)))continue
  return {size,name:(hours===24?'일봉':'4시간')+' 지속',target}
 }
}
function scanCRT(base,lower,period){
 const signals=[]
 let stage='한쪽 스윕 대기'
 for(let j=1;j<base.length;j++){
  const a=base[j-1],s=base[j]
  if(s[6]<lower[0]?.[0]||s[6]>lower.at(-1)?.[6])continue
  stage='한쪽 스윕 대기'
  const long=s[3]<a[3],short=s[2]>a[2]
  if(long===short||s[4]<=a[3]||s[4]>=a[2])continue
  const trend=crtContinuation(base,j,long,period)
  const key=crtKey(base.slice(Math.max(0,j-61),j),s,long)
  if(!trend&&(!key||period==='1h'&&![20,21,3,6,9,10].includes(+nyHour.format(s[0])))){
   stage=key?'뉴욕 시간 제외':'주요 가격대 미충족'
   continue
  }
  const direction=long?'롱':'숏',level=long?a[3]:a[2],target=trend?.target??(long?a[2]:a[3])
  const name=trend?.name??'반전 · '+key
  stage=name+' · '+direction+' · TBS 미확인'
  const end=lower.findIndex(r=>r[6]===s[6])
  if(end<0)continue
  // First body break of the swept boundary, after 2–6 inside candles.
  const inside=r=>r[2]<=a[2]&&r[3]>=a[3]&&(long?r[3]>level:r[2]<level)
  for(let k=Math.max(0,end-60);k<=end;k++){
   const t=lower[k]
   if(t[0]<s[0]||!(long?t[4]<level:t[4]>level))continue
   let count=0
   while(k>count&&inside(lower[k-count-1])&&lower[k-count-1][0]>=a[0])count++
   if(count<2||count>6||k===count&&lower[0][0]>a[0])break
   const m=lower[k+1]
   stage=name+' · '+direction+' · 장악봉 대기'
   if(!m)break
   stage='장악 조건 미충족'
   if(trend&&m[6]>=Math.floor(s[0]/trend.size)*trend.size+trend.size)break
   if(long?!(t[4]<t[1]&&m[1]<=t[4]&&m[4]>=t[1]&&m[4]>level):
            !(t[4]>t[1]&&m[1]>=t[4]&&m[4]<=t[1]&&m[4]<level))break
   const i=Math.max(end,k+1),stop=long?Math.min(t[3],m[3]):Math.max(t[2],m[2])
   stage='목표 또는 손절 경계 선도달'
   if(lower.slice(k+1,i+1).some(r=>long?r[2]>=target:r[3]<=target)||
      lower.slice(k+2,i+1).some(r=>long?r[3]<=stop:r[2]>=stop))break
   signals.push({i,k,long,name,level,stop,target,mid:trend?null:(a[2]+a[3])/2,price:lower[i][4],time:lower[i][6]+1})
   stage=name+' · '+direction+' 확정'
   break
  }
 }
 return {signals,stage}
}
// Closed 4h pair → prior hour sweep → 5m change in state of delivery.
function scanSmt(main,peer,bars){
 const hour=3600000,step=hour/12,block=4*hour
 const paired=new Map(peer.map(r=>[r[0],r]))
 const signals=[]
 let stage='4H 비교 자료 대기'
 for(let j=1;j<main.length;j++){
  const a=main[j-1],b=main[j],start=b[6]+1
  if(start>bars.at(-1)?.[6]+1||start+block<=bars[0]?.[0])continue
  const p=paired.get(a[0]),q=paired.get(b[0])
  stage='4H 비교 자료 대기'
  if(!p||!q||a[6]!==p[6]||b[6]!==q[6]||b[0]!==a[6]+1)continue
  // Trade the lagging high (short) or the stronger low (long).
  const short=b[2]<a[2]&&q[2]>p[2],long=b[3]>a[3]&&q[3]<p[3]
  stage=short&&long?'양방향 SMT 제외':'4H SMT 대기'
  if(short===long)continue
  const dir=long?1:-1,side=long?3:2
  const prefix='4H SMT '+(long?'롱':'숏')
  stage=prefix+' → 1H TS 대기'
  let watch
  for(let i=12;i<bars.length;i++){
   const r=bars[i],t=r[0]
   if(t<start||t>=start+block)continue
   const h=Math.floor(t/hour)*hour
   const first=i-(t-h)/step
   if(first<12||!Number.isInteger(first)||bars[first-12][0]!==h-hour||
      bars[i-12][0]!==t-hour){watch=null;continue}
   const prev=bars.slice(first-12,first)
   const boundary=long?Math.min(...prev.map(v=>v[3])):Math.max(...prev.map(v=>v[2]))
   if(watch&&(t>=watch.expires||dir*(r[side]-watch.stop)<0))watch=null
   if(!watch&&dir*(r[side]-boundary)<0){
    // Opening price of the last uninterrupted move into the sweep.
    let k=i
    if(dir*(r[4]-r[1])>=0)k--
    const last=k
    while(k>=first-12&&dir*(bars[k][4]-bars[k][1])<0)k--
    watch=k===last?null:{k:i,level:bars[k+1][1],stop:r[side],boundary,expires:h+2*hour}
   }
   stage=prefix+(watch?' → 1H TS → 5분 CISD 대기':' → 1H TS 대기')
   if(!watch||i===watch.k||dir*(r[4]-watch.boundary)<=0||
      dir*(r[4]-watch.level)<=0||dir*(r[4]-r[1])<=0)continue
   if(bars[i-1][6]+1!==t||dir*(bars[i-1][4]-watch.level)>0)continue
   const risk=dir*(r[4]-watch.stop)
   if(risk<=0)continue
   signals.push({...watch,i,long,name:'SMT·TS·CISD',price:r[4],time:r[6]+1,target:r[4]+dir*2*risk})
   stage=prefix+' → TS → CISD 확정'
   break
  }
 }
 return {signals,stage}
}

function paintCRT({ctx,d,n,w,h,x,y,line,text}){
 const info=$('crtSignalInfo')
 if(!crtPairs[display]||frame!==crtPairs[display]){
  info.textContent='CRT 차트 → 기준봉  1·3분 → 1시간 / 5분 → 4시간 / 1시간 → 1일 / 4시간 → 1주'
  return
 }
 const {signals,stage}=scanCRT(data[coin].closed?data[coin].bars:data[coin].bars.slice(0,-1),d.closed?d.bars:d.bars.slice(0,-1),frame)
 let smtStatus=''
 if(display==='5m'){
  const peer=coin==='BTC'?'ETH':'BTC'
  const other=data[peer]
  const extra=scanSmt(data[coin].bars.slice(0,-1),other?.bars.slice(0,-1)??[],d.bars.slice(0,-1))
  smtStatus=' · '+coin+'/'+peer+' 비교 · '+extra.stage
  for(const hit of extra.signals){
   const same=signals.find(s=>s.i===hit.i&&s.long===hit.long)
   if(same)Object.assign(same,hit,{name:same.name+' + '+hit.name})
   else signals.push(hit)
  }
  signals.sort((a,b)=>a.i-b.i)
 }
 const offset=d.bars.length-n
 const last=signals.at(-1)
 let label='CRT '+frames[frame]+' · '+stage+smtStatus
 if(last&&last.i>=offset)label+=' | 최근 '+last.name+' '+(last.long?'롱':'숏')+' '+time(last.time,true)+' KST · 종가 '+fmt(last.price)+' · 손절 경계 '+fmt(last.stop)+(last.mid==null?'':' · 50% '+fmt(last.mid))+(last.boundary!=null?' · 2R 목표 ':' · 목표 ')+fmt(last.target)
 if(info.textContent!==label)info.textContent=label
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 for(const s of signals){
  if(s.i<offset)continue
  const px=x(s.i-offset),tx=x(s.k-offset),color=s.long?green:red
  const py=y(d.bars[s.i][s.long?3:2])
  const top=Math.max(1,Math.min(h-17,py+(s.long?9:-25)))
  const left=Math.max(0,Math.min(w-50,px-25))
  line(tx,y(s.level),px,y(s.level),color,[3,2])
  if(s.boundary!=null){
   const sy=y(s.stop)
   if(tx>=0)text('TS',Math.min(w-18,tx),sy+(s.long?14:-6),'#ffc665')
   text('CISD',Math.max(0,Math.min(w-32,px-16)),y(s.level)+(s.long?-6:14),color)
  }else if(tx>=0)text('TBS',Math.min(w-24,tx),y(s.level)+(s.long?-6:13),color)
  line(px,py,px,top+8,color)
  ctx.fillStyle=color;ctx.fillRect(left,top,50,16)
  text(s.long?'CRT 롱':'CRT 숏',left+5,top+12,'#080d14')
 }
 ctx.restore()
}
if(typeof module!=='undefined')module.exports=Object.assign(scanCRT,{scanSmt})
