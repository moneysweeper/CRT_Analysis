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

const main=[bar(-8*hour,4*hour,11,16,8,10),bar(-4*hour,4*hour,10,15,9,11)]
const peer=[main[0],bar(-4*hour,4*hour,10,17,10,12)]
const five=hour/12
const entry=[
 ...Array.from({length:12},(_,i)=>bar((i-12)*five,five,11,13,10,11)),
 bar(0,five,11,12.5,10,12),
 bar(five,five,12,14,12,13.5),
 bar(2*five,five,13.5,13.8,11,11.5),
 bar(3*five,five,11.5,12,10,10.5)
]
test('4h relative weakness + 1h sweep + 5m close below impulse open',()=>{
 const hits=scan.scanSmt(main,peer,entry).signals
 assert.equal(hits.length,1)
 const s=hits[0]
 assert.deepEqual([s.long,s.level,s.boundary,s.stop,s.price,s.target,s.time],[false,11,13,14,10.5,3.5,4*five])
 const mirrored=scan.scanSmt(main.map(mirror),peer.map(mirror),entry.map(mirror)).signals
 assert.equal(mirrored.length,1)
 assert.equal(mirrored[0].long,true)
 assert.equal(mirrored[0].target,26.5)
})
test('SMT needs aligned closes, one divergence, complete previous hour and CISD close',()=>{
 const run=(p,b)=>scan.scanSmt(main,p,b).signals.length
 assert.equal(run(peer,entry.slice(0,-1)),0)
 assert.equal(run(peer,entry.slice(1)),0)
 assert.equal(run(main,entry),0)
 assert.equal(run(peer.slice(1),entry),0)
 assert.equal(run([peer[0],peer[1].with(3,7)],entry),0)
 assert.equal(run(peer,entry.with(-1,entry.at(-1).with(4,11))),0)
 assert.equal(run(peer,entry.map(r=>r.with(2,Math.min(r[2],13)))),0)
})
