const symbols={삼성전자:'005930.KS',LG전자:'066570.KS'}
const minutes={'1m':1,'3m':3,'5m':5,'15m':15,'30m':30,'1h':60,'4h':240,'1d':390}
const cache=new Map()
async function source(symbol,interval){
 const key=symbol+interval
 if(cache.get(key)?.until>Date.now())return cache.get(key).value
 const range={'1d':'2y','1m':'5d','5m':'1mo','60m':'1y'}[interval]
 const value=(async()=>{
  for(const host of ['query1','query2']){
   try{
    const res=await fetch('https://'+host+'.finance.yahoo.com/v8/finance/chart/'+symbol+'?interval='+interval+'&range='+range,
     {headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json'},signal:AbortSignal.timeout(6000)})
    if(!res.ok)continue
    const data=(await res.json()).chart.result[0]
    if(data.meta.symbol===symbol&&data.meta.currency==='KRW'&&data.timestamp.length)return data
   }catch{}
  }
  throw Error('Yahoo unavailable')
 })()
 cache.set(key,{value,until:Date.now()+30000})
 return value
}
function aggregate(data,period,now){
 const size=minutes[period]*60000,day=86400000
 const q=data.indicators.quote[0],groups=new Map()
 // 09:00 KST is 00:00 UTC. Restart grouping after each overnight gap.
 data.timestamp.forEach((seconds,i)=>{
  const t=seconds*1000,open=Math.floor(t/day)*day,close=open+390*60000
  if(t>now||t>close+60000)return
  const [o,h,l,c]=[q.open[i],q.high[i],q.low[i],q.close[i]]
  if(![o,h,l,c].every(v=>Number.isFinite(v)&&v>0))return
  const start=open+Math.floor((Math.min(t,close-1)-open)/size)*size
  const b=groups.get(start)
  if(!b)groups.set(start,[start,o,h,l,c,q.volume[i]||0,Math.min(start+size,close)-1])
  else{
   b[2]=Math.max(b[2],h);b[3]=Math.min(b[3],l);b[4]=c;b[5]+=q.volume[i]||0
  }
 })
 const bars=[...groups.values()].slice(-300)
 if(bars.length<3)throw Error('insufficient history')
 const end=bars.at(-1)[6],asOf=data.meta.regularMarketTime*1000
 return {bars,end,asOf,stock:true,closed:end<Math.min(now,asOf)}
}
async function stock(name,period){
 if(!Object.hasOwn(symbols,name)||!Object.hasOwn(minutes,period))throw Error('invalid stock')
 const interval=period==='1d'?'1d':minutes[period]>=60?'60m':minutes[period]<5?'1m':'5m'
 const data=await source(symbols[name],interval)
 const result=aggregate(data,period,Date.now())
 const prior=interval==='1d'?result.bars.at(-2)[4]:data.meta.previousClose
 return {...result,prior,price:data.meta.regularMarketPrice}
}
module.exports={stock,aggregate,symbols}
