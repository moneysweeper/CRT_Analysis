// SessionFlow a2197d7 — KST minutes relative to the trading date.
const sessionFlow=(()=>{
const colors=['#f4bb48','#619fff','#ff7588','#b08bff']
const pad=n=>String(n).padStart(2,'0'),hm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60)
const zoneNames=['아시아','런던','뉴욕 오전','뉴욕 오후']
function orb(start,stop,source,cutoff){
 const r={start,stop,status:'개장 대기',hits:0,events:[]}
 if(cutoff<start+15){
  if(cutoff>=start)r.status='범위 형성 중'
  return r
 }
 const first=start/5
 const box=[source[first],source[first+1],source[first+2]]
 if(box.some(b=>!b)){r.status='개장 데이터 부족';return r}
 r.high=Math.max(...box.map(b=>b.h))
 r.low=Math.min(...box.map(b=>b.l))
 r.mid=(r.high+r.low)/2
 r.status='돌파 대기'
 for(let t=start+15;t+5<=Math.min(cutoff,stop);t+=5){
  const b=source[t/5]
  if(!b){r.status='데이터 누락';return r}
  const above=b.z>r.high,below=b.z<r.low
  if(!r.dir){
   if(!(above||below))continue
   r.dir=above?1:-1
   r.breakAt=t+5
   r.events.push([t,b.z,'◆'])
   r.status='재시험 대기'
   continue
  }
  const up=r.dir===1
  if(up?below:above){r.status='반대편 이탈 · 무효';r.invalid=t+5;break}
  const outside=up?above:below
  const levels=up?[r.low,r.mid,r.high]:[r.high,r.mid,r.low]
  const touch=levels.find(v=>b.l<=v&&b.h>=v)
  if(outside&&touch!==undefined){
   r.hits++
   r.retest=t+5
   r.level=touch===r.mid?'0.5':touch===r.high?'상단':'하단'
   r.events.push([t,touch,'●'])
   r.status=r.level+' 재시험 '+r.hits+'회'
  }else if(!outside)r.status='범위 복귀 · 대기'
  else if(r.status==='범위 복귀 · 대기')r.status='재시험 대기'
  const prev=source.slice(t/5-20,t/5).filter(Boolean)
  if(prev.length===20&&r.retest&&outside&&!r.volume){
   const avg=prev.reduce((v,a)=>v+a.v,0)/20
   if(avg>0&&b.v>=3*avg&&(b.z-b.o)*r.dir>0){
    r.volume=(b.v/avg).toFixed(1)
    r.volumeAt=t+5
    r.events.push([t,b.z,'★'])
   }
  }
 }
 if(cutoff>=stop&&!r.invalid)r.status=r.status==='돌파 대기'?'돌파 없음':r.status==='재시험 대기'?'재시험 미확인':r.status
 return r
}
function summary(r,i,cutoff){
 const label=i?'뉴욕':'런던'
 const detail=r.high===undefined?'':`<div>상단 ${fmt(r.high)} · 0.5 ${fmt(r.mid)} · 하단 ${fmt(r.low)}</div>`
 const events=[r.dir&&('◆ '+hm(r.breakAt)+(r.dir>0?' 상향':' 하향')+' 돌파'),r.retest&&('● 마지막 '+hm(r.retest)+' 재시험'),r.volume&&('★ '+hm(r.volumeAt)+' 거래량 '+r.volume+'배'),r.invalid&&hm(r.invalid)+' 무효'].filter(Boolean)
 return `<div class="orbBox"><b style="color:${colors[i+1]}">${label} ${hm(r.start)} ORB</b>　${cutoff>=r.stop?'종료 · ':''}${r.status}${detail}<div>${events.join(' · ')}</div></div>`
}
const minute=60000,dayMs=86400000
const dateOf=t=>Math.floor(t/dayMs)*dayMs
const calendars=new Map()
function schedule(base){
 if(calendars.has(base))return calendars.get(base)
 const day=new Date(base).toISOString().slice(0,10)
 // At 09 UTC both regions have completed any clock change for this date.
 const ref=new Date(day+'T09:00:00Z')
 const hour=timeZone=>Number(new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'}).format(ref))
 const uk=hour('Europe/London')===10, us=hour('America/New_York')===5
 const l=uk?60:0,n=us?60:0
 // All three Silver Bullet windows follow New York, including London.
 const silver=[1020,1440,1680].map(a=>[a-n,a-n+60])
 const result={silver,opens:[1020-l,1410-n],sessions:[[480,780],[960-l,1140-l],[1350-n,1500-n],[1650-n,1800-n]]}
 calendars.set(base,result)
 return result
}
let visible=[true,true,true,true],reports=new Map(),serial=0
function init(state){
 visible=visible.map((_,i)=>state?.[i]!==false)
 $('markets').innerHTML=zoneNames.map((name,i)=>'<button style="--market:'+colors[i]+'" aria-pressed="'+visible[i]+'">'+name+'<small></small></button>').join('')
 Array.from($('markets').children).forEach((btn,i)=>btn.onclick=()=>{
  visible[i]=!visible[i]
  btn.setAttribute('aria-pressed',visible[i])
  saveSettings()
  if(reports.has(dateOf(Date.now())))showReports(dateOf(Date.now()))
  else update()
  draw()
 })
}
function analyze(rows,now){
 const index=new Map(rows.map(b=>[+b[0],{o:+b[1],h:+b[2],l:+b[3],z:+b[4],v:+b[5]}]))
 const result=new Map()
 for(let base=dateOf(now);base>=dateOf(+rows[0][0]);base-=dayMs){
  const {sessions,opens}=schedule(base)
  const cutoff=Math.min(1980,540+(now-base)/minute)
  const data=Array.from({length:396},(_,i)=>index.get(base+(i*5-540)*minute))
  const asia=data.slice(108,Math.min(156,Math.ceil(cutoff/5)))
  const levels=asia.length&&asia.every(Boolean)?[Math.max(...asia.map(b=>b.h)),Math.min(...asia.map(b=>b.l))]:[]
  result.set(base,{levels,cutoff,orbs:opens.map((t,i)=>orb(t,sessions[i+1][1],data,cutoff))})
 }
 return result
}
let owner='',older=null
function showReports(base){
 const r=reports.get(base),info=$('marketInfo')
 info.hidden=!visible.some(Boolean)
 info.innerHTML=r.orbs.map((o,i)=>visible[i+1]?summary(o,i,r.cutoff):'').join('')
}
async function update(){
 const token=++serial,c=coin,now=Date.now(),base=dateOf(now)
 if(owner!==c){reports.clear();older=null;owner=c}
 const {sessions}=schedule(base)
 sessions.forEach(([a,b],i)=>{
  const btn=$('markets').children[i],t=540+(now-base)/minute
  btn.querySelector('small').textContent=hm(a)+'–'+hm(b)
  btn.classList.toggle('current',t>=a&&t<b||i===0&&t>=1920)
 })
 const info=$('marketInfo')
 info.hidden=!visible.some(Boolean)
 if(info.hidden)return
 if(!reports.has(base))info.textContent='시장별 5분봉 조회 중'
 try{
  const path='klines?symbol='+c+'USDT&interval=5m&limit=1000'
  const rows=await api(path)
  if(token!==serial)return
  if(!rows.length||rows.at(-1)[6]<Date.now())throw Error()
  if(!older||older.at(-1)[0]<rows[0][0]-300000){
   const extra=await api(path+'&endTime='+(rows[0][0]-1)).catch(()=>[])
   if(token!==serial)return
   older=extra.length?extra:null
  }
  reports=analyze([...(older||[]),...rows],now)
  showReports(base)
 }catch{
  if(token!==serial)return
  reports.clear()
  info.textContent='시장 5분봉 조회 실패 · 시간대만 표시'
 }
 draw()
}
function silverTimes(t){
 return schedule(dateOf(t)).silver.map(([a,b],i)=>zoneNames[i+1]+' '+hm(a)+'–'+hm(b)).join(' · ')
}
function paintSilver({ctx,edge,first,last,h,w,line}){
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.font='bold 10px sans-serif';ctx.textAlign='center'
 for(let base=dateOf(first);base<=dateOf(last);base+=dayMs){
  for(const [a,b] of schedule(base).silver){
   const start=edge(base+(a-540)*minute),end=edge(base+(b-540)*minute)
   const l=Math.max(0,start),r=Math.min(w,end)
   if(l>=r)continue
   ctx.fillStyle='#c6e2ff22'
   ctx.fillRect(l,0,r-l,h)
   for(const p of [start,end])line(p,0,p,h,'#c6e2ff88',[3,4])
   ctx.fillStyle='#e0efff'
   if(r-l>=16)ctx.fillText(r-l>=58?'실버불릿':'SB',(l+r)/2,h-6)
  }
 }
 ctx.restore()
}
function paint({ctx,edge,first,last,h,w,y,line,front,past}){
 if(!visible.some(Boolean))return
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.font=desktopTools.matches?'500 10px Pretendard, sans-serif':'10px system-ui';ctx.textAlign='center'
 let occupied=-1
 for(let base=dateOf(first);base<=dateOf(last)+dayMs;base+=dayMs){
  const at=t=>edge(base+(t-540)*minute)
  const r=past?null:reports.get(base)
  schedule(base).sessions.forEach(([a,b],i)=>{
   if(!visible[i])return
   const col=colors[i],left=Math.max(0,at(a)),right=Math.min(w,at(b))
   if(!front&&right>left){
    ctx.fillStyle=col+'13';ctx.fillRect(left,0,right-left,h)
    for(const p of [at(a),at(b)])line(p,0,p,h,col+'77',[4,4])
    const name=zoneNames[i],size=ctx.measureText(name).width+8
    const mid=Math.max(size/2,Math.min(w-size/2,(left+right)/2))
    if(mid-size/2>=occupied){
     ctx.fillStyle=col+'21';ctx.fillRect(mid-size/2,0,size,16)
     ctx.fillStyle=col;ctx.fillText(name,mid,12);occupied=mid+size/2
    }
   }
   if(!front&&!i&&r)for(const v of r.levels)line(left,y(v),at(1980),y(v),col+'ad',[5,4])
  })
  if(!front||!r)continue
  for(const [i,o] of r.orbs.entries()){
   if(!visible[i+1])continue
   const col=colors[i+1],p=at(o.start),end=at(Math.min(o.stop,r.cutoff))
   line(p,17,p,h,col,[2,3])
   if(o.high===undefined)continue
   ctx.fillStyle=col+'65';ctx.fillRect(p,y(o.high),at(o.start+15)-p,y(o.low)-y(o.high))
   for(const v of [o.high,o.mid,o.low])line(p,y(v),end,y(v),col,v===o.mid?[3,3]:[])
   for(const [t,v,s] of o.events){
    ctx.fillStyle=s==='★'?'#ffd55a':'#e5f1ff';ctx.fillText(s,at(t+2.5),y(v)+3)
   }
  }
 }
 ctx.restore()
}
return {init,update,paint,paintSilver,silverTimes,schedule,analyze,get visible(){return visible}}
})()
