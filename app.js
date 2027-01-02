const desktopTools=matchMedia('(min-width:921px)')
const $=id=>document.getElementById(id)
let cryptoCoins,coins
const fixedStocks={'삼성전자':'005930.KS','LG전자':'066570.KS'}
const slotKey='crt.desktop.watchlist.v1'
const defaults=Object.keys(history15)
const validTicker=c=>typeof c==='string'&&/^[A-Z0-9]{1,20}$/.test(c)
let krx
const stockChoices=Object.keys(stockList).filter(c=>!Object.hasOwn(fixedStocks,c)).sort((a,b)=>a.localeCompare(b,'ko'))
const slots=['','','','','']
const stockSlot=i=>i>=3
try{
 const stored=JSON.parse(localStorage.getItem(slotKey))
 if(Array.isArray(stored))slots.forEach((_,i)=>{
  const c=stored[i]
  if((stockSlot(i)?stockChoices.includes(c):validTicker(c)&&!defaults.includes(c))&&!slots.includes(c))slots[i]=c
 })
}catch{}
const slotDialog=$('slotDialog')
let catalog,editing
function updateSymbols(){
 krx={...fixedStocks}
 for(const name of slots.slice(3))if(name)krx[name]=stockList[name]
 cryptoCoins=[...defaults,...slots.slice(0,3).filter(Boolean)]
 coins=[...cryptoCoins,...Object.keys(krx)]
}
function resetWatchlist(){
 updateSymbols()
 if(!coins.includes(coin)){coin='BTC';[display,frame]=cryptoPrefs;setOptions()}
 boardCache.clear()
 $('ictBoard').querySelector('table').replaceChildren()
 saveSettings()
 refresh(true)
 revealCoin()
}
function saveSlot(value){
 const next=slots.with(editing,value)
 try{localStorage.setItem(slotKey,JSON.stringify(next))}
 catch{$('slotStatus').textContent='브라우저 저장 권한을 확인해 주세요.';return}
 const previous=slots[editing]
 slots[editing]=value
 if(stockSlot(editing))lastStocks=0
 if(previous&&coin===previous)coin=value||(stockSlot(editing)?'삼성전자':'BTC')
 slotDialog.close()
 resetWatchlist()
 if(value&&coin!==value)$('coins').querySelector('[data-symbol="'+value+'"]').click()
}
function showOptions(){
 const query=$('tickerSearch').value.trim().toUpperCase()
 const stock=stockSlot(editing)
 const matches=(stock?stockChoices:catalog).filter(c=>
  (!slots.includes(c)||c===slots[editing])&&(stock?
   c.toUpperCase().includes(query)||stockList[c].startsWith(query):
   c.includes(query)&&!defaults.includes(c)))
 const list=$('tickerOptions')
 list.replaceChildren(...matches.map(c=>new Option(stock?c+' · '+stockList[c].slice(0,6)+' · '+(stockList[c].endsWith('.KS')?'코스피':'코스닥'):c+' / USDT',c)))
 list.value=!query&&matches.includes(slots[editing])?slots[editing]:matches.includes(query)?query:matches[0]||''
 $('slotSave').disabled=!list.value
 $('slotStatus').textContent=matches.length?(stock?'코스피 · 코스닥 · '+matches.length+'개 종목':'Binance 현물 · USDT 기준'):'일치하는 미등록 종목이 없습니다.'
}
async function editSlot(i){
 editing=i
 const stock=stockSlot(i)
 $('tickerSearch').placeholder=stock?'종목명 또는 코드 (예: SK하이닉스, 000660)':'종목 검색 (예: XRP)'
 $('tickerOptions').setAttribute('aria-label',stock?'국내 주식 종목':'바이낸스 현물 종목')
 $('slotTitle').textContent=slots[i]?slots[i]+' 종목 변경':stock?'국내 주식 추가':'암호화폐 추가'
 $('slotDelete').hidden=!slots[i]
 $('slotSave').disabled=true
 $('tickerSearch').value=''
 $('tickerOptions').replaceChildren()
 $('slotStatus').textContent='종목 목록 조회 중…'
 slotDialog.showModal()
 if(!stock&&!catalog){
  try{
   const info=await api('exchangeInfo?permissions=SPOT&showPermissionSets=false')
   const tickers=info.symbols.filter(s=>s.status==='TRADING'&&s.isSpotTradingAllowed&&s.quoteAsset==='USDT'&&validTicker(s.baseAsset)).map(s=>s.baseAsset)
   if(!tickers.length)throw Error()
   catalog=tickers.sort()
  }catch{
   $('slotStatus').textContent='종목 조회 실패 · 창을 닫고 다시 시도해 주세요.'
   return
  }
 }
 if(slotDialog.open&&editing===i){showOptions();$('tickerSearch').focus()}
}
$('tickerSearch').oninput=()=>{if(stockSlot(editing)||catalog)showOptions()}
$('slotCancel').onclick=()=>slotDialog.close()
$('slotDelete').onclick=()=>saveSlot('')
$('slotSave').onclick=()=>{
 const value=$('tickerOptions').value
 if(value&&(stockSlot(editing)?stockChoices:catalog)?.includes(value))saveSlot(value)
}
function renderSlots(){
 const nav=$('coins')
 const stock=nav.children[cryptoCoins.length]
 const buttons=Array.from(nav.children)
 buttons.forEach((btn,i)=>btn.dataset.symbol=coins[i])
 slots.forEach((symbol,i)=>{
  const box=document.createElement('div')
  box.className='watchSlot'
  const edit=document.createElement('button')
  edit.type='button'
  edit.setAttribute('aria-haspopup','dialog')
  edit.title=symbol?symbol+' 변경 또는 삭제':stockSlot(i)?'국내 주식 추가 '+(i-2):'암호화폐 추가 '+(i+1)
  edit.setAttribute('aria-label',edit.title)
  edit.onclick=()=>editSlot(i)
  if(symbol){
   const tile=buttons[coins.indexOf(symbol)]
   tile.title=stockSlot(i)?symbol+' · '+krx[symbol]:symbol+'/USDT'
   if(stockSlot(i)){
    const name=document.createElement('strong')
    name.textContent=symbol
    tile.firstChild.replaceWith(name)
   }
   box.append(tile)
   edit.className='editSlot'
   edit.textContent='✎'
  }else{
   edit.className='addSlot'
   edit.textContent='+'
  }
  box.append(edit)
  nav.insertBefore(box,stockSlot(i)?null:stock)
 })
}
updateSymbols()
const kisMode=location.pathname==='/kis'
const stockSource=kisMode?'한국투자증권':'Yahoo Finance'
const stockData={}
const isStock=()=>Object.hasOwn(krx,coin)
const stockFrames=['1h','4h','1d']
function stockView(c,f){
 const quote=stockData[c]
 if(!quote)return
 const period=stockFrames.includes(f)||f==='1w'?f:'1d'
 const bars=quote.series[period]
 if(!bars||bars.length<3)return
 const end=bars.at(-1)[6]
 return {bars,end,asOf:quote.asOf,closed:end<quote.asOf}
}
async function loadStocks(){
 await Promise.allSettled(Object.entries(krx).map(async ([name,symbol])=>{
  try{
   const r=await fetch((kisMode?'/kis/stocks/':'/api/stocks/')+symbol,{signal:AbortSignal.timeout(24000)})
   if(!r.ok)throw Error()
   stockData[name]=await r.json()
  }catch{if(stockData[name])stockData[name].stale=true}
  data[name]=stockView(name,frame)
  render()
 }))
}
const frames={'1m':'1분','3m':'3분','5m':'5분','15m':'15분','30m':'30분','1h':'1시간','4h':'4시간','1d':'1일','1w':'1주'}
const green='#36d5bb',red='#ff617e',gray='#a6b0c6'
const autoBase={'1m':'15m','3m':'30m','5m':'1h','15m':'4h','30m':'4h','1h':'1d','4h':'1d','1d':'1d'}
const storageKey='crt.dashboard.v1'
function readSettings(){
 try{return JSON.parse(localStorage.getItem(storageKey)) || {}}
 catch{return {}}
}
function saveSettings(){
 try{
 localStorage.setItem(storageKey,JSON.stringify({markets:sessionFlow.visible,silver:$('silver').checked,cryptoPrefs,stockPrefs,coin,display,frame,count:$('count').value,crtSignal:$('crtSignal').checked,liquidity:$('liquidity').checked,ict:$('ict').checked,range:$('range').checked,fvg:$('fvg').checked,ob:$('ob').checked,open:!panel.hidden}))
 }catch{/* Storage may be disabled. Keep the dashboard usable. */}
}
const saved=readSettings()
let display=Object.keys(autoBase).includes(saved.display)?saved.display:'5m'
let coin=coins.includes(saved.coin)?saved.coin:'BTC'
let frame=[...Object.values(autoBase),"1w"].includes(saved.frame)?saved.frame:autoBase[display]
let cryptoPrefs=saved.cryptoPrefs||['5m','1h'],stockPrefs=saved.stockPrefs||['1h','1d']
let request=0,busy=false
if([...$('count').options].some(o=>o.value===saved.count))$('count').value=saved.count
let data={},hover=null
const previousClose={}
const fmt=(n,c=coin)=>n.toLocaleString('en-US',{maximumFractionDigits:{BTC:2,ETH:2,SOL:3,ADA:5,NEAR:4}[c]??(krx[c]?3:8)})
const time=(t,full=false)=>new Date(t+32400000).toISOString().slice(full?5:11,full?16:19).replace('T',' ')
function pct(n){
 const value=Number(n.toFixed(2))
 if(value===0)return '<b>0.00%</b>'
 return '<b class="'+(value>0?'up':'down')+'">'+(value>0?'▲ +':'▼ ')+value.toFixed(2)+'%</b>'
}
async function loadClose(c){
 const day=Math.floor(Date.now()/86400000)*86400000
 if(previousClose[c]?.day===day&&c!==coin)return
 const rows=await api('klines?symbol='+c+'USDT&interval=1d&limit=2')
 const prev=rows[0],close=Number(prev[4])
 if(rows[1]?.[0]===day && prev[6]===day-1 && close>0 && Number.isFinite(close)){
 previousClose[c]={day,close,bar:rows[1].slice(0,5).map(Number)}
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
function selectChartSymbol(c){
 $('coins').querySelector('[data-symbol="'+c+'"]')?.click()
 if(!desktopTools.matches){revealCoin();$('coins').scrollIntoView()}
}
function appendSymbolHeaders(header){
 for(const c of coins){
  const th=document.createElement('th'),button=document.createElement('button')
  th.scope='col'
  button.type='button'
  button.dataset.symbol=c
  button.textContent=c
  button.setAttribute('aria-pressed',coin===c)
  button.onclick=()=>selectChartSymbol(c)
  th.append(button)
  header.append(th)
 }
}

function buildSignalTable(container,field,title){
 const table=document.createElement('table')
 table.setAttribute('aria-label',title)
 const header=table.createTHead().insertRow()
 header.innerHTML='<th scope="col">시간봉</th>'
 appendSymbolHeaders(header)
 const body=table.createTBody()
 for(const period of Object.keys(boardPeriods)){
  const row=body.insertRow()
  row.innerHTML='<th scope="row">'+frames[period]+'</th>'
  for(const c of coins){
   const key=c+period
   if(!boardCache.has(key))boardCache.set(key,{cells:[],c,period})
   const cell=row.insertCell()
   cell.textContent='조회 중'
   boardCache.get(key)[field]=cell
  }
 }
 container.replaceChildren(table)
}
function paintLatestBlock(item){
 const {obCell:cell,state,events,c,period}=item
 if(!cell)return
 const hit=events?.at(-1)
 cell.className=''
 cell.title=''
 cell.textContent=state||'발생 없음'
 if(state||!hit)return
 cell.className=hit.bull?'long-sweep':'short-sweep'
 cell.textContent=(hit.bull?'상승':'하락')+(hit.invalid?' · 무효':'')
 appendSignalAge(cell,hit.at,[c,frames[period],cell.textContent,hit.lo+' ~ '+hit.hi+(krx[c]?'원':' USDT')],'확정')
}
function signalAge(start,now=Date.now()){
 const minutes=Math.floor((now-start)/60000)
 if(minutes<1)return '방금'
 if(minutes<60)return minutes+'분 전'
 const hours=Math.floor(minutes/60)
 if(hours<24)return hours+'시간'+(minutes%60?' '+minutes%60+'분':'')+' 전'
 return Math.floor(hours/24)+'일'+(hours%24?' '+hours%24+'시간':'')+' 전'
}
function paintCRTCell(item){
 const {crtCell:cell,crtBars:bars,state,c,period}=item
 const hit=bars&&scanCRT(bars,crtSettings).signals.findLast(s=>s.name==='M1 BUY'||s.name==='M1 SELL')
 cell.className=''
 cell.title=''
 cell.textContent=state||(hit?hit.name:'신호 없음')
 if(!hit||state)return
 cell.className=hit.above?'short-sweep':'long-sweep'
 appendSignalAge(cell,bars[hit.i][0],[c,frames[period],hit.name])
}
function appendSignalAge(cell,start,description,event='시작'){
 const stamp=document.createElement('small')
 stamp.dataset.start=start
 stamp.textContent=signalAge(start)
 cell.append(stamp)
 cell.title=[...description,time(start,true)+' KST '+event].join(' · ')
}



function renderDailyQuote(){
 const stock=stockData[coin]?.series['1d']
 const ref=previousClose[coin]
 const today=Math.floor(Date.now()/86400000)*86400000
 const bar=isStock()?stock?.at(-1):ref?.day===today?ref.bar:null
 const prev=isStock()?stock?.at(-2)?.[4]:ref?.close
 const current=data[coin]
 const price=isStock()?bar?.[4]:current?.past?null:current?.bars.at(-1)?.[4]??bar?.[4]
 const value=v=>Number.isFinite(v)?fmt(v):'—'
 $('dailyPrice').textContent=value(price)
 $('dailyChange').innerHTML=price&&prev&&bar?pct((price-prev)/prev*100):'—'
 $('dailyOpen').textContent=value(bar?.[1])
 $('dailyHigh').textContent=value(bar&&price?Math.max(bar[2],price):bar?.[2])
 $('dailyLow').textContent=value(bar&&price?Math.min(bar[3],price):bar?.[3])
}
function render(){
 renderDailyQuote()
 const labels=coins.map(c=>{
 if(krx[c]){
  const daily=stockData[c]?.series['1d']
  const price=daily?.at(-1)[4]
  return c+'<span>'+(price?fmt(price,c):'—')+'</span>'+(price?pct((price/daily.at(-2)[4]-1)*100):'—')
 }
 const p=data[c]?.bars.at(-1)[4],ref=previousClose[c]
 const change=p&&!data[c].past&&ref&&Date.now()>=ref.day&&Date.now()<ref.day+86400000
  ?(p-ref.close)/ref.close*100:null
 return c+(data[c]?.past?' 과거':'')+'<span>'+(p?fmt(p,c):'—')+'</span>'+(change==null?'—':pct(change))
 })
 function select(i){
  const switchMarket=isStock()!==!!krx[coins[i]]
  if(isStock())stockPrefs=[display,frame]
  else cryptoPrefs=[display,frame]
  coin=coins[i]
  if(!isStock()&&!switchMarket)loadClose(coin).then(renderDailyQuote).catch(()=>{})
  if(switchMarket){
   ;[display,frame]=isStock()?stockPrefs:cryptoPrefs
   setOptions()
   changeBase(frame)
  }else{saveSettings();hover=null;loadChart()}
  revealCoin()
 }
 const scroll=$('coins').scrollLeft
 buttons('coins',labels,coins.indexOf(coin),select)
 renderSlots()
 for(const button of document.querySelectorAll('#scan thead button, #obMatrix thead button, #ictBoard thead button, :is(#obRows,#swRows) button[data-symbol]')){
  button.setAttribute('aria-pressed',button.dataset.symbol===coin)
 }
 if(scroll)$('coins').scrollLeft=scroll
 const fallback=kisMode&&stockData[coin]?.fallback
 const provider=fallback?'Yahoo Finance':stockSource
 $('source').textContent=isStock()?provider:'Binance · 현물'
 $('status').innerHTML=isStock()?provider+(fallback?' · 한국투자증권 조회 실패':kisMode?(stockData[coin]?.history?' · 이전 시간봉 Yahoo':' · 최근 거래일 시간봉'):'')+' · 전 거래일 대비 · 지연 가능'+(stockData[coin]?.stale?' · 재조회 실패':''):cryptoStatus
 $('pair').textContent=coin+(isStock()?' · 원 · ':'/USDT · ')+frames[display]
 for(const id of ['price','state','legend','ohlc','timer'])$(id).textContent=''
 const d=data[coin]
 if(d){
 const b=d.bars,last=b.at(-1)
 $('price').textContent=fmt(last[4])
 $('state').innerHTML=(frames[frame]+(d.past?' 과거 · ':d.closed?' 마감 · ':' 진행 · '))+signal(b)
 }else $('state').textContent=busy?'조회 중':'시세 연결 실패'
 clock();draw()
 scheduleHistory()
}
let chartData,chartId=0,loading=false
function chartBars(){
 if(isStock())return stockView(coin,display)
 if(frame===display)return data[coin]
 if(data[coin]?.past)return
 return chartData
}
async function candles(c,f){
 const rows=await api('klines?symbol='+c+'USDT&interval='+f+'&limit=310')
 const end=Number(rows.at(-1)[6])
 if(rows.length<25||end<Date.now()||rows.at(-1)[0]>Date.now()+5000)throw Error('stale')
 return {bars:rows.map(r=>[...r.slice(0,7).map(Number),r[9]==null?NaN:+r[9]]),end}
}
async function loadChart(reset=true){
 sessionFlow.update()
 const id=++chartId
 if(reset)chartData=null
 loading=!isStock()&&display!==frame
 if(reset)render()
 if(!loading)return
 const result=await candles(coin,display).catch(()=>null)
 if(id!==chartId)return
 chartData=result
 loading=false
 render()
}
function revealCoin(){
 const nav=$('coins'),btn=nav.querySelector('.active')
 if(!btn)return
 const x=btn.getBoundingClientRect().left-nav.getBoundingClientRect().left
 nav.scrollLeft+=Math.min(0,x)+Math.max(0,x+btn.offsetWidth-nav.clientWidth)
}
function setOptions(){
 const charts=isStock()?stockFrames:Object.keys(autoBase)
 const bases=isStock()?[...stockFrames,'1w']:[...new Set([...Object.values(autoBase),'1w'])]
 if(!charts.includes(display))display=charts[0]
 if(!bases.includes(frame))frame=autoBase[display]
 $('chart').replaceChildren(...charts.map(k=>new Option(frames[k],k)))
 $('base').replaceChildren(...bases.map(k=>new Option(frames[k],k)))
 $('chart').value=display
 $('base').value=frame
}
setOptions()
function changeBase(value){
 frame=value
 saveSettings()
 $('base').value=frame
 data={}
 for(const c of Object.keys(krx))data[c]=stockView(c,frame)
 hover=null
 refresh(true)
}
$('chart').onchange=e=>{
 display=e.target.value
 if(isStock()&&display==='1d')return changeBase('1w')
 changeBase(autoBase[display])
}
$('base').onchange=e=>changeBase(e.target.value)
function updateSweepColors(now=Date.now()){
 for(const button of document.querySelectorAll('#coins button[data-symbol],#ictBoard thead button[data-symbol]')){
  const hit=boardCache.get(button.dataset.symbol+'30m')?.lastSweep
  const recent=!!hit&&now>=hit.at&&now-hit.at<3600000
  button.classList.toggle('long-sweep',recent&&hit.long)
  button.classList.toggle('short-sweep',recent&&!hit.long)
  const title=recent?'ICT 30분 '+(hit.long?'롱':'숏')+' 스윕 · '+time(hit.at,true)+' KST 마감':''
  if(button.title!==title)button.title=title
 }
}
function clock(){
 const now=Date.now()
 updateSweepColors(now)
 for(const stamp of document.querySelectorAll('#scan small[data-start],#obMatrix small[data-start],#ictBoard small[data-start]')){
  const age=signalAge(Number(stamp.dataset.start),now)
  if(stamp.textContent!==age)stamp.textContent=age
 }
 const d=chartBars()
 if(!d){
 $('timer').textContent=isStock()&&!stockData[coin]?stockSource+' 시세 확인 중':loading||busy?'조회 중':data[coin]?.past?'과거 자료는 동일 시간봉만 지원':'차트 연결 실패'
 return
 }
 if(isStock()){
  $('timer').textContent=time(d.asOf,true)+' KST 기준'
  return
 }
 const s=Math.max(0,Math.ceil((d.end+1-Date.now())/1000))
 $('timer').innerHTML=d.past?'과거 자료 · '+time(d.bars.at(-1)[0],true)+' KST':s?'봉 마감까지 <b>'+[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')+'</b>':'새 봉 조회 대기'
}
async function api(path){
 for(const host of ['data-api.binance.vision','api.binance.com']){
 try{
 const r=await fetch('https://'+host+'/api/v3/'+path,{signal:AbortSignal.timeout(path.startsWith('exchangeInfo')?15000:4200),cache:'no-store'})
 if(r.ok)return await r.json()
 }catch{}
 }
 throw Error('market unavailable')
}
let stocksPending=false
let cryptoStatus='바이낸스 조회 중',lastStocks=0
async function refresh(reset=false){
 if(Date.now()-lastStocks>90000||reset?.type==='click'){
  lastStocks=Date.now()
  stocksPending=true
  loadStocks().finally(()=>{stocksPending=false;refreshBoard()})
 }
 refreshBoard()
 loadChart(reset===true)
 const id=++request,f=frame
 busy=true
 $('refresh').disabled=true

 render()
 const next={}
 await Promise.allSettled([
 ...cryptoCoins.map(async c=>{next[c]=await candles(c,f)}),
 ...cryptoCoins.map(loadClose)
 ])
 if(id!==request)return
 const n=Object.keys(next).length
 if(f==='15m'&&display===f)for(const c of defaults)if(!next[c]){
 next[c]={bars:history15[c],past:true}
 }
 for(const c of Object.keys(krx))next[c]=stockView(c,f)
 data=next;busy=false
 $('refresh').disabled=false
 cryptoStatus='<b class="'+(n===cryptoCoins.length?'up':'down')+'">● '+n+'/'+cryptoCoins.length+' 연결</b> · '+time(Date.now())+' KST · 10초 갱신 · 전일 대비(09시 KST)'+(n<cryptoCoins.length?(f==='15m'&&display===f?' · 미연결 종목은 과거 자료':' · 미연결 종목은 재시도 중'):'')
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
 if(e.key==='Escape'&&!slotDialog.open&&!panel.hidden)$('closeCRT').click()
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
  const bars=(d.closed?d.bars:d.bars.slice(0,-1)).map(([openTime,o,h,l,c,volume,end,buy])=>({openTime,o,h,l,c,volume,t:end+1,buy}))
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

// FVG indicator from moneysweeper/turtlesoup 32e5ea3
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
const gapCache=new WeakMap()
function drawGaps({ctx,d,n,w,h,x,y,line,text,pointer}){
 const start=d.bars.length-n
 let cached=gapCache.get(d)
 if(cached?.start!==start){
  const bars=d.bars.slice(0,d.past?undefined:-1).map(r=>({h:r[2],l:r[3]}))
  const gaps=priceGaps(bars).filter(z=>z.i>=start||(!z.fill&&bars.slice(start).some(b=>b.l<=z.hi&&b.h>=z.lo)))
  cached={start,gaps:gaps.reverse()}
  gapCache.set(d,cached)
 }
 const labels=[]
 const hits=[]
 ctx.save()
 for(const z of cached.gaps){
  const a=Math.max(0,x(z.i-2-start)),used=z.fill!=null,end=used?x(z.fill-start):w
  const top=Math.max(6,y(z.hi)),bottom=Math.min(h,y(z.lo))
  if(bottom<top)continue
  const col=z.d>0?'#33cfb2':'#ff657b',mid=(top+bottom)/2
  const rect=[a,top,end-a,Math.max(2,bottom-top)]
  ctx.setLineDash([])
  ctx.fillStyle=ctx.strokeStyle=col
  ctx.globalAlpha=used ? .06 : .16
  ctx.fillRect(...rect)
  ctx.globalAlpha=used ? .23 : .65
  ctx.strokeRect(...rect)
  ctx.globalAlpha=1
  if(!used)line(a,mid,end,mid,col,[3,5])
  if(!used&&end-3>40&&!labels.some(v=>Math.abs(v-mid)<16)){
   ctx.textAlign='right'
   text(z.d>0?'FVG ↑':'FVG ↓',end-3,mid+4,col)
   labels.push(mid)
  }
  if(pointer!=null&&pointer>=a&&pointer<=end&&ctx.canvas.pointerY>=top&&ctx.canvas.pointerY<=top+rect[3]){
   hits.push((z.d>0?'상승':'하락')+' FVG · '+fmt(z.lo)+' – '+fmt(z.hi)+' · '+(used?'완전 충족':z.touch==null?'미접촉':'부분 접촉'))
  }
 }
 ctx.canvas.title=hits.join('\n')
 ctx.restore()
}

const liqForm=$('liqForm'),liqDefaults={...liquidity.defaults,notify:false}
const liqKey='crt.liquidity.v2'
let liqOptions={...liqDefaults},liqCache
try{Object.assign(liqOptions,JSON.parse(localStorage.getItem(liqKey)))}catch{}
function structureChoices(){
 const keys=Object.keys(frames)
 return keys.slice(keys.indexOf(display)+1).filter(f=>!isStock()||stockFrames.includes(f)||f==='1w')
}
function structureFrame(tf){
 const choices=structureChoices()
 return choices.includes(tf)?tf:choices[0]
}
function fillLiquidity(options){
 liqForm.elements.tf.replaceChildren(...structureChoices().map(f=>new Option(frames[f],f)))
 for(const key of Object.keys(liqDefaults)){
  const field=liqForm.elements[key]
  if(field.type==='checkbox')field.checked=options[key]
  else field.value=key==='tf'?structureFrame(options.tf):options[key]
 }
}
$('liqEdit').onclick=()=>{fillLiquidity(liqOptions);$('liqDialog').showModal()}
$('liqReset').onclick=()=>fillLiquidity(liqDefaults)
$('liqCancel').onclick=()=>$('liqDialog').close()
liqForm.onsubmit=e=>{
 e.preventDefault()
 const options={}
 for(const key of Object.keys(liqDefaults)){
  const field=liqForm.elements[key]
  options[key]=field.type==='checkbox'?field.checked:key==='tf'?field.value:field.valueAsNumber
 }
 if(options.notify&&'Notification' in window&&Notification.permission==='default')Notification.requestPermission().then(draw)
 liqOptions=options
 try{localStorage.setItem(liqKey,JSON.stringify(options))}catch{}
 $('liqDialog').close()
 draw()
}
// Fetch only the selected market. Do not reuse an unfinished HTF snapshot after rollover.
const liqSources=new Map()
function liqSource(key,load){
 const item=liqSources.get(key)
 if(item&&(item.pending||item.until>Date.now()))return item
 const entry={pending:true}
 liqSources.set(key,entry)
 load().then(value=>Object.assign(entry,value)).catch(()=>{entry.until=Date.now()+30000})
 .finally(()=>{entry.pending=false;if($('liquidity').checked)draw()})
 return entry
}
// Supplement the short chart window without changing the other indicators.
function liqHistory(symbol,tf,bars,required){
 if(bars.length>=required)return {extra:[]}
 const before=bars[0][0],key='history:'+symbol+':'+tf
 const cached=liqSources.get(key)
 if(cached?.extra&&!cached.pending&&(cached.before!==before||cached.required<required))liqSources.delete(key)
 return liqSource(key,async()=>{
  let extra=[],end=before
  while(extra.length+bars.length<required){
   const count=Math.min(1000,required-bars.length-extra.length)
   const raw=await api('klines?symbol='+symbol+'USDT&interval='+tf+'&limit='+count+'&endTime='+(end-1))
   if(!raw.length)break
   const older=raw.map(r=>r.slice(0,7).map(Number))
   if(older.at(-1)[6]+1!==end||older[0][0]>=end)throw Error('history mismatch')
   extra=older.concat(extra)
   end=older[0][0]
   if(older.length<count)break
  }
  return {extra,before,required,until:Date.now()+3600000}
 })
}
function krTick(price){
 return price<2000?1:price<5000?5:price<20000?10:price<50000?50:price<200000?100:price<500000?500:1000
}
const liqSeen=new Map()
function liquidityView(d,n){
 const tf=structureFrame(liqOptions.tf),symbol=coin,stock=isStock(),note=$('liqInfo')
 const label='상위봉 '+frames[tf]+'  |  차트 '+frames[display]
 if(d.past){note.textContent='Liquidity · 과거 자료는 상위봉 조회 불가';return}
 const upper=stock?stockView(symbol,tf):tf===frame&&data[symbol].end>=Date.now()?data[symbol]:
  liqSource(symbol+':'+tf,async()=>{
   const result=await candles(symbol,tf)
   return {bars:result.bars,until:result.end}
  })
 const meta=stock?{tick:krTick(d.bars.at(-1)[4])}:liqSource(symbol,async()=>{
  const info=await api('exchangeInfo?symbol='+symbol+'USDT')
  const tick=Number(info.symbols[0].filters.find(f=>f.filterType==='PRICE_FILTER').tickSize)
  if(!(tick>0))throw Error('tick')
  return {tick,until:Date.now()+3600000}
 })
 if(!upper?.bars||!meta.tick){
  note.textContent=label+' · '+(upper?.pending||meta.pending?'상위봉 및 호가 단위 조회 중':'상위봉 또는 호가 단위 조회 실패')
  return
 }
 const rows=d.closed?d.bars:d.bars.slice(0,-1)
 const required=liqOptions.expiry+310
 const history=stock?null:liqHistory(symbol,display,d.bars,required)
 const ratio=(d.bars[1][0]-d.bars[0][0])/(upper.bars[1][0]-upper.bars[0][0])
 const higherHistory=stock?null:liqHistory(symbol,tf,upper.bars,Math.ceil(required*ratio)+4*liqOptions.n+5)
 if(history?.pending||higherHistory?.pending){note.textContent=label+' · 과거 봉 조회 중';return}
 const limited=!stock&&(!history.extra||!higherHistory.extra)
 if(!liqCache||liqCache.bars!==d.bars||liqCache.upper!==upper.bars||liqCache.options!==liqOptions||liqCache.tick!==meta.tick||liqCache.size!==rows.length||liqCache.limited!==limited){
  const lower=(history?.extra||[]).concat(rows)
  const higher=(higherHistory?.extra||[]).concat(upper.bars)
  const result=liquidity.analyze(lower,higher,meta.tick,liqOptions).slice(-rows.length)
  liqCache={bars:d.bars,upper:upper.bars,options:liqOptions,tick:meta.tick,size:rows.length,result,limited}
 }
 const result=liqCache.result,last=result.at(-1)
 if(!last)return
 const end=rows.at(-1)[6]+1,key=[symbol,display,tf].join('/')
 const previously=liqSeen.get(key)
 liqSeen.set(key,end)
 const canNotify='Notification' in window&&Notification.permission==='granted'
 if(!limited&&previously&&end>previously&&last.alerts.length&&liqOptions.notify&&canNotify){
  try{new Notification(symbol+' · '+frames[display]+' Liquidity',{body:last.alerts.join(' · ')+' · '+time(end,true)+' KST'})}catch{}
 }
 const info=label+(limited?' · 과거 봉 조회 실패, 기본 구간만 분석':'')+' · '+liquidity.status(last)+(last.alerts.length?' · '+last.alerts.join(' · '):'')+
  (liqOptions.notify&&!canNotify?' · 브라우저 알림 권한 없음':'')
 if(note.textContent!==info)note.textContent=info
 const offset=d.bars.length-n
 const points=d.bars.slice(offset).map((bar,i)=>{
  const p=result[offset+i]
  return p?{...p,bar}:{...last,bar,above:'',below:'',alerts:[]}
 })
 return {header:label,points,format:p=>fmt(Math.round(p/meta.tick)*meta.tick),levels:points.flatMap(p=>p.values.filter(Number.isFinite))}
}
$('liquidity').checked=saved.liquidity===true
$('liquidity').onchange=()=>{saveSettings();draw()}
$('crtSignal').checked=saved.crtSignal===true
$('crtSignal').onchange=()=>{
 crtLast=null
 saveSettings();draw()
}
$('ict').checked=saved.ict===true
$('ict').onchange=()=>{saveSettings();draw()}
$('range').checked=saved.range!==false
$('range').onchange=()=>{saveSettings();draw()}
$('fvg').checked=saved.fvg===true
$('fvg').onchange=()=>{saveSettings();draw()}
$('ob').checked=saved.ob===true
$('ob').onchange=()=>{saveSettings();draw()}
const maPeriods=[10,20,50,200]
const maDashes={solid:[],dashed:[8,5],dotted:[2,4]}
const maKey='crt.desktop.ma.v1'
let maPrefs={}
try{maPrefs=JSON.parse(localStorage.getItem(maKey))||{}}catch{}
$('ma').checked=maPrefs.enabled===true
// Grayscale, then 15 brightness levels across 16 hues including the MA defaults.
const maColors=`ffffff eeeeee dddddd cccccc bbbbbb aaaaaa 999999 888888 777777 666666 555555 444444 333333 222222 111111 000000
ffd6d6 ffe6d6 fff5d6 faffd6 ebffd6 dbffd6 d6ffe0 d6fff0 d6ffff d6f0ff d6e0ff dbd6ff ebd6ff fad6ff ffd6f5 ffd6e6
ffb8b8 ffd2b8 ffedb8 f6ffb8 dbffb8 c1ffb8 b8ffc9 b8ffe4 b8ffff b8e4ff b8c9ff c1b8ff dbb8ff f6b8ff ffb8ed ffb8d2
ff9999 ffbf99 ffcf54 f2ff99 ccff99 a6ff99 99ffb3 99ffd9 99ffff 99d9ff 99b2ff a699ff ac96ff f299ff ff99e5 ff99bf
ff7a7a ffac7a ffde7a eeff7a bdff7a 8bff7a 7aff9c 7affcd 7affff 46ceff 7a9cff 8b7aff bd7aff ee7aff ff7ade ff7aac
ff5c5c ff995c ffd65c ebff5c adff5c 70ff5c 5cff85 5cffc2 5cffff 5cc2ff 5c85ff 705cff ad5cff eb5cff ff5cd6 f283bc
ff3d3d ff863d ffcf3d e7ff3d 9eff3d 55ff3d 3dff6e 3dffb6 3dffff 3db6ff 3d6eff 553dff 9e3dff e73dff ff3dcf ff3d86
ff1f1f ff731f ffc71f e3ff1f 8fff1f 3bff1f 1fff57 1fffab 1fffff 1fabff 1f57ff 3b1fff 8f1fff e31fff ff1fc7 ff1f73
ff0000 ff6000 ffbf00 dfff00 80ff00 20ff00 00ff40 00ff9f 00ffff 009fff 0040ff 2000ff 7f00ff df00ff ff00bf ff0060
e00000 e05400 e0a800 c4e000 70e000 1ce000 00e038 00e08c 00e0e0 008ce0 0038e0 1c00e0 7000e0 c400e0 e000a8 e00054
c20000 c24900 c29100 aac200 61c200 18c200 00c230 00c279 00c2c2 0079c2 0030c2 1800c2 6100c2 aa00c2 c20091 c20049
a30000 a33d00 a37a00 8fa300 52a300 14a300 00a329 00a366 00a3a3 0066a3 0029a3 1400a3 5200a3 8f00a3 a3007a a3003d
850000 853200 856300 748500 428500 118500 008521 008553 008585 005385 002185 110085 420085 740085 850063 850032
660000 662600 664d00 596600 336600 0d6600 00661a 006640 006666 004066 001966 0d0066 330066 590066 66004c 660026
470000 471b00 473600 3e4700 244700 094700 004712 00472d 004747 002d47 001247 090047 240047 3e0047 470036 47001b
290000 290f00 291f00 242900 142900 052900 00290a 00291a 002929 001a29 000a29 050029 140029 240029 29001f 29000f`.split(/\s+/)
function previewMAColor(color){
 $('maColor').value=color
 $('maColor').style.setProperty('--preview',color)
}
function openMAPalette(color){
 openLinePalette($('maPalette'),color,previewMAColor)
}
function openLinePalette(palette,color,preview){
 if(!palette.childElementCount){
  for(const hex of maColors){
   const swatch=document.createElement('input')
   swatch.type='radio'
   swatch.name=palette.id+'Swatch'
   swatch.value=swatch.title='#'+hex
   swatch.setAttribute('aria-label',swatch.value)
   swatch.style.backgroundColor=swatch.value
   swatch.onchange=()=>preview(swatch.value)
   palette.append(swatch)
  }
  palette.onkeydown=e=>{
   const offset={ArrowUp:-16,ArrowDown:16,ArrowLeft:-1,ArrowRight:1}[e.key]
   if(!offset)return
   e.preventDefault()
   const index=maColors.indexOf(e.target.value.slice(1))
   const next=palette.children[(index+offset+256)%256]
   next.focus()
   next.click()
  }
 }
 // Preserve previously saved custom colors until a new swatch is chosen.
 for(const swatch of palette.children)swatch.checked=swatch.value===color.toLowerCase()
 preview(color)
}
const colorThresholds={cci:0,rsi:50,macd:'신호선'}
const maChoices=[5,7,9,10,12,14,20,21,25,30,50,60,75,90,100,120,150,180,200,240,250,300]
$('maPeriod').onchange=()=>{
 const custom=$('maPeriod').value==='custom'
 $('maCustomRow').hidden=!custom
 $('maCustom').disabled=!custom
}
function lineControl(period,label,defaultColor,legend){
 const isMA=legend===$('maLegend')
 const saved=maPrefs[period]||{}
 const button=document.createElement('button')
 button.type='button'
 button.setAttribute('aria-haspopup','dialog')
 button.innerHTML='<i></i>'+label
 legend.append(button)
 const style={
  color:/^#[a-f0-9]{6}$/i.test(saved.color)?saved.color:defaultColor,
  width:[1,1.5,2,3,4,5].includes(saved.width)?saved.width:1.5,
  type:Object.hasOwn(maDashes,saved.type)?saved.type:'solid'
 }
 // Keep storage keys stable even when two lines use the same period.
 if(isMA)style.visible=saved.visible!==false
 if(isMA)style.period=Number.isInteger(saved.period)&&saved.period>=1&&saved.period<=310?saved.period:period
 maPrefs[period]=style
 function swatch(){
  if(isMA){
   label='MA '+style.period
   button.lastChild.textContent=label
  }
  button.style.color=style.color
  button.firstChild.style.borderTop=style.width+'px '+style.type+' currentColor'
 }
 swatch()
 button.onclick=()=>{
  $('maTitle').textContent=label+' · 선 설정'
  $('maPeriodGroup').hidden=!isMA
  $('maPeriodGroup').disabled=!isMA
  if(isMA){
   averages.forEach(({style},i)=>{
    maChecks[i].checked=style.visible
    maChecks[i].nextSibling.textContent='MA '+style.period
   })
   const unit=display==='1d'?'일':'봉'
   $('maPeriodLabel').textContent='기간 ('+frames[display]+' 차트)'
   $('maPeriod').replaceChildren(...maChoices.map(v=>new Option(v+unit,v)),new Option('직접 입력','custom'))
   $('maPeriod').value=maChoices.includes(style.period)?style.period:'custom'
   $('maCustom').value=style.period
   $('maPeriod').onchange()
  }
  const automatic=Object.hasOwn(colorThresholds,period)
  if(automatic){
   const level=colorThresholds[period]
   $('thresholdColors').firstElementChild.textContent=level+' 이상 · 녹색'
   $('thresholdColors').lastElementChild.textContent=level+' 미만 · 빨간색'
  }
  $('maForm').classList.toggle('thresholdColors',automatic)
  if(!automatic)openMAPalette(style.color)
  $('maWidth').value=style.width
  $('maType').value=style.type
  $('maForm').onsubmit=e=>{
   e.preventDefault()
   if(isMA)averages.forEach(({style,button},i)=>{
    style.visible=maChecks[i].checked
    button.classList.toggle('maOff',!style.visible)
   })
   if(isMA)style.period=$('maPeriod').value==='custom'?$('maCustom').valueAsNumber:Number($('maPeriod').value)
   Object.assign(style,{color:automatic?style.color:$('maColor').value,width:Number($('maWidth').value),type:$('maType').value})
   swatch()
   $('maDialog').close()
   saveMA()
  }
  $('maDialog').showModal()
 }
 return {period,button,style,swatch}
}
const averages=maPeriods.map((period,i)=>lineControl(period,'MA '+period,
 ['#ffcf54','#46ceff','#f283bc','#ac96ff'][i],$('maLegend')))
const maChecks=averages.map(({button,style},i)=>{
 const label=document.createElement('label'),check=document.createElement('input')
 check.type='checkbox'
 check.setAttribute('aria-label',(i+1)+'번째 이동평균선 표시')
 label.append(check,document.createElement('span'))
 $('maVisibility').append(label)
 button.classList.toggle('maOff',!style.visible)
 return check
})
function saveMA(){
 maPrefs.enabled=$('ma').checked
 try{localStorage.setItem(maKey,JSON.stringify(maPrefs))}catch{}
 draw()
}
$('ma').onchange=saveMA
$('maCancel').onclick=()=>$('maDialog').close()
function movingAverages(bars,n,scaled){
 return averages.filter(({button,style})=>{
  if(!style.visible){
   button.classList.remove('shortHistory')
   button.title='숨김 · 클릭하여 표시 설정'
  }
  return style.visible
 }).map(({button,style})=>{
  const {period}=style
  const points=[]
  const first=bars.length-n
  let sum=0
  for(let i=0;i<bars.length;i++){
   sum+=bars[i][4]
   if(i>=period)sum-=bars[i-period][4]
   if(i<first||i<period-1)continue
   const price=sum/period
   points.push([i-first,price])
   scaled.push([0,0,price,price])
  }
  const note=points.length?'종가 단순이동평균':'데이터 부족 · '+period+'봉 필요'
  if(button.title!==note)button.title=note
  button.classList.toggle('shortHistory',!points.length)
  return {points,style}
 })
}
const thresholdColor=v=>v>=0?'#35d97d':'#ff5266'
function paintThreshold(ctx,{style,points},x,y,difference){
 ctx.save()
 ctx.lineWidth=style.width
 ctx.lineJoin='round'
 ctx.setLineDash(maDashes[style.type])
 let color,distance=0
 function segment(a,b,tone){
  if(color!==tone){
   if(color)ctx.stroke()
   color=tone
   ctx.strokeStyle=color
   ctx.lineDashOffset=distance
   ctx.beginPath()
   ctx.moveTo(x(a[0]),y(a[1]))
  }
  ctx.lineTo(x(b[0]),y(b[1]))
  distance+=Math.hypot(x(b[0])-x(a[0]),y(b[1])-y(a[1]))
 }
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i]
  const from=difference[a[0]],to=difference[b[0]]
  if(from==null||to==null){
   segment(a,b,gray)
   continue
  }
  if(from*to<0){
   const ratio=from/(from-to)
   const crossing=[a[0]+(b[0]-a[0])*ratio,a[1]+(b[1]-a[1])*ratio]
   segment(a,crossing,thresholdColor(from))
   segment(crossing,b,thresholdColor(to))
  }else segment(a,b,thresholdColor(from+to))
 }
 if(color)ctx.stroke()
 ctx.restore()
}
function paintMA(ctx,series,x,y){
 ctx.save()
 for(const {points,style} of series){
  ctx.strokeStyle=style.color
  ctx.lineWidth=style.width
  ctx.lineJoin='round'
  ctx.setLineDash(maDashes[style.type])
  ctx.beginPath()
  for(const [index,price] of points)ctx.lineTo(x(index),y(price))
  ctx.stroke()
 }
 ctx.restore()
}
const stcSettings=indicatorSettings('stc','crt.stc.v1',{
 fast:23,slow:50,cycle:10,factor:.5,upper:75,lower:25,
 up:'#3dffb6',down:'#ff5c5c',width:2,type:'solid'
})
const stcFields=$('stcForm').elements
function validateSTC(){
 const invalid=stcFields.fast.valueAsNumber>=stcFields.slow.valueAsNumber
 stcFields.slow.setCustomValidity(invalid?'장기 EMA를 단기 EMA보다 크게 입력하세요.':'')
}
$('stcForm').oninput=validateSTC
$('stcForm').onreset=()=>stcFields.slow.setCustomValidity('')
$('stcReset').addEventListener('click',validateSTC)
$('stcDialog').onclose=()=>stcFields.slow.setCustomValidity('')
let stcCache
function stcPaths(bars,n,index,head,format){
 const p=stcSettings.prefs
 const params=[p.fast,p.slow,p.cycle,p.factor].join(' · ')
 if(stcCache?.bars!==bars||stcCache.params!==params){
  stcCache={bars,params,values:schaffCycle(bars,p)}
 }
 const values=stcCache.values,first=bars.length-n
 head.firstChild.textContent='STC '+params
 const button=head.lastChild
 button.textContent='STC '+format(values[first+index])
 const paths=[]
 let color=p.up
 for(let i=1;i<values.length;i++){
  const v=values[i],prev=values[i-1]
  if(prev===null)continue
  if(v!==prev)color=v>prev?p.up:p.down
  if(i===first+index)button.style.color=color
  if(i<=first)continue
  if(paths.at(-1)?.style.color!==color){
   paths.push({style:{color,width:p.width,type:p.type},points:[[i-first-1,prev]]})
  }
  paths.at(-1).points.push([i-first,v])
 }
 return paths
}
const revForm=$('revForm')
let revPrefs={...reversalDefaults,...maPrefs.reversal},revDraft
const revSeen=new Map()
function showRevMode(){
 const bb=revForm.elements.strategyMode.value==='bb'
 $('revDiv').hidden=$('revDiv').disabled=bb
 $('revExtreme').hidden=$('revExtreme').disabled=!bb
}
$('rsiEdit').onclick=()=>{
 fillReversal(revPrefs)
 $('revDialog').showModal()
 $('revDialog').scrollTop=0
}
function fillReversal(p,line=maPrefs.rsi){
 revForm.elements.rsiWidth.value=line.width
 revForm.elements.rsiType.value=line.type
 revDraft=p
 for(const name of Object.keys(reversalDefaults)){
  const field=revForm.elements[name]
  field[field.type==='checkbox'?'checked':'value']=p[name]
 }
 showRevMode()
 $('revPermission').hidden=!p.notify||('Notification' in window&&Notification.permission==='granted')
}
revForm.elements.strategyMode.onchange=showRevMode
$('revReset').onclick=()=>fillReversal(reversalDefaults,{width:1.5,type:'solid'})
$('revCancel').onclick=()=>$('revDialog').close()
revForm.onsubmit=async e=>{
 e.preventDefault()
 const options={...revDraft}
 for(const name of Object.keys(reversalDefaults)){
  const field=revForm.elements[name]
  if(field.matches(':disabled'))continue
  options[name]=field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value
 }
 if(options.notify){
  if('Notification' in window&&Notification.permission==='default')await Notification.requestPermission().catch(()=>{})
  if(!('Notification' in window)||Notification.permission!=='granted'){
   $('revPermission').hidden=false
   revForm.elements.notify.checked=false
   return
  }
 }
 Object.assign(maPrefs.rsi,{width:Number(revForm.elements.rsiWidth.value),type:revForm.elements.rsiType.value})
 const rsiLine=oscillatorPanels.find(panel=>panel.key==='rsi').series[0]
 rsiLine.swatch()
 revPrefs=maPrefs.reversal=options
 oscCache=new WeakMap()
 $('revDialog').close()
 saveMA()
}
function notifyRSI(d){
 if(d.past||!revPrefs.notify||!('Notification' in window)||Notification.permission!=='granted')return
 const count=closedICTBars(d.closed?d.bars:d.bars.slice(0,-1),d.asOf).length
 const end=d.bars[count-1]?.[6]+1
 if(!Number.isFinite(end))return
 const key=[coin,display,revPrefs.strategyMode].join('/')
 const prior=revSeen.get(key)
 revSeen.set(key,end)
 if(!prior||end<=prior)return
 const last=rsiReversals(d.bars,revPrefs,count).signals.at(-1)
 if(last?.i===count-1){
  try{new Notification(last.long?'RSI LONG':'RSI SHORT',{body:coin+' · '+frames[display]+' · '+time(end,true)+' KST 마감 · 차트와 위험을 확인하세요.'})}catch{}
 }
}
const oscillatorPanels=[
 ['cci','CCI 20',[['cci','CCI','#46dfc0']],[-100,0,100]],
 ['macd','MACD 12 · 26 · 9',[['macd','MACD','#64bcff'],['signal','Signal','#ffc15c']],[0]],
 ['rsi','RSI 14',[['rsi','RSI','#ba94ff']],[30,50,70]],
 ['stc','STC',[],[]]
].map(([key,title,lines,levels])=>{
 const box=document.createElement('div')
 box.className='oscPanel'
 box.innerHTML='<div class="oscHead"><b>'+title+'</b></div><canvas aria-label="'+title+' 차트"></canvas>'
 $('oscillators').append(box)
 const plot=box.lastChild,head=box.firstChild
 const series=lines.map(([id,name,color])=>{
  const line=lineControl(id,name,color,head)
  const value=document.createElement('span')
  line.button.append(value)
  return {...line,id,value}
 })
 if(key==='stc'){
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-haspopup','dialog')
  button.textContent='STC'
  button.onclick=stcSettings.edit
  head.append(button)
 }
 const input=key==='stc'?stcSettings.box:$(key)
 if(key!=='stc')input.checked=maPrefs[key+'Enabled']===true
 if(key!=='stc')input.onchange=()=>{maPrefs[key+'Enabled']=input.checked;saveMA()}
 plot.onpointermove=e=>{hover=e.offsetX;draw()}
 plot.onpointerleave=()=>{hover=null;draw()}
 return {key,box,plot,series,levels,input}
})
let oscCache=new WeakMap()
function drawOscillators(){
 const d=chartBars()
 for(const {key,box,plot,series,levels:baseLevels,input} of oscillatorPanels){
  if(key==='rsi')box.firstChild.firstChild.textContent='RSI '+revPrefs.rsiLength
  const stc=key==='stc'
  const levels=stc?[stcSettings.prefs.lower,50,stcSettings.prefs.upper]:key==='rsi'?[revPrefs.oversold,50,revPrefs.overbought]:baseLevels
  box.hidden=!input.checked
  if(box.hidden)continue
  box.style.marginLeft=canvas.offsetLeft+'px'
  const W=canvas.clientWidth,H=plot.clientHeight,r=devicePixelRatio
  plot.width=W*r;plot.height=H*r
  const ctx=plot.getContext('2d')
  ctx.scale(r,r)
  if(!d||!data[coin]){
   if(stc)box.firstChild.lastChild.textContent='STC —'
   for(const line of series)line.value.textContent='—'
   continue
  }
  if(!oscCache.has(d.bars))oscCache.set(d.bars,oscillatorValues(d.bars,revPrefs.rsiLength))
  const values=oscCache.get(d.bars)
  const n=Math.min(d.bars.length,Number($('count').value))
  const w=W-72,step=w/(n+($('crtSignal').checked?6:2)),x=i=>(i+.6)*step
  const index=canvas.guideIndex??(hover==null?n-1:Math.min(n-1,Math.max(0,Math.round(hover/step-.6))))
  const format=v=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:key==='macd'?6:2})
  const hist=key==='macd'?values.histogram.slice(-n):[]
  const difference=stc?null:key==='macd'?hist:values[key].slice(-n).map(v=>v==null?null:v-colorThresholds[key])
  const paths=stc?stcPaths(d.bars,n,index,box.firstChild,format):series.map(({id,style,value})=>{
   const visible=values[id].slice(-n)
   value.textContent=format(visible[index])
   if(id===key)value.parentElement.style.color=difference[index]==null?gray:thresholdColor(difference[index])
   const points=[]
   visible.forEach((v,i)=>{if(Number.isFinite(v))points.push([i,v])})
   return {style,points}
  })
  const range=[...levels,...hist.filter(Number.isFinite),...paths.flatMap(l=>l.points.map(p=>p[1]))]
  const hi=stc||key==='rsi'?100:Math.max(...range)
  const lo=stc||key==='rsi'?0:Math.min(...range)
  const y=v=>hi===lo?H/2:10+(hi-v)/(hi-lo)*(H-20)
  ctx.font='11px Pretendard, sans-serif'
  if(key!=='macd'){
   ctx.fillStyle='#779bff0c'
   ctx.fillRect(0,y(levels[2]),w,y(levels[0])-y(levels[2]))
  }
  for(const level of levels){
   ctx.fillStyle='#9eafc9';ctx.fillText(format(level),w+6,y(level)+4)
   ctx.strokeStyle='#38455a';ctx.setLineDash([4,4])
   ctx.beginPath();ctx.moveTo(0,y(level));ctx.lineTo(w,y(level));ctx.stroke()
  }
  hist.forEach((v,i)=>{
   if(v==null)return
   ctx.fillStyle=v>=0?'#38d5b88c':'#ff617e8c'
   ctx.fillRect(x(i)-step*.34,y(0),step*.68,y(v)-y(0))
  })
  if(stc)paintMA(ctx,paths,x,y)
  else{
   paintMA(ctx,paths.slice(1),x,y)
   paintThreshold(ctx,paths[0],x,y,difference)
  }
  if(!paths[0]?.points.length)ctx.fillText('계산할 봉이 부족합니다',10,H/2-7)
  if(canvas.guideIndex!=null||hover!=null){
   ctx.strokeStyle=gray;ctx.setLineDash([3,3]);ctx.beginPath()
   ctx.moveTo(x(index),0);ctx.lineTo(x(index),H);ctx.stroke()
  }
 }
}

