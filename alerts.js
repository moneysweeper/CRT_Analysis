const {blockHistory}=require('./order-block')
const scanICT=require('./ict')
const frames=new Map([
 ['30m',[1800000,'30분봉']],['1h',[3600000,'1시간봉']],
 ['4h',[14400000,'4시간봉']],['1d',[86400000,'일봉']]
])
function notification(bars,end,period,symbol,stock=false){
 if(!frames.has(period)||bars.at(-1)?.[6]+1!==end)return
 const lines=[]
 const price=v=>v.toLocaleString('en-US',{maximumFractionDigits:8})
 const unit=stock?'원':' USDT'
 for(const e of blockHistory(bars,end)){
  if(e.at===end)lines.push((e.bull?'🟢 상승':'🔴 하락')+' 오더블록 확정\n구간 '+price(e.lo)+' ~ '+price(e.hi)+unit)
 }
 const last=bars.length-1
 const {entries,sweeps}=scanICT(bars)
 for(const e of entries){
  if(e.i===last)lines.push((e.long?'🟢 6 ICT 롱':'🔴 6 ICT 숏')+' 확정')
 }
 for(const e of sweeps){
  if(e.i===last&&!e.invalid)lines.push((e.bull?'🟢 롱':'🔴 숏')+' ICT SWEEP · 기준가 '+price(e.level)+unit)
 }
 for(const e of scanICT.video(bars).entries){
  if(e.i===last)lines.push((e.long?'🟢':'🔴')+' Weak Liquidity · ⑥ '+(e.long?'롱':'숏')+' 반전 확정')
 }
 if(!lines.length)return
 const stamp=new Date(end+32400000).toISOString().slice(0,16).replace('T',' ')
 return ['[CRT_Analysis]',symbol+' · '+frames.get(period)[1],...lines,
  '확정 종가 '+price(bars[last][4])+unit,'확정 '+stamp+' KST',
  'https://crt-analysis.onrender.com'+(stock?'/kis':'')].join('\n')
}
module.exports={frames,notification,alertStep:(_,period)=>frames.get(period)?.[0]||0}
