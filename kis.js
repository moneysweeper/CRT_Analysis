// Only the two KRX symbols and read-only quotation endpoints are exposed.
const {timingSafeEqual,createHash}=require('node:crypto')
const {stockSeries,yahoo}=require('./stocks')
const root='https://openapi.koreainvestment.com:9443'
const day=86400000
const cache=new Map()
let auth,refreshAt=0
function configured(){
 return !!(process.env.KIS_APP_KEY&&process.env.KIS_APP_SECRET&&process.env.KIS_VIEW_PASSWORD?.length>=16)
}
function authorized(header){
 if(!configured())return false
 const hash=s=>createHash('sha256').update(s).digest()
 return timingSafeEqual(hash(header||''),hash('Basic '+Buffer.from('kis:'+process.env.KIS_VIEW_PASSWORD).toString('base64')))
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
async function quote(code,daily,params){
 const endpoint=daily?'inquire-daily-itemchartprice':'inquire-time-dailychartprice'
 const query=new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:code,...params})
 const headers={authorization:'Bearer '+await token(),appkey:process.env.KIS_APP_KEY,appsecret:process.env.KIS_APP_SECRET,
  custtype:'P',tr_id:daily?'FHKST03010100':'FHKST03010230'}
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
    minutes.set(m,prices(r,false))
    first=Math.min(first,m)
   }
  }
  if(!Number.isFinite(first))break
  cursor=first-1
 }
 if(!minutes.size||Math.min(...minutes.keys())>541)throw Error('KIS minutes')
 const hours=new Map()
 for(const [minute,p] of [...minutes].sort(([a],[b])=>a-b)){
  const offset=Math.min(6,Math.floor((minute-540)/60))
  const bar=hours.get(offset)
  if(!bar)hours.set(offset,[...p])
  else{
   bar[1]=Math.max(bar[1],p[1]);bar[2]=Math.min(bar[2],p[2])
   bar[3]=p[3];bar[4]+=p[4]
  }
 }
 return {hours,last:Math.max(...minutes.keys())}
}
function format(rows,asOf){
 const ordered=[...rows].sort(([a],[b])=>a-b)
 const q={}
 ;['open','high','low','close','volume'].forEach((key,i)=>q[key]=ordered.map(([,p])=>p[i]))
 return {meta:{regularMarketTime:asOf/1000},timestamp:ordered.map(([t])=>t/1000),indicators:{quote:[q]}}
}
async function load(symbol){
 const now=Date.now(),code=symbol.slice(0,6),days=new Map()
 const rows=await quote(code,true,{FID_INPUT_DATE_1:date(now-120*day),FID_INPUT_DATE_2:date(now+9*3600000),FID_PERIOD_DIV_CODE:'D',FID_ORG_ADJ_PRC:'1'})
 for(const r of rows){
  const s=r.stck_bsop_date
  if(!/^\d{8}$/.test(s)||!+r.stck_clpr)continue
  days.set(Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6)),prices(r,true))
 }
 if(days.size<3)throw Error('KIS days')
 const start=Math.max(...days.keys())
 const [{hours,last},history]=await Promise.all([hourly(code,date(start)),Promise.race([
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
   const prior=await hourly(code,date(previous))
   for(const [i,p] of prior.hours)intraday.set(previous+i*3600000,p)
  }
 }
 for(const [i,p] of hours)intraday.set(start+i*3600000,p)
 const asOf=start+(last-540)*60000
 const result=stockSeries(format(intraday,asOf),format(days,asOf))
 return {...result,history:!!history}
}
async function respond(symbol,res){
 if(!['005930.KS','066570.KS'].includes(symbol)){res.writeHead(404);return res.end('{}')}
 let entry=cache.get(symbol)
 if(!entry||entry.until<Date.now()){
  entry={until:Date.now()+90000,promise:load(symbol)}
  cache.set(symbol,entry)
 }
 res.setHeader('Content-Type','application/json')
 try{res.end(JSON.stringify(await entry.promise))}
 catch{res.writeHead(503);res.end('{}')}
}
module.exports={configured,authorized,respond,hourly}
