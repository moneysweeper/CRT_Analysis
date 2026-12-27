// Only listed KRX symbols and read-only quotation endpoints are exposed.
const {stockSeries,yahoo}=require('./stocks')
const root='https://openapi.koreainvestment.com:9443'
const day=86400000
const cache=new Map()
let auth,refreshAt=0
function configured(){
 return !!(process.env.KIS_APP_KEY&&process.env.KIS_APP_SECRET)
}
async function json(path,options){
 const res=await fetch(root+path,{...options,redirect:'error',signal:AbortSignal.timeout(6000)})
 if(!res.ok)throw Error('KIS HTTP '+res.status)
 return res.json()
}
function token(){
 if(Date.now()>=refreshAt){
  refreshAt=Date.now()+65000
  auth=json('/oauth2/tokenP',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({grant_type:'client_credentials',appkey:process.env.KIS_APP_KEY,appsecret:process.env.KIS_APP_SECRET})})
   .then(r=>{
    if(!r.access_token)throw Error('KIS token')
    refreshAt=Date.now()+Math.max(65,(Number(r.expires_in)||86400)-300)*1000
    return r.access_token
   })
 }
 return auth
}
// Space KIS calls across concurrent chart and history requests.
let nextCall=0
async function quote(code,daily,params){
 for(let attempt=0;;attempt++){
  try{return await requestQuote(code,daily,params)}
  catch(error){
   if(attempt>=3||error.message==='KIS token')throw error
   await new Promise(resolve=>setTimeout(resolve,500*2**attempt))
  }
 }
}
async function requestQuote(code,daily,params){
 const endpoint=daily?'inquire-daily-itemchartprice':'inquire-time-dailychartprice'
 const query=new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:code,...params})
 const headers={authorization:'Bearer '+await token(),appkey:process.env.KIS_APP_KEY,appsecret:process.env.KIS_APP_SECRET,
  custtype:'P',tr_id:daily?'FHKST03010100':'FHKST03010230'}
 const delay=Math.max(0,nextCall-Date.now())
 nextCall=Date.now()+delay+120
 if(delay)await new Promise(resolve=>setTimeout(resolve,delay))
 const r=await json('/uapi/domestic-stock/v1/quotations/'+endpoint+'?'+query,{headers})
 if(r.rt_cd!=='0'||!Array.isArray(r.output2))throw Error('KIS quotation')
 return r.output2
}
const date=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','')
function prices(r,daily){
 const p=[+r.stck_oprc,+r.stck_hgpr,+r.stck_lwpr,+(daily?r.stck_clpr:r.stck_prpr),+(daily?r.acml_vol:r.cntg_vol)]
 if(!p.every(Number.isFinite)||Math.min(...p.slice(0,4))<=0||p[4]<0||p[1]<Math.max(p[0],p[3])||p[2]>Math.min(p[0],p[3]))throw Error('KIS prices')
 return p
}
async function hourly(code,stamp,read=quote){
 const minutes=new Map()
 let cursor=930
 for(let i=0;cursor>=540;i++){
  if(i>=6)throw Error('KIS incomplete history')
  const rows=await read(code,false,{FID_INPUT_DATE_1:stamp,FID_INPUT_HOUR_1:String(Math.floor(cursor/60)*100+cursor%60).padStart(4,'0')+'00',FID_PW_DATA_INCU_YN:'N',FID_FAKE_TICK_INCU_YN:''})
  let first=Infinity
  for(const r of rows){
   if(r.stck_bsop_date!==stamp)continue
   const t=r.stck_cntg_hour,m=+t.slice(0,2)*60 + Number(t.slice(2,4))
   if(m>=540&&m<=cursor){
    if(+r.stck_prpr>0)minutes.set(m,prices(r,false))
    first=Math.min(first,m)
   }
  }
  if(!Number.isFinite(first))break
  cursor=first-1
 }
 if(!minutes.size)throw Error('KIS minutes')
 return {hours:aggregate(minutes,60),halves:aggregate(minutes,30),last:Math.max(...minutes.keys())}
}
function aggregate(minutes,width){
 const hours=new Map()
 for(const [minute,p] of [...minutes].sort(([a],[b])=>a-b)){
  const offset=Math.floor((Math.min(minute,929)-540)/width)
  const bar=hours.get(offset)
  if(!bar)hours.set(offset,[...p])
  else{
   bar[1]=Math.max(bar[1],p[1]);bar[2]=Math.min(bar[2],p[2])
   bar[3]=p[3];bar[4]+=p[4]
  }
 }
 return hours
}
function format(rows,asOf){
 const ordered=[...rows].sort(([a],[b])=>a-b)
 const q={}
 ;['open','high','low','close','volume'].forEach((key,i)=>q[key]=ordered.map(([,p])=>p[i]))
 return {meta:{regularMarketTime:asOf/1000},timestamp:ordered.map(([t])=>t/1000),indicators:{quote:[q]}}
}
async function tradingDays(code){
 const now=Date.now(),days=new Map()
 const rows=await quote(code,true,{FID_INPUT_DATE_1:date(now-120*day),FID_INPUT_DATE_2:date(now+9*3600000),FID_PERIOD_DIV_CODE:'D',FID_ORG_ADJ_PRC:'1'})
 for(const r of rows){
  const s=r.stck_bsop_date
  if(!/^\d{8}$/.test(s)||!+r.stck_clpr)continue
  days.set(Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6)),prices(r,true))
 }
 if(days.size<3)throw Error('KIS days')
 return days
}
const sessions=new Map()
function session(code,start){
 const key=code+':'+start
 const hit=sessions.get(key)
 if(hit&&hit.until>Date.now())return hit.promise
 const entry={until:Date.now()+90000,promise:hourly(code,date(start))}
 entry.promise.then(data=>{
  if(Date.now()>start+23520000&&data.last>=920)entry.until=Date.now()+day
 },()=>sessions.delete(key))
 if(sessions.size>=512)sessions.delete(sessions.keys().next().value)
 sessions.set(key,entry)
 return entry.promise
}
async function load(symbol){
 const code=symbol.slice(0,6),days=await tradingDays(code)
 const start=Math.max(...days.keys())
 const [{hours,last},history]=await Promise.all([session(code,start),Promise.race([
  yahoo(symbol,false).catch(()=>null),new Promise(resolve=>setTimeout(resolve,5500,null).unref())
 ])])
 const intraday=new Map()
 if(history){
  const q=history.indicators.quote[0]
  history.timestamp.forEach((t,i)=>{
   if(t*1000<start)intraday.set(t*1000,[q.open[i],q.high[i],q.low[i],q.close[i],q.volume[i]])
  })
 }
 if(!intraday.size){
  for(const previous of [...days.keys()].sort((a,b)=>b-a).slice(1,3)){
   const prior=await session(code,previous)
   for(const [i,p] of prior.hours)intraday.set(previous+i*3600000,p)
  }
 }
 for(const [i,p] of hours)intraday.set(start+i*3600000,p)
 const asOf=start+(last-540)*60000
 const result=stockSeries(format(intraday,asOf),format(days,asOf))
 return {...result,history:!!history}
}
function chartEntry(symbol){
 let entry=cache.get(symbol)
 if(!entry||entry.until<Date.now()){
  entry={until:Date.now()+90000,promise:load(symbol).catch(async error=>{
   console.warn('KIS unavailable',symbol,/^KIS [a-zA-Z0-9 ]+$/.test(error.message)?error.message:'request failed')
   const [h,d]=await Promise.all([yahoo(symbol,false),yahoo(symbol,true)])
   return {...stockSeries(h,d),fallback:true}
  })}
  if(cache.size>=64)cache.delete(cache.keys().next().value)
  cache.set(symbol,entry)
 }
 return entry
}
async function respond(symbol,res){
 if(!require('./krx-list').has(symbol)){res.writeHead(404);return res.end('{}')}
 const entry=chartEntry(symbol)
 res.setHeader('Content-Type','application/json')
 try{res.end(JSON.stringify(await entry.promise))}
 catch{res.writeHead(503);res.end('{}')}
}
module.exports={configured,respond,hourly}

