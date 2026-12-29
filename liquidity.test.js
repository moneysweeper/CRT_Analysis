const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8')
const {liquidity,history15}=vm.runInNewContext(read('snapshot.js')+'\n'+read('liquidity.js')+'\n;({liquidity,history15})')
let gaps=0,shifts=0,targets=0
for(const bars of Object.values(history15)){
 const o=liquidity.overlay({bars,past:true},80)
 const live=liquidity.overlay({bars},80)
 assert.equal(live.bars.length,bars.length-1)
 assert.equal("marks" in live,false)
 assert.ok(o.events.length<=5&&o.shifts.length<=4&&o.targets.length<=2)
 assert.ok(o.levels.every(Number.isFinite))
 for(const z of o.events){
  assert.ok(z.flip>=o.start)
  assert.ok(z.d>0?bars[z.flip][4]>z.hi:bars[z.flip][4]<z.lo)
 }
 for(const s of o.shifts)assert.ok(s.i>=o.start&&s.d*(bars[s.i][4]-s.v)>0)
 gaps+=o.events.length
 shifts+=o.shifts.length
 targets+=o.targets.length
}
assert.ok(gaps&&shifts&&targets)

// The wick passes the opening level at index 2 but only bar 3 closes through it.
for(const d of [1,-1]){
 const bars=[[12,13,9,10],[10,11,7,8],[8,13,7,11],[11,17,10,16],[15,18,14,17]]
  .map(([o,h,l,c],i)=>[i*1000,d*o,d>0?h:-l,d>0?l:-h,d*c,10,i*1000+999])
 const run=(count,closed=false)=>liquidity.overlay({bars:bars.slice(0,count),closed},count).shifts
 assert.equal(run(4).length,0)
 const confirmed=run(4,true).at(-1)
 assert.equal(confirmed.d,d)
 assert.equal(confirmed.v,12*d)
 assert.equal(confirmed.i,3)
 assert.equal(confirmed.nextOpen,undefined)
 const next=run(5).at(-1)
 assert.equal(next.nextOpen,15*d)
 assert.equal(next.high,false)
 assert.deepEqual(next.checks,confirmed.checks)
}
const sample=[[11,12,10,11],[11,12,9,10],[10,11,8,9],[9,10,6,9],
 [9,11,8,10],[10,12,9,11],[11,13,10,12],[12,12,8,9],[9,10,5,7],[7,18,7,17]]
 .map(([o,h,l,c],i)=>[i*1000,o,h,l,c,1,i*1000+999])
const ctxShift=base=>liquidity.overlay({bars:sample,closed:true},10,base).shifts.at(-1)
const earlier=[0,7,14,5,12,1,6999]
assert.equal(ctxShift([earlier]).swept,true)
assert.equal(ctxShift([earlier]).checks[2][1],true)
assert.equal(ctxShift([earlier]).checks[3][1],true)
assert.equal(ctxShift([[...earlier.slice(0,6),9999]]).checks[3][1],null)
const withTarget=sample.map((row,i)=>i===3?[row[0],9,25,6,9,1,row[6]]:row)
const strongShift=liquidity.overlay({bars:withTarget,closed:true},10,[earlier]).shifts.at(-1)
assert.equal(strongShift.target,25)
assert.equal(strongShift.high,true)
assert.equal(ctxShift([earlier]).high,false)
