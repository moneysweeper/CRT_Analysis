const test=require('node:test')
const assert=require('node:assert/strict')
const {calculate}=require('./bollinger')
const bars=[1,2,3,4].map(c=>[0,2,5,1,c])
test('Bollinger uses rolling SMA and population deviation',()=>{
 assert.deepEqual(calculate(bars,{period:2}),[null,...[1.5,2.5,3.5].map(middle=>({lower:middle-1,middle,upper:middle+1}))])
 assert.ok(calculate(bars).every(v=>v===null))
})
test('Bollinger source and multiplier',()=>{
 assert.deepEqual(calculate(bars,{period:3,source:'hl2'}).at(-1),{upper:3,middle:3,lower:3})
 assert.equal(calculate(bars,{period:2,multiplier:3}).at(-1).upper,5)
})
test('single-band preferences migrate and both profiles remain independent',()=>{
 const {profiles}=require('./bollinger')
 const prefs={period:12,period2:3,fill:true,fill2:false,multiplier2:3}
 assert.deepEqual(profiles(prefs).map(p=>p.period),[12])
 const both=profiles({...prefs,mode:'both'})
 assert.deepEqual(both.map(p=>p.fill),[true,false])
 assert.equal(calculate(bars,both[0]).at(-1),null)
 assert.equal(calculate(bars,both[1]).at(-1).middle,3)
 assert.deepEqual(profiles({...prefs,mode:'second'}),[both[1]])
})
test('Bollinger visibility defaults to all lines and stays independent of fill',()=>{
 const [a,b]=require('./bollinger').profiles({mode:'both',upperVisible:false,middleVisible2:false})
 assert.deepEqual([a.upperVisible,a.middleVisible,a.lowerVisible,a.fill],[false,true,true,true])
 assert.deepEqual([b.upperVisible,b.middleVisible,b.lowerVisible,b.fill],[true,false,true,false])
})
