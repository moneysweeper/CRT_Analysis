const $=id=>document.getElementById(id)
const coins=Object.keys(history15)
const frames={'1m':'1분','3m':'3분','5m':'5분','15m':'15분','30m':'30분','1h':'1시간','4h':'4시간','1d':'1일','1w':'1주'}
const green='#36d5bb',red='#ff617e',gray='#a6b0c6'
const autoBase={'1m':'15m','3m':'30m','5m':'1h','15m':'4h','30m':'4h','1h':'1d'}
const storageKey='crt.dashboard.v1'
function readSettings(){
 try{return JSON.parse(localStorage.getItem(storageKey)) || {}}
 catch{return {}}
}
function saveSettings(){
 try{
 localStorage.setItem(storageKey,JSON.stringify({coin,display,frame,count:$('count').value,ob:$('ob').checked,open:!panel.hidden}))
 }catch{/* Storage may be disabled. Keep the dashboard usable. */}
}
const saved=readSettings()
let display=Object.keys(autoBase).includes(saved.display)?saved.display:'5m'
let coin=coins.includes(saved.coin)?saved.coin:'BTC'
let frame=Object.values(autoBase).includes(saved.frame)?saved.frame:autoBase[display]
let request=0,busy=false
if([...$('count').options].some(o=>o.value===saved.count))$('count').value=saved.count
let data={},hover=null
const previousClose={}
const fmt=(n,c=coin)=>n.toLocaleString('en-US',{maximumFractionDigits:{BTC:2,ETH:2,SOL:3,ADA:5,NEAR:4}[c]})
const time=(t,full=false)=>new Date(t+32400000).toISOString().slice(full?5:11,full?16:19).replace('T',' ')
function pct(n){
 const value=Number(n.toFixed(2))
 if(value===0)return '<b>0.00%</b>'
 return '<b class="'+(value>0?'up':'down')+'">'+(value>0?'▲ +':'▼ ')+value.toFixed(2)+'%</b>'
}
async function loadClose(c){
 const day=Math.floor(Date.now()/86400000)*86400000
 if(previousClose[c]?.day===day)return
 const rows=await api('klines?symbol='+c+'USDT&interval=1d&limit=2')
 const prev=rows[0],close=Number(prev[4])
 if(rows[1]?.[0]===day && prev[6]===day-1 && close>0 && Number.isFinite(close)){
 previousClose[c]={day,close}
 }
}
function sweep(a,b){
 const high=b[2]>a[2],low=b[3]<a[3]
 if(high&&low)return ['양방향','']
 if(b[4]>a[2])return ['상단 돌파','up']
 if(b[4]<a[3])return ['하단 이탈','down']
 return low?['롱 스윕','up']:high?['숏 스윕','down']:['범위 내','']
}
function signal(b,i=b.length-1){
 const [label,cls]=sweep(b[i-1],b[i])
 return '<b class="'+cls+'">'+label+'</b>'
}
function buttons(id,items,active,action){
 $(id).replaceChildren(...items.map((label,i)=>{
 const btn=document.createElement('button')
 btn.innerHTML=label
 btn.className=i===active?'active':''
 btn.setAttribute('aria-pressed',i===active)
 btn.onclick=()=>action(i)
 return btn
 }))
}
function render(){
 const labels=coins.map(c=>{
 const p=data[c]?.bars.at(-1)[4],ref=previousClose[c]
 const change=p&&!data[c].past&&ref&&Date.now()>=ref.day&&Date.now()<ref.day+86400000
  ?(p-ref.close)/ref.close*100:null
 return c+(data[c]?.past?' 과거':'')+'<span>'+(p?fmt(p,c):'—')+'</span>'+(change==null?'—':pct(change))
 })
 function select(i){coin=coins[i];saveSettings();hover=null;loadChart()}
 buttons('coins',labels,coins.indexOf(coin),select)
 buttons('scan',coins.map(c=>c+' '+(data[c]?(data[c].past?'과거 · ':'')+signal(data[c].bars):'—')),coins.indexOf(coin),select)
 $('pair').textContent=coin+'/USDT · '+frames[display]
 for(const id of ['price','state','levels','legend','ohlc','timer'])$(id).textContent=''
 const d=data[coin]
 if(d){
 const b=d.bars,a=b.at(-2),last=b.at(-1)
 $('price').textContent=fmt(last[4])
 $('state').innerHTML=(frames[frame]+(d.past?' 과거 · ':' 진행 · '))+signal(b)
 $('levels').innerHTML=[['기준봉 KST',time(a[0],true)],['고가 · H',fmt(a[2])],['중간값 · EQ',fmt((a[2]+a[3])/2)],['저가 · L',fmt(a[3])],['직전 마감 판정',signal(b,b.length-2)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
 }else $('state').textContent=busy?'조회 중':'시세 연결 실패'
 clock();draw()
}
let chartData,chartId=0,loading=false
function chartBars(){
 if(frame===display)return data[coin]
 if(data[coin]?.past)return
 return chartData
}
async function candles(c,f){
 const rows=await api('klines?symbol='+c+'USDT&interval='+f+'&limit=300')
 const end=Number(rows.at(-1)[6])
 if(rows.length<25||end<Date.now()||rows.at(-1)[0]>Date.now()+5000)throw Error('stale')
 return {bars:rows.map(r=>[...r.slice(0,7).map(Number),r[9]==null?NaN:+r[9]]),end}
}
async function loadChart(reset=true){
 const id=++chartId
 if(reset)chartData=null
 loading=display!==frame
 if(reset)render()
 if(!loading)return
 const result=await candles(coin,display).catch(()=>null)
 if(id!==chartId)return
 chartData=result
 loading=false
 render()
}
for(const key of Object.keys(autoBase))$('chart').add(new Option(frames[key],key))
for(const key of new Set(Object.values(autoBase)))$('base').add(new Option(frames[key],key))
$('chart').value=display
$('base').value=frame
function changeBase(value){
 frame=value
 saveSettings()
 $('base').value=frame
 data={}
 hover=null
 refresh(true)
}
$('chart').onchange=e=>{
 display=e.target.value
 changeBase(autoBase[display])
}
$('base').onchange=e=>changeBase(e.target.value)
function clock(){
 const d=chartBars()
 if(!d){
 $('timer').textContent=loading||busy?'조회 중':data[coin]?.past?'과거 자료는 동일 시간봉만 지원':'차트 연결 실패'
 return
 }
 if(!d)return
 const s=Math.max(0,Math.ceil((d.end+1-Date.now())/1000))
 $('timer').innerHTML=d.past?'과거 자료 · '+time(d.bars.at(-1)[0],true)+' KST':s?'봉 마감까지 <b>'+[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')+'</b>':'새 봉 조회 대기'
}
async function api(path){
 for(const host of ['data-api.binance.vision','api.binance.com']){
 try{
 const r=await fetch('https://'+host+'/api/v3/'+path,{signal:AbortSignal.timeout(4200),cache:'no-store'})
 if(r.ok)return await r.json()
 }catch{}
 }
 throw Error('market unavailable')
}
async function refresh(reset=false){
 loadChart(reset===true)
 const id=++request,f=frame
 busy=true
 $('refresh').disabled=true
 $('status').textContent='바이낸스 조회 중 · 10초 갱신'
 render()
 const next={}
 await Promise.allSettled([
 ...coins.map(async c=>{next[c]=await candles(c,f)}),
 ...coins.map(loadClose)
 ])
 if(id!==request)return
 const n=Object.keys(next).length
 if(f==='15m'&&display===f)for(const c of coins)if(!next[c]){
 next[c]={bars:history15[c],past:true}
 }
 data=next;busy=false
 $('refresh').disabled=false
 $('status').innerHTML='<b class="'+(n===5?'up':'down')+'">● '+n+'/5 연결</b> · '+time(Date.now())+' KST · 10초 갱신 · 전일 대비(09시 KST)'+(n<5?(f==='15m'&&display===f?' · 미연결 종목은 과거 자료':' · 미연결 종목은 재시도 중'):'')
 hover=null;render()
}
const canvas=$('mainCanvas'),panel=$('crtPanel'),toggle=$('toggleCRT')
function showCRT(open){
 panel.hidden=!open
 saveSettings()
 toggle.setAttribute('aria-expanded',String(open))
 toggle.textContent=open?'←':'→'
 toggle.title='CRT 기준봉 차트 '+(open?'닫기':'열기')
 toggle.setAttribute('aria-label',toggle.title)
 hover=null
 draw()
}
toggle.onclick=()=>showCRT(panel.hidden)
$('closeCRT').onclick=()=>{showCRT(false);toggle.focus()}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!panel.hidden)$('closeCRT').click()
})
const blockCache=new WeakMap()
function drawBlocks({ctx,d,n,w,W,h,x,y,step,high,low,line,text,pointer,info}){
 const start=d.bars.length-n
 if(d.past){
  if(info)info.textContent='과거 자료에는 오더블록 체결량 정보가 없습니다.'
  return
 }
 let cached=blockCache.get(d)
 if(cached?.start!==start){
  const bars=d.bars.slice(0,-1).map(([openTime,o,h,l,c,volume,end,buy])=>({openTime,o,h,l,c,volume,t:end+1,buy}))
  cached={start,bars,blocks:chartBlocks(bars,start)}
  blockCache.set(d,cached)
 }
 const {blocks,bars}=cached
 const visible=blocks.filter(z=>z.top>=low&&z.bottom<=high)
 const gutter=W<480?76:108
 const edge=z=>Math.max(0,x(z.from-start)-step/2)
 const top=z=>y(Math.min(high,z.top)),bottom=z=>y(Math.max(low,z.bottom))
 const color=z=>z.bullish?'#35d5aa':'#ff7489'
 if(info&&info._cache!==cached){
  info._cache=cached
  info.innerHTML=blocks.length?'돌파봉 포함 3봉 체결량 · 점선은 무효화된 구간<br>':'표시 구간에 오더블록 없음'
  for(const z of blocks){
   const total=z.flowBars.reduce((sum,i)=>sum+bars[i].volume,0)
   const flow=z.pct==null?'체결량 없음':flowRows(z).map(r=>'<b style="color:'+r.color+'">'+r.name+' '+r.pct+'%</b>').join(' / ')+' · '+Number(total.toPrecision(4)).toLocaleString('en-US',{maximumFractionDigits:8})+' '+coin
   info.innerHTML+='<span style="color:'+color(z)+'">'+(z.bullish?'▲ OB ':'▼ OB ')+fmt(z.bottom)+' – '+fmt(z.top)+(z.breaker?' (무효)':'')+' · '+flow+(visible.includes(z)?'':' · 차트 범위 밖')+'</span>'
  }
 }
 ctx.save()
 for(const z of visible){
  const left=edge(z),end=Math.min(w,x(z.to-start)+step/2)
  const rect=[left,top(z),end-left,Math.max(1,bottom(z)-top(z))]
  ctx.fillStyle=ctx.strokeStyle=color(z)
  ctx.globalAlpha=z.breaker ? .05 : .17
  ctx.fillRect(...rect)
  ctx.globalAlpha=1
  ctx.setLineDash(z.breaker?[4,4]:[])
  ctx.strokeRect(...rect)
  text(z.bullish?'▲ OB':'▼ OB',left+2,top(z)-3,color(z))
 }
 visible.sort((a,b)=>(b.top+b.bottom)-(a.top+a.bottom))
 let prev=-16
 visible.forEach((z,i)=>{
  const mid=(top(z)+bottom(z))/2
  const cy=Math.min(h-16-31*(visible.length-i-1),Math.max(prev+31,mid))
  prev=cy
  line(gutter-6,cy,gutter,mid,color(z))
  line(gutter,mid,Math.max(gutter,edge(z)),mid,color(z),[2,4])
  ctx.save()
  ctx.globalAlpha=pointer!=null&&pointer<gutter ? .15 : .85
  ctx.fillStyle='#101720'
  ctx.beginPath();ctx.roundRect(0,cy-14,gutter-6,28,4);ctx.fill()
  if(z.pct==null)text('체결량 없음',4,cy+4)
  else flowRows(z).forEach((r,j)=>{
   const t=cy+(j?6:-6),width=gutter-45
   ctx.fillStyle='#293241';ctx.fillRect(3,t-3,width,6)
   ctx.fillStyle=r.color;ctx.fillRect(3,t-3,width*r.pct/100,6)
   ctx.textAlign='right';text(r.pct+'%',gutter-9,t+4,r.color)
  })
  ctx.restore()
 })
 ctx.restore()
}

