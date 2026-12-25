const test=require('node:test')
const assert=require('node:assert/strict')
const scan=require('./crt')
const hour=3600000
const bar=(start,width,o,h,l,c)=>[start,o,h,l,c,1,start+width-1]
const higher=[[12,15,11,13],[13,16,9,12],[12,15,11,12],[12,14,10,12],[12,13,8,12]].map((p,i)=>bar((i-4)*4*hour,4*hour,...p))
function lower(count=2){
 const width=5*60000
 return [[12,13,10,12],...Array.from({length:count},(_,i)=>[12,13,11,12]),[12,12,8,9],[9,13,9,12]]
  .map((p,i)=>bar(4*hour+(i-count-3)*width,width,...p))
}
const mirror=([t,o,h,l,c,v,end])=>[t,30-o,30-l,30-h,30-c,v,end]
test('confirmed reversal, mirrored short and no early entry',()=>{
 const b=lower()
 for(const count of [2,6]){
  const signal=scan(higher,lower(count),'4h').signals[0]
  assert.equal(signal.time,4*hour)
  assert.equal(signal.target,14)
  assert.equal(signal.long,true)
 }
 assert.equal(scan(higher.map(mirror),b.map(mirror),'4h').signals[0].long,false)
 assert.equal(scan(higher,b.slice(0,-1),'4h').signals.length,0)
 assert.equal(scan(higher.slice(0,-1),b,'4h').signals.length,0)
})
test('exclude wick, both edges, weak engulf, wrong count and NY time',()=>{
 for(const n of [1,7])assert.equal(scan(higher,lower(n),'4h').signals.length,0)
 for(const [i,j,v] of [[3,4,11],[4,4,11]]){
  const b=lower();b[i][j]=v
  assert.equal(scan(higher,b,'4h').signals.length,0)
 }
 const a=structuredClone(higher);a.at(-1)[2]=16
 assert.equal(scan(a,lower(),'4h').signals.length,0)
 assert.equal(scan(higher,lower(),'1h').signals.length,0)
})
test('4h continuation requires outer close beyond C1 and untapped C2 target',()=>{
 const base=Array.from({length:10},(_,i)=>bar((i-8)*hour,hour,12,14,10,12))
 base[7]=bar(-hour,hour,12,19,11,16)
 base[9]=bar(hour,hour,12,13,8,12)
 const b=lower().map(([t,o,h,l,c])=>bar(t-2*hour,5*60000,o,h,l,c))
 const signal=scan(base,b,'1h').signals[0]
 assert.equal(signal.target,19)
 assert.equal(signal.name,'4시간 지속')
 base[7][4]=13
 assert.equal(scan(base,b,'1h').signals.length,0)
})
