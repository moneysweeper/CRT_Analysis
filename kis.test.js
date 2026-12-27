const test=require('node:test')
const assert=require('node:assert/strict')
const kis=require('./kis')
test('KIS paginates in 120-minute pages and includes the closing auction once',async()=>{
 for(const code of ['005930','066570']){
  let calls=0
  const {hours,halves,last}=await kis.hourly(code,'20260105',async(symbol,daily,q)=>{
   calls++
   assert.equal(symbol,code)
   assert.equal(daily,false)
   const s=q.FID_INPUT_HOUR_1,end=Number(s.slice(0,2))*60+Number(s.slice(2,4))
   return Array.from({length:120},(_,i)=>{
    const t=end-i
    return {stck_bsop_date:q.FID_INPUT_DATE_1,stck_cntg_hour:String(Math.floor(t/60)*100+t%60).padStart(4,'0')+'00',
     stck_oprc:t,stck_hgpr:t+1,stck_lwpr:t-1,stck_prpr:t,cntg_vol:2}
   })
  })
  assert.equal(calls,4)
  assert.equal(last,930)
  assert.equal(hours.size,7)
  assert.equal(halves.size,13)
  assert.deepEqual(halves.get(0),[540,570,539,569,60])
  assert.deepEqual(halves.get(12),[900,931,899,930,62])
  assert.equal(kis.closedHalves(0,{halves,last},1800000-1).length,0)
  assert.equal(kis.closedHalves(0,{halves,last},1800000).length,1)
  assert.equal(kis.closedHalves(0,{halves,last},86400000).length,13)
  assert.deepEqual(hours.get(0),[540,600,539,599,120])
  assert.deepEqual(hours.get(6),[900,931,899,930,62])
 }
})
test('KIS restricts symbols and rejects missing price history',async()=>{
 let status
 await kis.respond('OTHER',{writeHead(code){status=code},end(){}})
 assert.equal(status,404)
 await assert.rejects(kis.hourly('005930','20260105',async()=>[]))
})
test('chart catalog includes KOSPI and KOSDAQ with matching exchange suffixes',()=>{
 const symbols=require('./krx-list')
 for(const code of ['005930.KS','066570.KS','000660.KS','247540.KQ'])assert(symbols.has(code))
 assert(!symbols.has('000660.KQ'))
 assert(!symbols.has('247540.KS'))
})
