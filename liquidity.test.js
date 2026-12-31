const test=require('node:test')
const assert=require('node:assert/strict')
const {analyze,status}=require('./liquidity')
const upper=[[15,12,14],[14,10,12],[16,12,15],[20,16,18],[18,14,15],[24,15,22],[23,15,20]]
 .map(([h,l,c],i)=>[i*10,l,h,l,c])
const initial=[[40,15,16,14,15],[50,15,19,15,19],[51,19,24,18,22],
 [60,22,23,21,22],[61,22,23,20,21],[62,21,23,21,22]]
const support=[63,17,22,16.5,19],flip=[63,21,22,15,15]
const run=(extra=[],opts={},base=upper)=>analyze(initial.concat(extra),base,1,{n:1,k:1,...opts})
test('BOS waits for next HTF interval, checks retracement and keeps breakout peak',()=>{
 const r=run([support])
 assert.equal(r[2].phase,0)
 assert.deepEqual(r[3].alerts,['BOS'])
 assert.match(r[5].above,/IDM 형성/)
 assert.deepEqual(r[6].values,[20,20,24,14,19,18,16])
 assert.deepEqual(r[6].alerts,['CTR 확정','FVG 접촉','상승 반응'])
 assert.equal(r[6].bias,1)
 assert.match(run([],{depth:61})[3].above,/조건 미달/)
 assert.equal(run([],{},upper.slice(0,6)).at(-1).phase,0)
 assert.deepEqual(run([support],{},upper.with(6,[60,1,999,0,999])),r)
})
test('IFVG survives removal from inventory and retests only on later bar',()=>{
 const r=run([flip,[64,17,18,15,16]])
 assert.deepEqual(r[6].alerts,['CTR 확정','FVG 접촉','IFVG 전환'])
 assert.equal(r[6].phase,4)
 assert.deepEqual(r[7].alerts,['하락 반응'])
 assert.equal(r[7].bias,-1)
 assert.equal(r[7].inverse,true)
 const invalid=run([flip,[64,16,20,15,19]]).at(-1)
 assert.equal(invalid.phase,6)
 assert.equal(invalid.values[5],null)
 assert.match(status(invalid),/무효/)
 assert.equal(run([flip],{buffer:1}).at(-1).phase,3)
})
test('gap size, midpoint, label toggle and range termination',()=>{
 const shallow=[63,18,21,17.5,19]
 assert.equal(run([shallow]).at(-1).phase,3)
 assert.equal(run([shallow],{midTest:false,marks:false}).at(-1).below,'')
 assert.equal(run([shallow],{midTest:false}).at(-1).bias,1)
 assert.equal(run([support],{gapTicks:3}).at(-1).phase,2)
 for(const [high,low,reason] of [[24,15,'BSL'],[23,14,'SSL'],[24,14,'양쪽']]){
  const last=run([support,[64,19,high,low,20]]).at(-1)
  assert.match(last.above,new RegExp(reason))
  assert.deepEqual(last.alerts,['범위 종료'])
  assert.equal(last.phase,0)
 }
 assert.equal(run(Array.from({length:18},(_,i)=>[63+i,22,23,21,22]),{expiry:20}).at(-1).above,'기간 만료')
})
