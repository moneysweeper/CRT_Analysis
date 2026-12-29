const test=require('node:test')
const assert=require('node:assert/strict')
const {calculate}=require('./supertrend')
const bars=[10,11,14,15,9,8,16].map((p,i)=>[i,p,p+1,p-1,p])
test('Wilder ATR, SMA of tr and first valid values',()=>{
 const w=calculate(bars,{period:2})
 assert.equal(w[0],null)
 assert.equal(w[1].atr,2)
 assert.equal(w[2].atr,3)
 assert.equal(w[3].atr,2.5)
 const sma=calculate(bars,{period:2,wilder:false})
 assert.equal(sma[1],null)
 assert.equal(sma[3].atr,3)
 assert.ok(calculate(bars).every(p=>p===null))
})
test('prior trailing bands drive reversals, equality does not flip',()=>{
 const out=calculate(bars,{period:2,multiplier:1})
 assert.deepEqual(out.map(p=>p?.trend),[undefined,1,1,1,-1,-1,1])
 assert.deepEqual(out.map(p=>p?.flip),[undefined,false,false,false,true,false,true])
 assert.equal(out[4].value,13.75)
 const equal=calculate([[0,1,2,0,1],[1,1,1,0,0]],{period:1,multiplier:.5})
 assert.equal(equal[1].trend,1)
})
test('price sources and OHLC4 fill anchor',()=>{
 const row=[[0,5,10,2,7]]
 for(const [source,value] of Object.entries({hl2:6,open:5,high:10,low:2,close:7,hlc3:19/3,ohlc4:6})){
  const [p]=calculate(row,{period:1,multiplier:1,source})
  assert.equal(p.value,value-8)
  assert.equal(p.mid,6)
 }
})
test('dual bands trail independently and share ATR inputs',()=>{
 const {pair}=require('./supertrend')
 const [fast,slow]=pair(bars,{period:2})
 assert.deepEqual([fast.style.multiplier,slow.style.multiplier],[2,4])
 assert.equal(fast.points[4].trend,-1)
 assert.equal(slow.points[4].trend,1)
 assert.deepEqual(fast.points.map(p=>p?.atr),slow.points.map(p=>p?.atr))
 const [,custom]=pair(bars,{period:2,multiplier2:5,downWidth2:6,upStyle2:'dot',upColor:'#ffdd11'})
 assert.deepEqual(custom.points,calculate(bars,{period:2,multiplier:5}))
 assert.deepEqual([custom.style.downWidth,custom.style.upStyle,custom.style.upColor],[6,'dot','#ffdd11'])
})
test('both bands share direction colors even with old secondary preferences',()=>{
 const lines=require('./supertrend').pair(bars,{upColor:'#ff0000',downColor:'#0000ff',upColor2:'#ffffff',downColor2:'#000000'})
 for(const {style} of lines){
  assert.equal(style.upColor,'#ff0000')
  assert.equal(style.downColor,'#0000ff')
 }
})