$('ob').checked=saved.ob===true
$('ob').onchange=()=>{saveSettings();draw()}
function draw(){
 const info=$('obInfo')
 info.hidden=!$('ob').checked
 if(!chartBars()||!data[coin]||chartBars().past){
  info.textContent=''
  info._cache=null
 }

 plot(canvas,false)
 if(panel.hidden)return
 const d=data[coin]
 $('crtTitle').textContent=coin+'/USDT · CRT '+frames[frame]
 $('crtInfo').textContent=d?(d.past?'과거 자료 · ':'')+'직전 기준봉 · '+time(d.bars.at(-2)[0],true)+' KST':busy?'조회 중':'기준봉 연결 실패'
 plot($('crtCanvas'),true)
}
function plot(canvas,reference){
 const ctx=canvas.getContext('2d')
 const period=reference?frame:display
 const W=canvas.clientWidth,H=canvas.clientHeight,r=devicePixelRatio
 canvas.width=W*r;canvas.height=H*r;ctx.scale(r,r)
 const d=reference?data[coin]:chartBars()
 if(!d||!data[coin])return
 const a=data[coin].bars.at(-2)
 const b=d.bars.slice(reference?-24:-Number($('count').value)),n=b.length
 const bottom=H-26,w=W-72,h=bottom-Math.round(H*.22),step=w/(n+2),x=i=>(i+.6)*step
 const baseBars=data[coin].bars
 const boxes=baseBars.slice(0,-1).filter((bar,i)=>baseBars[i+1][0]>b[0][0])
 const scaled=[...b,...boxes,a]
 const high=Math.max(...scaled.map(v=>v[2])),low=Math.min(...scaled.map(v=>v[3]))
 const y=p=>24+(high-p)/(high-low||1)*(h-46)
 const z=b.at(-1)
 function line(l,t,u,v,color,dash=[]){
 ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(l,t);ctx.lineTo(u,v);ctx.stroke()
 }
 function text(s,l,t,color=gray){
 ctx.fillStyle=color;ctx.font='11px system-ui';ctx.fillText(s,l,t)
 }
 for(let i=0;i<=5;i++){
 const p=low+(high-low)*i/5
 line(0,y(p),w,y(p),'#252935')
 text(fmt(p),w+6,y(p)+4)
 }
 for(let i=0;i<n;i+=Math.ceil(n/(W<550?3:6))){
 line(x(i),0,x(i),h,'#1e222b')
 text(time(b[i][0],true).slice(['1d','1w'].includes(period)?0:6,['1d','1w'].includes(period)?5:11),x(i),H-9)
 }
 function level(p,label,color){
 line(0,y(p),w,y(p),color,[5,4])
 text(label,3,y(p)-4,color)
 }
 // Candle timestamps mark the left edge, half a step before the wick.
 const start=a[0],end=data[coin].bars.at(-1)[0]
 const interval=b[1][0]-b[0][0]
 const edge=t=>x((t-b[0][0])/interval-.5)
 const left=Math.max(0,edge(start)),right=Math.min(w,edge(end))
 const visible=right>left
 ctx.save()
 ctx.setLineDash([])
 boxes.forEach((bar,i)=>{
 const active=bar===a
 const from=Math.max(edge(b[0][0]),edge(bar[0]))
 const to=Math.min(w,edge(boxes[i+1]?.[0]??end))
 if(to<=from)return
 const top=y(bar[2]),height=Math.max(1,y(bar[3])-top)
 const open=bar[1],close=bar[4]
 const color=close>open?'#40d889':close<open?'#ff5866':gray
 const bodyTop=y(Math.max(open,close))
 const bodyHeight=Math.max(1,Math.abs(y(open)-y(close)))
 ctx.fillStyle=color+(active?'40':'2e')
 ctx.fillRect(from,bodyTop,to-from,bodyHeight)
 ctx.strokeStyle=color+(active?'ff':'b3')
 ctx.lineWidth=1
 if(!reference)ctx.strokeRect(from,top,to-from,height)
 for(const price of new Set([open,close])){
 if(price!==bar[2]&&price!==bar[3])line(from,y(price),to,y(price),ctx.strokeStyle)
 }
 })
 ctx.restore()
 if(!reference){
 const range=document.createElement('div')
 range.style.color='#c4aaff'
 range.textContent='▥ 기준봉 '+time(start,true)+' – '+time(end,true)+' KST'+
 (visible?(edge(start)<0?' · 일부 표시':''):' · 표시 범위 밖')
 $('legend').replaceChildren(range)
 }


 level(a[2],'H','#b998fa');level(a[3],'L','#70bbff');level((a[2]+a[3])/2,'           EQ','#e3b862')
 b.forEach((v,i)=>{
 const [,o,u,l,c]=v,color=c>=o?green:red
 line(x(i),y(u),x(i),y(l),color)
 ctx.fillStyle=color;ctx.fillRect(x(i)-step*.32,y(Math.max(o,c)),step*.64,Math.max(1,Math.abs(y(o)-y(c))))
 })
 const pointer=reference?crtHover:hover
 if($('ob').checked)drawBlocks({ctx,d,n,w,W,h,x,y,step,high,low,line,text,pointer,info:reference?null:$('obInfo')})
 const color=z[4]>=z[1]?green:red
 line(0,y(z[4]),w,y(z[4]),color,[2,4])
 ctx.fillStyle='#0c0e13';ctx.fillRect(w,y(z[4])-10,72,20)
 text(fmt(z[4]),w+6,y(z[4])+4,color)
 const idx=pointer==null?n-1:Math.min(n-1,Math.max(0,Math.round(pointer/step-.6)))
 line(0,h,w,h,'#343947')
 line(0,bottom,w,bottom,'#252935')
 const volume=b[idx][5]
 if(Number.isFinite(volume)){
 const peak=Math.max(...b.map(v=>v[5]))
 const amount=volume.toLocaleString('en-US',{maximumFractionDigits:8})
 text('거래량  '+amount+' '+coin,3,h+14,b[idx][4]>=b[idx][1]?green:red)
 text(peak.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1}),w+6,h+29)
 text('0',w+6,bottom)
 b.forEach((bar,i)=>{
 if(!bar[5])return
 const size=Math.max(1,(bottom-h-21)*bar[5]/peak)
 ctx.fillStyle=(bar[4]>=bar[1]?green:red)+'b3'
 ctx.fillRect(x(i)-step*.32,bottom-size,step*.64,size)
 })
 }else text('저장된 거래량 없음',3,h+14)
 const [t,o,u,l,c]=b[idx]
 if(pointer!=null){
 line(x(idx),0,x(idx),bottom,gray,[3,3])
 text(time(t,true),Math.max(0,Math.min(w-83,x(idx)-36)),12)
 }
 if(reference)return
 $('ohlc').innerHTML=['종 '+fmt(c),pct((c/o-1)*100),'시 '+fmt(o),'고 '+fmt(u),'저 '+fmt(l)].map(s=>'<span>'+s+'</span>').join('')
}
let crtHover=null
$('crtCanvas').onpointermove=e=>{crtHover=e.offsetX;draw()}
$('crtCanvas').onpointerleave=()=>{crtHover=null;draw()}
canvas.onpointermove=e=>{hover=e.offsetX;draw()}
canvas.onpointerleave=()=>{hover=null;draw()}
$('refresh').onclick=refresh
$('count').onchange=()=>{saveSettings();draw()}
window.onresize=draw
setInterval(clock,1000)
setInterval(()=>{if(!busy&&!document.hidden)refresh()},10000)
document.onvisibilitychange=()=>{if(!document.hidden&&!busy)refresh()}
if(saved.open===true)showCRT(true)
refresh()
