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
