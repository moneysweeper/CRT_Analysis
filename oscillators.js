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
function oscillatorValues(bars,rsiLength=14){
 const closes=bars.map(b=>b[4])
 const typical=bars.map(b=>(b[2]+b[3]+b[4])/3)
 const cci=typical.map((v,i)=>{
  if(i<19)return null
  const window=typical.slice(i-19,i+1)
  const mean=window.reduce((a,b)=>a+b)/20
  const deviation=window.reduce((s,p)=>s+Math.abs(p-mean),0)/20
  return deviation<=Number.EPSILON*Math.abs(mean)*20?0:(v-mean)/(.015*deviation)
 })
 const rsi=wilderRSI(closes,rsiLength)
 const fast=oscillatorEMA(closes,12),slow=oscillatorEMA(closes,26)
 const macd=slow.map((v,i)=>v===null?null:fast[i]-v)
 const signal=oscillatorEMA(macd,9)
 const histogram=signal.map((v,i)=>v===null?null:macd[i]-v)
 return {cci,rsi,macd,signal,histogram}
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

function wilderRSI(closes,length){
 let gain=0,loss=0
 return closes.map((v,i)=>{
  if(!i)return null
  const change=v-closes[i-1]
  gain=(i>length?gain*(length-1)/length:gain)+Math.max(change,0)/length
  loss=(i>length?loss*(length-1)/length:loss)+Math.max(-change,0)/length
  return i<length?null:gain+loss===0?50:100*gain/(gain+loss)
 })
}

const reversalDefaults={strategyMode:'bb',rsiLength:14,oversold:30,overbought:70,extremeLookback:10,
 bbLength:20,bbMult:2,pivotBars:3,divergenceWindow:20,macdFast:12,macdSlow:26,macdSignal:9,
 macdWindow:5,showBands:true,notify:false}

function rsiReversals(bars,settings,closedCount){
 const p={...reversalDefaults,...settings}
 const bb=typeof module==='undefined'?bollinger:require('./bollinger')
 const bands=bb.calculate(bars,{period:p.bbLength,multiplier:p.bbMult})
 const closes=bars.map(b=>b[4]),rsi=wilderRSI(closes,p.rsiLength)
 const signals=[]
 let oversold=-Infinity,overbought=-Infinity,lower=-Infinity,upper=-Infinity
 let bullDiv=-Infinity,bearDiv=-Infinity,bullCross=-Infinity,bearCross=-Infinity
 let priorLow,priorHigh,fast=closes[0],slow=fast,signal=0,prevDiff=0
 const k=p.pivotBars
 function pivot(i,col,sign){
  if(i<2*k)return false
  for(let j=i-2*k;j<=i;j++){
   const delta=(bars[j][col]-bars[i-k][col])*sign
   if(delta>0||delta===0&&j>i-k)return false
  }
  return true
 }
 for(let i=0;i<closedCount;i++){
  const [,o,h,l,c]=bars[i],band=bands[i]
  let longOK,shortOK
  if(p.strategyMode==='bb'){
   if(rsi[i]!=null&&rsi[i]<=p.oversold)oversold=i
   if(rsi[i]!=null&&rsi[i]>=p.overbought)overbought=i
   if(band&&l<band.lower)lower=i
   if(band&&h>band.upper)upper=i
   const cutoff=i-p.extremeLookback
   longOK=band&&oversold>cutoff&&lower>cutoff&&c>band.lower
   shortOK=band&&overbought>cutoff&&upper>cutoff&&c<band.upper
  }else{
   // Pine's EMA starts at the first close. Leave the standalone MACD panel unchanged.
   fast+=(c-fast)*2/(p.macdFast+1)
   slow+=(c-slow)*2/(p.macdSlow+1)
   const macd=fast-slow
   signal+=(macd-signal)*2/(p.macdSignal+1)
   const diff=macd-signal
   if(diff>0&&prevDiff<=0)bullCross=i
   if(diff<0&&prevDiff>=0)bearCross=i
   prevDiff=diff
   // Confirm on i, but measure the validity window from the pivot itself.
   const j=i-k
   if(pivot(i,3,-1)){
    if(rsi[priorLow]!=null&&rsi[j]!=null&&bars[j][3]<bars[priorLow][3]&&rsi[j]>rsi[priorLow])bullDiv=j
    priorLow=j
   }
   if(pivot(i,2,1)){
    if(rsi[priorHigh]!=null&&rsi[j]!=null&&bars[j][2]>bars[priorHigh][2]&&rsi[j]<rsi[priorHigh])bearDiv=j
    priorHigh=j
   }
   longOK=i-bullDiv<=p.divergenceWindow&&i-bullCross<=p.macdWindow
   shortOK=i-bearDiv<=p.divergenceWindow&&i-bearCross<=p.macdWindow
  }
  if(!i)continue
  const [,po,,,pc]=bars[i-1]
  const long=longOK&&c>o&&pc<po&&o<=pc&&c>=po
  const short=shortOK&&c<o&&pc>po&&o>=pc&&c<=po
  if(long||short)signals.push({i,long:!!long})
 }
 return {signals,bands}
}
if(typeof module!=='undefined')module.exports.rsiReversals=rsiReversals
