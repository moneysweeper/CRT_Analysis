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
