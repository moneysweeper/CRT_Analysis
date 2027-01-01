const test=require('node:test')
const assert=require('node:assert/strict')
const indicators=require('./oscillators')
function series(values){return values.map((v,i)=>[i,v,v+1,v-1,v])}
test('indicator warm-up and linear prices',()=>{
 const result=indicators(series(Array.from({length:50},(_,i)=>i+1)))
 for(const [key,start] of Object.entries({cci:19,rsi:14,macd:25,signal:33,histogram:33})){
  assert.equal(result[key].findIndex(Number.isFinite),start)
 }
 assert.equal(result.rsi.at(-1),100)
 assert.ok(Math.abs(result.cci.at(-1)-9.5/.075)<1e-8)
 assert.equal(result.macd.at(-1),7)
 assert.equal(result.signal.at(-1),7)
 assert.equal(result.histogram.at(-1),0)
})
test('flat prices and a sudden decline',()=>{
 const data=indicators(series([...Array(40).fill(100),90]))
 assert.equal(data.cci[39],0)
 assert.equal(data.rsi[39],50)
 assert.equal(data.rsi[40],0)
 assert.ok(data.macd[40]<data.signal[40])
 assert.equal(data.histogram[40],data.macd[40]-data.signal[40])
})
test('RSI uses Wilder smoothing after the first 14 changes',()=>{
 const data=indicators(series([...Array.from({length:15},(_,i)=>i+10),11]))
 assert.equal(data.rsi[15],50)
})
test('RSI is standalone and MACD retains its signal',()=>{
 const data=indicators(series(Array.from({length:40},(_,i)=>100+i%5)))
 assert.equal('rsiSignal' in data,false)
 assert.ok(Number.isFinite(data.signal.at(-1)))
})
test('STC warms up twice, stays bounded and does not use future closes',()=>{
 const bars=series(Array.from({length:200},(_,i)=>50+Math.sin(i/7)))
 const opts={fast:23,slow:50,cycle:10,factor:.5}
 const values=indicators.schaffCycle(bars,opts)
 assert.equal(values.findIndex(Number.isFinite),67)
 assert.ok(values.slice(67).every(v=>v>=0&&v<=100))
 assert.ok(values.some(v=>v>75)&&values.some(v=>v!==null&&v<25))
 assert.deepEqual(values.slice(0,120),indicators.schaffCycle(bars.slice(0,120),opts))
 assert.equal(indicators.schaffCycle(series(Array(100).fill(5)),opts).at(-1),0)
})

const reversalBars=[15,13,10,13,14,11,15].map((c,i,a)=>
 [i,a[i-1]??15,Math.max(c,a[i-1]??15)+1,[14,12,9,11,12,8,10][i],c])
for(const long of [true,false])for(const strategyMode of ['bb','div']){
 test(strategyMode+' RSI '+(long?'long':'short')+' requires a closed engulfing body',()=>{
  const bars=(long?reversalBars:reversalBars.map(([t,o,h,l,c])=>[t,30-o,30-l,30-h,30-c])).slice(0,strategyMode==='bb'?4:7)
  const opts={strategyMode,rsiLength:2,bbLength:3,bbMult:1,pivotBars:1,macdFast:2,macdSlow:4,macdSignal:2,macdWindow:0}
  const run=(rows,count,extra)=>indicators.rsiReversals(rows,{...opts,...extra},count).signals
  assert.deepEqual(run(bars,bars.length-1),[])
  assert.deepEqual(run(bars,bars.length),[{i:bars.length-1,long}])
  const doji=bars.at(-1).slice()
  doji[1]=doji[4]
  assert.deepEqual(run(bars.with(-1,doji),bars.length),[])
  assert.deepEqual(run(bars,bars.length,strategyMode==='bb'?{bbMult:10}:{pivotBars:2}),[])
 })
}