function draw(){
 const silverInfo=$('silverInfo')
 silverInfo.hidden=!$('silver').checked||isStock()||display==='1d'
 if(!silverInfo.hidden){
  const summary='SB 실버불릿 · KST   '+sessionFlow.silverTimes(chartBars()?.bars.at(-1)[0]??Date.now())
  if(silverInfo.textContent!==summary)silverInfo.textContent=summary
 }
 $('bbNote').hidden=true
 $('maLegend').hidden=!$('ma').checked
 const info=$('obInfo')
 $('crtSignalInfo').hidden=!$('crtSignal').checked||!chartBars()||!data[coin]
 $('ictInfo').hidden=!$('ict').checked||!chartBars()||!data[coin]
 $('liqInfo').hidden=!$('liquidity').checked||!chartBars()||!data[coin]
 info.hidden=!$('ob').checked
 if(!chartBars()||!data[coin]||chartBars().past){
  info.textContent=''
  info._cache=null
 }

 plot(canvas,false)
 drawOscillators()
 if(panel.hidden)return
 const d=data[coin]
 $('crtTitle').textContent=coin+(isStock()?' · 원 · CRT ':'/USDT · CRT ')+frames[frame]
 $('crtInfo').textContent=d?(d.past?'과거 자료 · ':'')+'직전 기준봉 · '+time(d.bars.at(-2)[0],true)+' KST':busy?'조회 중':'기준봉 연결 실패'
 plot($('crtCanvas'),true)
}
function plot(canvas,reference){
 const ctx=canvas.getContext('2d')
 canvas.title=""
 canvas.guideIndex=null
 canvas.pickGuide=null
 const period=reference?frame:display
 const W=canvas.clientWidth,H=canvas.clientHeight,r=devicePixelRatio
 canvas.width=W*r;canvas.height=H*r;ctx.scale(r,r)
 const d=reference?data[coin]:chartBars()
 if(!d||!data[coin])return
 const a=data[coin].bars.at(-2)
 const b=d.bars.slice(reference?-24:-Number($('count').value)),n=b.length
 const bottom=H-26,w=W-72,h=bottom-Math.round(H*.22),step=w/(n+(!reference&&$('crtSignal').checked?6:2)),x=i=>(i+.6)*step
 const baseBars=data[coin].bars
 const boxes=baseBars.slice(0,-1).filter((bar,i)=>baseBars[i+1][0]>b[0][0])
 const scaled=[...b,...boxes,a]
 const series=!reference&&!$('maLegend').hidden?movingAverages(d.bars,n,scaled):null
 if(!reference&&$('rsi').checked)notifyRSI(d)
 const bands=!reference&&bollinger.box.checked&&bollinger.prepare(d.bars,n,scaled)
 const st=!reference&&$('stToggle').checked&&superTrend.prepare(d,n,scaled,coin,display)
 const liq=!reference&&$('liquidity').checked?liquidityView(d,n):null
 if(liq)for(const v of liq.levels)scaled.push([0,0,v,v])
 const high=Math.max(...scaled.map(v=>v[2])),low=Math.min(...scaled.map(v=>v[3]))
 const y=p=>24+(high-p)/(high-low||1)*(h-46)
 const z=b.at(-1)
 function line(l,t,u,v,color,dash=[]){
 ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(l,t);ctx.lineTo(u,v);ctx.stroke()
 }
 function text(s,l,t,color=gray){
 ctx.fillStyle=color;ctx.font=desktopTools.matches?'500 11px Pretendard, sans-serif':'11px system-ui';ctx.fillText(s,l,t)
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
 const start=a[0],end=isStock()?a[6]+1:data[coin].bars.at(-1)[0]
 const interval=b[1][0]-b[0][0]
 const edge=t=>{
  if(!isStock())return x((t-b[0][0])/interval-.5)
  if(t<b[0][0])return -step
  const i=b.findIndex(v=>v[6]>=t)
  return x((i<0?n:i+Math.max(0,t-b[i][0])/(b[i][6]+1-b[i][0]))-.5)
 }
 const market=isStock()||['1d','1w'].includes(period)?null:{ctx,edge,first:b[0][0],last:z[0],h,w,y,line,past:d.past}
 if(market)sessionFlow.paint(market)
 if(market&&$('silver').checked)sessionFlow.paintSilver(market)
 const ictOverlay=!reference&&$('ict').checked&&prepareICT(d,n)
 if(ictOverlay)shadeICTSweeps(ictOverlay,ctx,x,step,bottom)
 const left=Math.max(0,edge(start)),right=Math.min(w,edge(end))
 const visible=right>left
 ctx.save()
 ctx.setLineDash([])
 if($('range').checked)boxes.forEach((bar,i)=>{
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
 const note=visible?(edge(start)<0?' · 일부 표시':''):' · 표시 범위 밖'
 const summary='▥ 기준봉 '+time(start,true)+' – '+time(end,true)+' KST'+note
 range.title=summary
 if(desktopTools.matches){
  range.className='referenceTimes'
  range.setAttribute('aria-label',summary)
  for(const value of ['기준봉','시작',time(start,true),'(KST)','종료',time(end,true)]){
   const cell=document.createElement('span')
   cell.textContent=value
   range.append(cell)
  }
 }else range.textContent=summary
 $('legend').replaceChildren(range)
 }


 if($('range').checked){
  level(a[2],'H','#b998fa')
  level(a[3],'L','#70bbff')
  level((a[2]+a[3])/2,'           EQ','#e3b862')
 }
 if(bands)for(const band of bands)bollinger.shade(ctx,band,x,y)
 if(st)superTrend.paint(st,ctx,x,y,w,h,true)
 b.forEach((v,i)=>{
 const [,o,u,l,c]=v,color=c>=o?green:red
 line(x(i),y(u),x(i),y(l),color)
 ctx.fillStyle=color;ctx.fillRect(x(i)-step*.32,y(Math.max(o,c)),step*.64,Math.max(1,Math.abs(y(o)-y(c))))
 })
 if(st)superTrend.paint(st,ctx,x,y,w,h,false)
 if(bands)for(const band of bands)paintMA(ctx,band.lines,x,y)
 if(series)paintMA(ctx,series,x,y)
 if(market)sessionFlow.paint({...market,front:true})
 // Keep the selection attached to the candle and price across refreshes.
 const mouse=canvas.mousePoint
 const selected=mouse&&mouse.x<=w&&mouse.y<=h&&h>46
  ?{coin,period,time:b[Math.min(n-1,Math.max(0,Math.round(mouse.x/step-.6)))][0],price:high-(mouse.y-24)*(high-low||1)/(h-46)}
  :canvas.guide
 if(selected){
  const i=b.findIndex(bar=>bar[0]===selected.time)
  if(selected.coin===coin&&selected.period===period&&i>=0)canvas.guideIndex=i
  else canvas.guide=null
 }
 canvas.pickGuide=(px,py)=>{
  if(px<0||px>w||py<0||py>h||h<=46)return
  const i=Math.max(0,Math.min(n-1,Math.round(px/step-.6)))
  const price=high-(py-24)*(high-low||1)/(h-46)
  canvas.guide=canvas.guideIndex===i&&Math.abs(y(selected.price)-py)<8
   ?null:{coin,period,time:b[i][0],price}
  draw()
 }
 const pointer=canvas.guideIndex!=null?x(canvas.guideIndex):reference?crtHover:hover
 if($('ob').checked)drawBlocks({ctx,d,n,w,W,h,x,y,step,high,low,line,text,pointer,info:reference?null:$('obInfo')})
 if($('fvg').checked)drawGaps({ctx,d,n,w,h,x,y,line,text,pointer})
 if(liq)liquidity.paint(liq,{ctx,w,h,x,y,line,text})
 if(ictOverlay)paintICT(ictOverlay,{ctx,d,w,h,x,y,line,text})
 if(!reference&&$('crtSignal').checked)paintCRT({ctx,d,n,w,h,x,y,line,text})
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
 text('거래량  '+amount+' '+(isStock()?'주':coin),3,h+14,b[idx][4]>=b[idx][1]?green:red)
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
 if(canvas.guideIndex!=null){
  const px=x(idx),py=Math.max(0,Math.min(h,y(selected.price)))
  ctx.save()
  ctx.lineWidth=1
  line(px,0,px,bottom,'#d7e4f5',[4,3])
  line(0,py,w,py,'#d7e4f5',[4,3])
  ctx.fillStyle='#ffcd45'
  ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fill()
  if(mouse){
   const previousClose=d.bars[d.bars.length-n+idx-1]?.[4]
   drawPriceTooltip(ctx,mouse,W,H,selected.price,b[idx],previousClose)
  }else{
  const left=Math.max(0,Math.min(w-104,px-52)),top=Math.max(0,py-10)
  ctx.fillRect(left,bottom+2,104,22)
  ctx.fillRect(w,top,72,20)
  ctx.font='bold 11px system-ui'
  ctx.textAlign='center';ctx.fillStyle='#101724'
  ctx.fillText(time(t,true)+' KST',left+52,bottom+17,98)
  ctx.fillText(fmt(selected.price),w+36,top+14,68)
  }
  ctx.restore()
 }else if(pointer!=null){
 line(x(idx),0,x(idx),bottom,gray,[3,3])
 text(time(t,true),Math.max(0,Math.min(w-83,x(idx)-36)),12)
 }
 if(reference)return
 $('ohlc').innerHTML=['종 '+fmt(c),pct((c/o-1)*100),'시 '+fmt(o),'고 '+fmt(u),'저 '+fmt(l)].map(s=>'<span>'+s+'</span>').join('')
}
function drawPriceTooltip(ctx,point,W,H,price,[t,o,u,l,c],previousClose){
 const change=previousClose>0?Number(((c/previousClose-1)*100).toFixed(2)):null
 const rate=change===null?'—':(change>0?'+':'')+change.toFixed(2)+'%'
 const rows=[['포인터 가격',fmt(price)],['시가',fmt(o)],['고가',fmt(u)],['저가',fmt(l)],['종가',fmt(c)]]
 rows.push(['이전 봉 대비',rate])
 const stamp=time(t,true)+' KST'
 ctx.font='600 12px Pretendard, sans-serif'
 const width=Math.min(W-8,Math.ceil(Math.max(158,ctx.measureText(stamp).width+24,
  ...rows.map(([key,value])=>ctx.measureText(key+value).width+42))))
 const height=33+rows.length*21
 const right=point.x+width+18<=W
 const left=Math.max(4,right?point.x+14:point.x-width-14)
 const top=Math.max(4,Math.min(point.y-height/2,H-height-4))
 const edge=right?left:left+width
 const tip=Math.max(top+14,Math.min(top+height-14,point.y))
 ctx.setLineDash([])
 ctx.fillStyle='#151e2d'
 ctx.strokeStyle='#53647b'
 ctx.beginPath()
 ctx.roundRect(left,top,width,height,8)
 ctx.fill();ctx.stroke()
 ctx.beginPath()
 ctx.moveTo(edge,tip-6);ctx.lineTo(edge+(right?-7:7),tip);ctx.lineTo(edge,tip+6)
 ctx.stroke();ctx.fill()
 ctx.textAlign='left'
 ctx.fillStyle='#c3cede'
 ctx.fillText(stamp,left+12,top+20,width-24)
 rows.forEach(([key,value],i)=>{
  const y=top+43+i*21
  ctx.textAlign='left'
  ctx.fillStyle=i?'#aebdd1':'#ffcd45'
  ctx.fillText(key,left+12,y)
  ctx.textAlign='right'
  ctx.fillStyle=i===0?'#ffcd45':i===4?(c>=o?green:red):'#f1f5fc'
  if(i===5&&change)ctx.fillStyle=change>0?green:red
  ctx.fillText(value,left+width-12,y,width-32-ctx.measureText(key).width)
 })
}
let crtHover=null
for(const chart of [canvas,$('crtCanvas')]){
 const followMouse=e=>desktopTools.matches&&e.pointerType==='mouse'
 chart.onpointermove=e=>{
  if(!followMouse(e))return
  chart.guide=null
  chart.pointerY=e.offsetY
  chart.mousePoint={x:e.offsetX,y:e.offsetY}
  if(chart===canvas)hover=e.offsetX
  else crtHover=e.offsetX
  draw()
 }
 chart.onpointerleave=()=>{
  chart.mousePoint=null
  if(chart===canvas)hover=null
  else crtHover=null
  draw()
 }
 chart.addEventListener('click',e=>{
  if(followMouse(e))return
  chart.mousePoint=null
  chart.pointerY=e.offsetY
  chart.pickGuide?.(e.offsetX,e.offsetY)
 })
}
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||document.querySelector('dialog[open]')||(!canvas.guide&&!$('crtCanvas').guide))return
 e.stopImmediatePropagation()
 canvas.guide=$('crtCanvas').guide=null
 draw()
},true)
$('refresh').onclick=refresh
$('count').onchange=()=>{saveSettings();draw()}
window.onresize=draw
setInterval(clock,1000)
setInterval(()=>{if(!busy&&!document.hidden)refresh()},10000)
document.onvisibilitychange=()=>{if(!document.hidden&&!busy)refresh()}
$('silver').checked=saved.silver!==false
$('silver').onchange=()=>{saveSettings();draw()}
sessionFlow.init(saved.markets)
if(saved.open===true)showCRT(true)