// Serve the newest sessions first while progressively filling the 300-bar window.
const halfHistory=new Map()
function closedHalves(start,{halves,last},now){
 const through=Math.min(now,start+(last-540)*60000)
 const rows=[]
 for(const [index,p] of halves){
  const t=start+index*1800000,end=t+1800000
  if(end<=through)rows.push([t,...p,end-1])
 }
 return rows
}
async function fillHistory(code,entry){
 const days=await tradingDays(code)
 const rows=[]
 for(const start of [...days.keys()].sort((a,b)=>b-a).slice(0,25)){
  const data=await session(code,start)
  entry.completed=(entry.completed||0)+1
  rows.unshift(...closedHalves(start,data,Date.now()))
  if(rows.length>=300)break
  if(rows.length>=26&&rows.length>entry.rows.length)entry.rows=rows.slice()
 }
 if(!rows.length)throw Error('KIS history empty')
 entry.rows=rows.slice(-300)
}
module.exports.closedHalves=closedHalves
module.exports.halfResponse=function(symbol,res){
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Source','KIS')
 if(!require('./krx-list').has(symbol)){res.writeHead(404);return res.end('{}')}
 if(!configured()){res.writeHead(503);return res.end('{}')}
 const entry=historyEntry(symbol)
 if(!entry){res.writeHead(429);return res.end('{}')}
 if(entry.failed){
  res.setHeader('X-History-Error',entry.failed)
  res.setHeader('X-History-Days',entry.completed||0)
  if(!entry.rows.length){res.writeHead(503);return res.end('{}')}
  res.setHeader('X-History','partial')
  return res.end(JSON.stringify(entry.rows))
 }
 res.setHeader('X-History',entry.busy?'loading':'ready')
 res.end(JSON.stringify(entry.rows))
}

function historyEntry(symbol){
 let entry=halfHistory.get(symbol)
 if(!entry||(!entry.busy&&entry.until<=Date.now())){
  if([...halfHistory.values()].filter(e=>e.busy).length>=6)return null
  entry={rows:entry?.rows||[],busy:true}
  if(halfHistory.size>=64&&!halfHistory.has(symbol)){
   const idle=[...halfHistory].find(([,e])=>!e.busy)
   halfHistory.delete(idle[0])
  }
  halfHistory.set(symbol,entry)
  entry.ready=fillHistory(symbol.slice(0,6),entry).catch(error=>{
   entry.failed=['KIS minutes','KIS prices','KIS quotation','KIS token','KIS days','KIS incomplete history','KIS history empty'].includes(error.message)?error.message:'KIS network'
  }).finally(()=>{
   entry.busy=false
   entry.until=Date.now()+(entry.failed?30000:90000)
  })
 }
 return entry
}

// Use the same cached feed as /kis. Never send on a partial backfill.
module.exports.alertBars=async function(symbol,period){
 if(!require('./krx-list').has(symbol))throw Error('Unknown stock')
 if(period==='30m'){
  if(!configured())return []
  const entry=historyEntry(symbol)
  if(!entry)return []
  await entry.ready
  return entry.failed?[]:entry.rows
 }
 const quote=await chartEntry(symbol).promise
 return quote.series[period].filter(row=>row[6]<quote.asOf)
}
