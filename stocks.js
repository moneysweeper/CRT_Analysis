const {latestBlocks}=require('./order-block')
const companies={'005930.KS':'삼성전자','066570.KS':'LG전자'}
const labels={'1h':'1시간봉','4h':'4시간봉','1d':'일봉'}
const hour=3600000,day=24*hour,close=6.5*hour
// 09:00 Korea = 00:00 UTC. Yahoo may append a non-aligned live quote.
async function yahoo(symbol,daily,half=false){
 const query=half?'interval=30m&range=1mo':daily?'interval=1d&range=2y':'interval=60m&range=6mo'
 for(const host of ['query1','query2']){
  try{
   const response=await fetch('https://'+host+'.finance.yahoo.com/v8/finance/chart/'+symbol+'?'+query,{
    headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(10000)
   })
   if(!response.ok)continue
   const r=(await response.json()).chart.result[0]
   if(r.meta.symbol===symbol && r.meta.currency==='KRW' && r.timestamp.length>20 && r.indicators.quote[0])return r
  }catch{}
 }
 throw Error('Yahoo unavailable')
}

function bars(result,period,now,live=false){
 const q=result.indicators.quote[0], rows=new Map()
 const step=period==='30m'?hour/2:hour
 const through=live?Infinity:Math.min(now-60000,result.meta.regularMarketTime*1000)
 result.timestamp.forEach((seconds,i)=>{
  const time=seconds*1000, offset=time%day
  if(offset%step || offset>=close || (period==='1d' && offset))return
  const end=time-offset+(period==='1d'?close:Math.min(offset+step,close))
  const [open,high,low,last]=['open','high','low','close'].map(k=>q[k][i])
  if(!(end<=through) || ![open,high,low,last].every(n=>Number.isFinite(n)&&n>0)
    || high<Math.max(open,last)||low>Math.min(open,last))return
  rows.set(time,{time,open,high,low,close:last,volume:q.volume[i]??0,closeTime:end-1})
 })
 if(period!=='4h')return [...rows.values()]
 const groups=[]
 for(const row of rows.values()){
  const offset=row.time%day
  if(offset!==0 && offset!==4*hour)continue
  let parts=Array.from({length:offset?3:4},(_,i)=>rows.get(row.time+i*hour))
  if(live && parts.includes(undefined) && row.time+parts.indexOf(undefined)*hour>result.meta.regularMarketTime*1000)parts=parts.slice(0,parts.indexOf(undefined))
  if(parts.some(b=>!b))continue
  groups.push({...row,high:Math.max(...parts.map(b=>b.high)),low:Math.min(...parts.map(b=>b.low)),
   close:parts.at(-1).close,closeTime:row.time+(offset?2.5:4)*hour-1,volume:parts.reduce((sum,b)=>sum+b.volume,0)})
 }
 return groups
}

function stockMonitor(send,read=yahoo,clock=Date.now){
 const done=new Map()
 let busy=false
 return async()=>{
  const now=clock(),start=now-now%day,weekday=new Date(now).getUTCDay()
  if(busy||weekday===0||weekday===6||now-start<hour+60000||now-start>=9*hour)return
  busy=true
  try{
   for(const symbol of Object.keys(companies)){
    for(const daily of [false,true]){
     const elapsed=(now-start-60000)/hour
     const end=start+(elapsed>=6.5?close:Math.floor(elapsed)*hour)
     if(daily && end<start+close)continue
     const id=symbol+daily
     if(done.get(id)===end)continue
     try{
      const data=await read(symbol,daily)
      const base=bars(data,daily?'1d':'1h',now)
      if(base.at(-1)?.closeTime!==end-1)continue
      const periods=daily?['1d']:end===start+4*hour||end===start+close?['1h','4h']:['1h']
      for(const period of periods){
       const key=symbol+period
       if(done.get(key)===end)continue
       const rows=period==='4h'?bars(data,period,now):base
       if(rows.at(-1)?.closeTime!==end-1)continue
       const zones=latestBlocks(rows,now)
       if(zones.length){
        const lines=zones.map(z=>(z.bullish?'🟢 상승':'🔴 하락')+' 오더블록 확정\n구간 '+z.bottom.toLocaleString('ko-KR')+' ~ '+z.top.toLocaleString('ko-KR')+'원')
        const stamp=new Date(end+9*hour).toISOString().slice(0,16).replace('T',' ')
        await send(['[CRT_Analysis]',companies[symbol]+' ('+symbol+') · '+labels[period],...lines,'확정 '+stamp+' KST','Yahoo Finance'].join('\n'))
       }
       done.set(key,end)
      }
      if(periods.every(p=>done.get(symbol+p)===end))done.set(id,end)
     }catch{console.warn('Stock alert retry',symbol,daily?'daily':'intraday')}
    }
   }
  }finally{busy=false}
 }
}
module.exports={bars,stockMonitor,yahoo}

