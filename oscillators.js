 function oscillatorEMA(values,n){
  let sum=0,count=0,avg
  return values.map(v=>{
   if(!Number.isFinite(v))return null
   if(count<n){
    sum+=v
    if(++count<n)return null
    avg=sum/n
   }else avg+=(v-avg)*2/(n+1)
   return avg
  })
 }
// Input includes the forming candle, just like the main price chart.
function oscillatorValues(bars){
 const closes=bars.map(b=>b[4])
 const typical=bars.map(b=>(b[2]+b[3]+b[4])/3)
 const cci=typical.map((v,i)=>{
  if(i<19)return null
  const window=typical.slice(i-19,i+1)
  const mean=window.reduce((a,b)=>a+b)/20
  const deviation=window.reduce((s,p)=>s+Math.abs(p-mean),0)/20
  return deviation<=Number.EPSILON*Math.abs(mean)*20?0:(v-mean)/(.015*deviation)
 })
 let gain=0,loss=0
 const rsi=closes.map((v,i)=>{
  if(!i)return null
  const change=v-closes[i-1]
  gain=(i>14?gain*13/14:gain)+Math.max(change,0)/14
  loss=(i>14?loss*13/14:loss)+Math.max(-change,0)/14
  return i<14?null:gain+loss===0?50:100*gain/(gain+loss)
 })
 const fast=oscillatorEMA(closes,12),slow=oscillatorEMA(closes,26)
 const macd=slow.map((v,i)=>v===null?null:fast[i]-v)
 const signal=oscillatorEMA(macd,9)
 const histogram=signal.map((v,i)=>v===null?null:macd[i]-v)
 const rsiSignal=rsi.map((_,i)=>{
  if(i<8||rsi[i-8]===null)return null
  return rsi.slice(i-8,i+1).reduce((sum,v)=>sum+v,0)/9
 })
 return {cci,rsi,rsiSignal,macd,signal,histogram}
}
if(typeof module!=='undefined')module.exports=oscillatorValues

// Schaff Trend Cycle: two smoothed stochastic passes over the EMA spread.
function schaffCycle(bars,{fast,slow,cycle,factor}){
 const closes=bars.map(b=>b[4])
 const short=oscillatorEMA(closes,fast),long=oscillatorEMA(closes,slow)
 const spread=long.map((v,i)=>v===null?null:short[i]-v)
 function smooth(values){
  let previous=0,smoothed=null
  return values.map((v,i)=>{
   if(i<cycle-1||values[i-cycle+1]===null)return null
   const window=values.slice(i-cycle+1,i+1)
   const low=Math.min(...window),high=Math.max(...window)
   if(high>low)previous=100*((v-low)/(high-low))
   smoothed=smoothed===null?previous:smoothed+factor*(previous-smoothed)
   return smoothed
  })
 }
 return smooth(smooth(spread))
}
if(typeof module!=='undefined')module.exports.schaffCycle=schaffCycle