function positionIndicators(){
 const row=document.querySelector('.periods')
 row.append(document.querySelector('.overlays'))
 const timerRow=desktopTools.matches?document.querySelector('.signalInfo'):$('state').parentElement
 timerRow.prepend($('timer'))
 if(desktopTools.matches)$('price').before($('legend'))
 else document.querySelector('.obTools').prepend($('legend'))
 draw()
}
desktopTools.addEventListener('change',positionIndicators)
positionIndicators()
document.fonts.ready.then(()=>draw())

// The board uses the same closed candles as the chart, independent of its checkboxes.
const boardPeriods={'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000}
const boardCache=new Map()
const strategies=['ICT SWEEP','Weak Liquidity']
function latestICTEntries(bars,classic){
 // A later invalidation does not erase a previously triggered Telegram event.
 const sweep=classic.sweeps.at(-1)
 return [sweep&&{...sweep,long:sweep.bull},videoICT(bars).entries.at(-1)]
}
function buildBoard(){
 const table=$('ictBoard').querySelector('table')
 const header=table.createTHead().insertRow()
 for(const name of ['시간봉','전략']){
  const th=document.createElement('th')
  th.scope='col';th.textContent=name;header.append(th)
 }
 appendSymbolHeaders(header)
 for(const period of Object.keys(boardPeriods)){
  const group=table.createTBody()
  strategies.forEach((name,i)=>{
   const row=group.insertRow()
   if(i===0){
    const th=document.createElement('th')
    th.scope='rowgroup';th.rowSpan=strategies.length;th.textContent=frames[period]
    row.append(th)
   }
   const label=document.createElement('th')
   label.scope='row';label.textContent=name;row.append(label)
   for(const c of coins){
    const cell=row.insertCell()
    const key=c+period
    if(!boardCache.has(key))boardCache.set(key,{cells:[],c,period})
    boardCache.get(key).cells.push(cell)
   }
  })
 }
}
function paintBoardItem(item,bars,message){
 item.state=message||''
 item.crtBars=bars
 paintCRTCell(item)
 if(bars){
  item.events=blockHistory(bars).filter(e=>e.at>bars[Math.max(0,bars.length-300)][0])
 }
 paintLatestBlock(item)
 const asOf=item.period==='30m'?undefined:stockData[item.c]?.asOf
 const confirmed=bars&&!message?closedICTBars(bars,asOf):null
 const classic=confirmed?scanICT(confirmed):null
 if(classic)item.sweeps=classic.sweeps
 scheduleHistory()
 if(!item.cells.length)return
 if(item.period==='30m'&&classic){
  item.lastSweep=classic.lastSweep
  updateSweepColors()
 }
 const entries=classic?latestICTEntries(confirmed,classic):[]
 item.cells.forEach((cell,i)=>{
  const hit=entries[i]
  cell.className=!hit&&!message?'no-signal':''
  cell.title=''
  cell.textContent=message||'신호 없음'
  if(!hit)return
  const direction=hit.long?'롱':'숏'
  cell.textContent=i===0?'ICT '+direction+(hit.invalid?' · 무효':''):direction+' 반전'
  cell.className=hit.long?'bull':'bear'
  if(i===0&&hit.invalid)cell.classList.add('invalid-sweep')
  appendSignalAge(cell,confirmed[hit.i][6]+1,[item.c,strategies[i],frames[item.period],cell.textContent],'확정')
 })
}
async function updateBoardItem(item){
 const {c,period}=item
 if(krx[c]&&period==='30m'){
  if(item.busy||item.retryAt>Date.now())return
  item.busy=true
  let interval=30000
  try{
   const res=await fetch('/api/half/'+krx[c],{signal:AbortSignal.timeout(22000)})
   if(!res.ok)throw Error()
   const rows=await res.json()
   const status=res.headers.get('X-History'),pending=status==='loading'
   interval=pending?9000:90000
   if(!rows.length&&!pending)throw Error()
   paintBoardItem(item,rows.length?rows:null,pending?'조회 중':status==='partial'?'조회 실패':'')
  }catch{paintBoardItem(item,null,'조회 실패')}
  finally{item.busy=false;item.retryAt=Date.now()+interval}
  return
 }
 if(krx[c]){
  const d=stockView(c,period)
  if(!d||stockData[c].stale){
   item.end=null
   return paintBoardItem(item,null,stocksPending?'조회 중':'조회 실패')
  }
  const bars=d.closed?d.bars:d.bars.slice(0,-1)
  if(item.source!==d.bars||item.end!==bars.at(-1)[6]){
   paintBoardItem(item,bars)
   item.end=bars.at(-1)[6];item.source=d.bars
  }
  return
 }
 const step=boardPeriods[period],end=Math.floor(Date.now()/step)*step
 if(item.busy||item.end===end)return
 item.busy=true
 paintBoardItem(item,null,'조회 중')
 try{
  const {bars}=await candles(c,period)
  const closed=bars.slice(0,-1)
  if(closed.at(-1)[6]+1!==end)throw Error('stale')
  paintBoardItem(item,closed)
  item.end=end
 }catch{paintBoardItem(item,null,'조회 실패')}
 finally{item.busy=false}
}
const historyWindowMs=24*60*60*1000
let historyFrame
document.addEventListener("visibilitychange",()=>{if(!document.hidden)scheduleHistory()})
function scheduleHistory(){
 if(historyFrame)return
 historyFrame=requestAnimationFrame(()=>{historyFrame=null;for(const panel of histories)panel.render()})
}
function createHistory(prefix,isSweep){
 const el=name=>$(prefix+name)
 const field=isSweep?'sweeps':'events'
 const [rise,fall]=isSweep?['롱','숏']:['상승','하락']
 let page=1,historyExpiry
 function render(){
  const now=Date.now()
  const symbol=el('Symbol').value,period=el('Period').value,side=el('Side').value
  const items=[...boardCache.values()].filter(i=>(isSweep||i.period!=='1d')&&(!symbol||i.c===symbol)&&(!period||i.period===period))
  const entries=[]
  // Use the displayed series during asynchronous board/chart refreshes.
  const current=isSweep?chartBars():null
  let failed=0,loading=0
  for(const item of items){
   const chartSource=current&&!current.past&&item.c===coin&&item.period===display
   const events=chartSource?prepareICT(current,current.bars.length).original.sweeps:item[field]
   const state=chartSource?'':item.state
   if(state==='조회 실패')failed++
   else if(!events||state)loading++
   for(const e of events||[]){
    if(!Number.isFinite(e.at)||e.at<=now-historyWindowMs||e.at>now)continue
    if(side&&e.bull!==(side==='up'))continue
    entries.push({...e,c:item.c,period:item.period,stale:!!state})
   }
  }
  entries.sort((a,b)=>b.at-a.at)
  clearTimeout(historyExpiry)
  if(entries.length)historyExpiry=setTimeout(scheduleHistory,entries.at(-1).at+historyWindowMs-now)
  const count=entries.length,up=entries.filter(e=>e.bull).length
  const pages=Math.max(1,Math.ceil(count/10))
  page=Math.min(pages,Math.max(1,page))
  el('Total').textContent=count+'건'
  el('Stats').innerHTML='<b class="up">▲ '+rise+' '+up+'</b><b class="down">▼ '+fall+' '+(count-up)+'</b>'
  el('Progress').textContent=[loading?'조회 중 '+loading:'',failed?'조회 실패 '+failed:'','최신순'].filter(Boolean).join(' · ')
  el('Progress').title=items.filter(i=>i.state).map(i=>i.c+' '+frames[i.period]+' '+i.state).join('\n')
  const rows=entries.slice((page-1)*10,page*10).map(e=>{
   const row=document.createElement('button')
   row.type='button'
   row.dataset.symbol=e.c
   row.setAttribute('aria-pressed',e.c===coin)
   row.onclick=()=>{
    selectChartSymbol(e.c)
    if(isSweep&&display!==e.period&&Array.from($('chart').options).some(o=>o.value===e.period)){
     $('chart').value=e.period
     $('chart').onchange()
    }
    if(desktopTools.matches)document.querySelector('.chartSummary').scrollIntoView()
   }
   row.className='obRow '+(e.bull?'obRise':'obFall')
   row.dataset.period=e.period
   const stamp=new Date(e.at+32400000).toISOString()
   const unit=krx[e.c]?'원':' USDT'
   const when=stamp.slice(2,10).replaceAll('-','.')+'  '+stamp.slice(11,16)
   if(isSweep)row.title='ICT 1 SWEEP · '+when+' 확정 (KST)'
   const values=[when,e.c,frames[e.period],e.bull?'↗ '+rise:'↘ '+fall,
    isSweep?fmt(e.level,e.c)+' → '+fmt(e.close,e.c)+unit:fmt(e.lo,e.c)+' – '+fmt(e.hi,e.c)+unit,e.stale?'갱신 대기':e.invalid?'무효':isSweep?'확정':'유효']
   for(const text of values){
    const span=document.createElement('span')
    span.textContent=text
    row.append(span)
   }
   if(!e.invalid&&!e.stale)row.lastChild.className='obActive'
   if(isSweep&&e.invalid&&!e.stale)row.lastChild.className='down'
   return row
  })
  el('Rows').replaceChildren(...rows)
  if(!count)el('Rows').textContent=loading?'마감봉 확인 중…':failed?'조회된 데이터에 확정 이력이 없습니다. 일부 시세 조회에 실패했습니다.':'선택한 조건에 확정된 '+(isSweep?'스윕이':'오더블록이')+' 없습니다.'
  el('Page').textContent=page+' / '+pages
  el('Prev').disabled=page===1
  el('Next').disabled=page===pages
 }
 for(const name of ['Symbol','Period','Side'])el(name).onchange=()=>{page=1;render()}
 el('Prev').onclick=()=>{page--;render()}
 el('Next').onclick=()=>{page++;render()}
 function reset(){
  const select=el('Symbol'),value=select.value
  select.replaceChildren(new Option('전체 종목',''),...coins.map(c=>new Option(c,c)))
  if(coins.includes(value))select.value=value
  page=1
 }
 return {render,reset}
}
const histories=[createHistory('ob',false),createHistory('sw',true)]

function refreshBoard(){
 if(!$('ictBoard'))return
 $('ictBoard').hidden=false
 if(document.hidden)return
 if(!boardCache.size){
  buildBoard()
  buildSignalTable($('scan'),'crtCell','CRT 최근 확정 신호')
  buildSignalTable($('obMatrix'),'obCell','종목별 최근 오더블록')
  for(const panel of histories)panel.reset()
  scheduleHistory()
 }
 for(const item of boardCache.values())updateBoardItem(item)
}
desktopTools.addEventListener('change',refreshBoard)
refresh()
revealCoin()

const mobileLinks=Array.from($('mobileNav').querySelectorAll('a'))
function showSection(){
 if(desktopTools.matches)return
 const bottom=window.scrollY+innerHeight>=document.documentElement.scrollHeight-2
 const current=bottom?mobileLinks.at(-1):mobileLinks.filter(link=>document.querySelector(link.hash).getBoundingClientRect().top<=76).at(-1)||mobileLinks[0]
 for(const link of mobileLinks)link.setAttribute('aria-current',link===current?'location':'false')
}
window.addEventListener('scroll',showSection,{passive:true})
window.addEventListener('resize',showSection)
showSection()