// Chart requests include the forming candle. The alert monitor uses closed rows only.
function stockSeries(hourly,daily){
 const series={}
 for(const period of ['1h','4h','1d']){
  const source=period==='1d'?daily:hourly
  const rows=bars(source,period,Infinity,true)
  series[period]=rows.map(r=>[r.time,r.open,r.high,r.low,r.close,r.volume,r.closeTime])
 }
 const weeks=new Map()
 for(const row of series['1d']){
  const monday=row[0]-(new Date(row[0]).getUTCDay()+6)%7*day
  const w=weeks.get(monday)
  if(!w)weeks.set(monday,[monday,...row.slice(1,6),monday+4*day+close-1])
  else{
   w[2]=Math.max(w[2],row[2])
   w[3]=Math.min(w[3],row[3])
   w[4]=row[4]
   w[5]+=row[5]
  }
 }
 series['1w']=[...weeks.values()]
 const asOf=daily.meta.regularMarketTime*1000
 if(!Number.isFinite(asOf)||series['1d'].length<3)throw Error('missing stock data')
 return {series,asOf}
}
const cache=new Map()
async function chartResponse(symbol,res){
 res.setHeader('Content-Type','application/json')
 if(!require('./krx-list').has(symbol)){res.writeHead(404);return res.end('{}')}
 let entry=cache.get(symbol)
 if(!entry||entry.until<Date.now()){
  entry={until:Date.now()+90000,promise:Promise.all([yahoo(symbol,false),yahoo(symbol,true)])
   .then(([h,d])=>JSON.stringify(stockSeries(h,d)))}
  if(cache.size>=64)cache.delete(cache.keys().next().value)
  cache.set(symbol,entry)
 }
 try{res.end(await entry.promise)}
 catch{entry.until=Date.now()+15000;res.writeHead(503);res.end('{}')}
}
module.exports.chartResponse=chartResponse
module.exports.stockSeries=stockSeries

// Never infer two half-hour candles by splitting hourly prices.
const halfCache=new Map()
module.exports.halfResponse=async function(symbol,res){
 res.setHeader('Content-Type','application/json')
 if(!require('./krx-list').has(symbol)){res.writeHead(404);return res.end('{}')}
 let entry=halfCache.get(symbol)
 if(!entry||entry.until<Date.now()){
  entry={until:Date.now()+90000,promise:yahoo(symbol,false,true).then(result=>{
   const candles=bars(result,'30m',Date.now(),true)
    .filter(b=>b.closeTime<Math.min(Date.now(),result.meta.regularMarketTime*1000))
   if(candles.length<12)throw Error('insufficient data')
   return JSON.stringify(candles.map(b=>[b.time,b.open,b.high,b.low,b.close,b.volume,b.closeTime]))
  })}
  if(halfCache.size>=64)halfCache.delete(halfCache.keys().next().value)
  halfCache.set(symbol,entry)
 }
 try{res.end(await entry.promise)}
 catch{res.writeHead(503);res.end('{}')}
}
