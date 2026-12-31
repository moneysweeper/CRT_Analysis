const assert=require('node:assert/strict')
const scan=require('./ict')
const bars=[[9,6,8],[12,8,10],[10,7,9],[13,9,11],[10,5,6],[9,4,5],[10,6,9],[8,5,6],[5,2,3],[5.5,3,4]]
const run=rows=>scan(rows.map(([h,l,c],i)=>[i,c,h,l,c]))
for(let i=1;i<bars.length;i++)assert.equal(run(bars.slice(0,i)).entries.length,0)
assert.equal(run(bars).entries.length,1)
assert.equal(run(bars.slice(0,-1).concat([[7,3,6.5],bars.at(-1)])).entries.length,0)
assert.equal(run(bars.with(3,[13,9,12.5])).entries.length,0)
assert.equal(run(bars.with(9,[4,3,4])).entries.length,0)

const bullish=bars.map(([h,l,c])=>[20-l,20-h,20-c])
for(let i=1;i<bullish.length;i++)assert.equal(run(bullish.slice(0,i)).entries.length,0)
const {entries}=run(bullish)
assert.equal(entries.length,1)
const long=entries[0]
assert.equal(long.long,true)
assert.deepEqual(long.gap,{lower:14,upper:15,start:6})
assert.equal(long.stop,7)
assert.equal(long.price,16)
assert.equal(long.i,9)
assert.equal(run(bullish.with(9,[17,15,15])).entries.length,0)
assert.equal(run(bullish.with(9,[17,16,16])).entries.length,0)
assert.equal(run(bullish.slice(0,-1).concat([[17,13,13.5],bullish.at(-1)])).entries.length,0)
assert.equal(run(bullish.with(3,[11,7,7.5])).entries.length,0)
assert.equal(run([[19,15,17],[20,14,18],...bullish]).entries.at(-1).target,20)

for(const rows of [bars,bullish]){
 const steps=scan.steps(run(rows).entries[0])
 assert.deepEqual(steps.map(([i])=>i),[3,4,6,8,8,9])
 assert.deepEqual(steps.map(([,label])=>label),[
  '1 SWEEP','2 CHoCH',rows===bars?'3 LH':'3 HL','4 BOS','5 FVG',rows===bars?'6 ICT 숏':'6 ICT 롱'
 ])
 const setup=run(rows.slice(0,-1)).pending.find(e=>e.gap)
 assert.deepEqual(scan.steps(setup),steps.slice(0,5))
}

for(const [rows,isLong] of [[bars,false],[bullish,true]]){
 const timed=rows.map(([h,l,c],i)=>[i*1800000,c,h,l,c,0,(i+1)*1800000-1])
 assert.equal(scan(timed.slice(0,3)).lastSweep,null)
 const expected={i:3,long:isLong,at:7200000}
 assert.deepEqual(scan(timed.slice(0,4)).lastSweep,expected)
 assert.deepEqual(scan(timed).lastSweep,expected)
}

for(const [rows,bull] of [[bars,false],[bullish,true]]){
 const data=[...rows,...rows].map(([h,l,c],i)=>[i,c,h,l,c,1,(i+1)*1800000-1])
 assert.deepEqual(scan(data).sweeps,[3,13].map(i=>({
  i,invalid:false,start:i,level:bull?8:12,bull,at:(i+1)*1800000,close:bull?9:11
 })))
}
for(const [rows,bull] of [[bars,false],[bullish,true]]){
 const setup=rows.slice(0,4)
 const before=run(setup).sweeps[0]
 assert.equal(before.invalid,false)
 const after=run([...setup,bull?[13,5,6]:[15,7,14]])
 assert.equal(after.sweeps.length,1)
 assert.equal(after.sweeps[0].invalid,true)
 assert.equal(after.pending.length,0)
 assert.equal(run(rows).sweeps[0].invalid,false)
}

for(const step of [1800000,3600000,14400000,86400000]){
 for(const [rows,bull] of [[bars,false],[bullish,true]]){
  const series=rows.slice(0,4).concat([bull?[13,5,6]:[15,7,14]])
   .map(([h,l,c],i)=>[i*step,c,h,l,c,1,(i+1)*step-1])
  const history=at=>scan(scan.closedBars(series,at)).sweeps
  assert.equal(history(4*step-1).length,0)
  assert.equal(history(4*step)[0].at,4*step)
  assert.equal(history(5*step-1)[0].invalid,false)
  assert.equal(history(5*step)[0].invalid,true)
 }
}
