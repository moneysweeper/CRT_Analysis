const test=require('node:test')
const assert=require('node:assert/strict')
const flow=require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/sessions.js','utf8')+'\nsessionFlow')
test('Silver Bullet tracks US clock changes independently of British summer time',()=>{
 for(const [date,dst] of [['2026-03-07',false],['2026-03-08',true],['2026-10-31',true],['2026-11-01',false]]){
  const base=Date.parse(date)
  const bands=[]
  const ctx={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(x,y,w){bands.push([x,w])},fillText(){}}
  flow.paintSilver({ctx,edge:t=>(t-base)/60000,first:base,last:base+86399999,h:100,w:1440,line(){}})
  assert.deepEqual(bands,[480,900,1140].map(t=>[t-(dst?60:0),60]))
  assert.ok(flow.silverTimes(base).includes(dst?'23:00–00:00':'00:00–01:00'))
 }
})
