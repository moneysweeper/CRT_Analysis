const test=require('node:test'),assert=require('node:assert/strict'),scan=require('./crt')
const bar=(low,high=12,close=10)=>[0,10,high,low,close]
const start=[bar(8),bar(7),bar(5),bar(7),bar(6)]
const bull=bar(3,9,4),buy=bar(6)
const names=a=>scan(a).signals.map(s=>s.name)
test('pivot offset, EQ, bullish body break and one-shot crossing',()=>{
 const a=[...start,bull,buy,bar(6,12,8),buy]
 assert.deepEqual(scan(a).marks[0],{i:2,name:'OLP',above:false})
 assert.equal(scan(a).eq,9.5)
 assert.deepEqual(names(a),['Bull TBS','M1 BUY'])
 assert.deepEqual(names(a.map(([t,o,h,l,c])=>[t,-o,-l,-h,-c])),['Bear TBS','M1 SELL'])
})
test('strict close, pivot confirmation, inclusive bar distances',()=>{
 assert.equal(scan(start.slice(0,4)).marks.length,0)
 assert.deepEqual(names([...start,bar(3,9,5)]),[])
 assert.equal(scan([...start,bull],{minInside:3}).signals.length,0)
 const a=[...start,...Array(4).fill(bar(6))]
 assert.deepEqual(names([...a,bull]),['Bull TBS'])
 assert.deepEqual(names([...a,bar(6),bull]),[])
})
test('replacement trigger requires a strict cross and plots are independent',()=>{
 const a=[...start,bull,bar(2,11,3),bar(6,12,11),bar(6,13,12)]
 assert.deepEqual(scan(a,{swings:false,tbs:false}).signals.map(s=>s.i),[5,6,8])
})
test('forming candle cannot confirm pivots, TBS or Model 1 on either side',()=>{
 for(const sign of [1,-1]){
  const bars=[...start,bull,buy].map(([t,o,h,l,c])=>sign===1?[t,o,h,l,c]:[t,-o,-l,-h,-c])
  for(const n of [5,6,7]){
   const visible=bars.slice(0,n)
   const live=scan(visible,{},n-1)
   const closed=scan(visible)
   assert.deepEqual(live.marks,scan(visible.slice(0,-1)).marks)
   assert.equal(live.eq,closed.eq)
   assert.ok(closed.marks.length>live.marks.length)
  }
 }
})
