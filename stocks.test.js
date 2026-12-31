const test=require('node:test')
const assert=require('node:assert/strict')
const {bars,stockMonitor}=require('./stocks')
const hour=3600000,day=24*hour,start=Date.UTC(2026,11,24),end=start+6.5*hour
function sample(daily=false){
 const timestamp=[],quote={open:[],high:[],low:[],close:[],volume:[]}
 for(let i=22;i>=0;i--){
  for(let h=0;h<(daily?1:7);h++){
   timestamp.push((start-i*day+h*hour)/1000)
   const last=i===0&&(daily||h===6)
   quote.open.push(10)
   quote.high.push(last?17:i===11?15:11)
   quote.low.push(i===22?5:9)
   quote.close.push(last?16:10)
   quote.volume.push(100)
  }
 }
 return {timestamp,meta:{regularMarketTime:end/1000},indicators:{quote:[quote]}}
}
test('KRX session boundaries and incomplete data',()=>{
 const r=sample()
 const b=bars(r,'4h',end+60000)
 assert.deepEqual(b.slice(-2).map(x=>[x.time,x.closeTime+1,x.volume]),[[start,start+4*hour,400],[start+4*hour,end,300]])
 assert.equal(bars(r,'4h',end).at(-1).close,10)
 r.meta.regularMarketTime--
 assert.equal(bars(r,'1h',end+60000).at(-1).close,10)
 r.meta.regularMarketTime++
 r.indicators.quote[0].open[r.timestamp.length-2]=null
 assert.equal(bars(r,'4h',end+60000).at(-1).close,10)
})
test('KRX OB matches history at the closing auction, retries failed sends, includes daily',async()=>{
 const sent=[]
 let fail=true
 const run=stockMonitor(async text=>{
  if(fail){fail=false;throw Error()}
  sent.push(text)
 },async(_,period)=>{
  const step={'30m':hour/2,'1h':hour,'4h':4*hour,'1d':24*hour}[period]
  const flat=[11,9,10]
  const prices=[[11,5,10],...Array(10).fill(flat),[15,9,10],...Array(10).fill(flat),[17,9,16]]
  return prices.map(([h,l,c],i)=>[end-(23-i)*step,c,h,l,c,100,end-(22-i)*step-1])
 },()=>end+120000)
 await run();await run();await run()
 assert.equal(sent.length,8)
 for(const name of ['삼성전자','LG전자'])for(const frame of ['30분봉','1시간봉','4시간봉','일봉']){
  const hits=sent.filter(t=>t.includes(name)&&t.includes(frame))
  assert.equal(hits.length,1)
  assert.match(hits[0],/^\[CRT_Analysis\].*상승 오더블록 확정.*15:30 KST/s)
 }
})
test('weekend and delayed data do not alert',async()=>{
 let count=0
 for(const now of [end+2*day+120000,end+120000]){
  const run=stockMonitor(()=>count++,async()=>[[0,1,1,1,1,1,end-2]],()=>now)
  await run()
 }
 assert.equal(count,0)
})
test('stock charts include partial sessions without changing closed alert bars',()=>{
 const h=sample(),d=sample(true)
 h.timestamp.pop()
 h.meta.regularMarketTime=(start+5.5*hour)/1000
 const {series}=require('./stocks').stockSeries(h,d)
 assert.deepEqual(Object.keys(series),['1h','4h','1d','1w'])
 assert.equal(series['4h'].at(-1)[6],end-1)
 assert.equal(series['4h'].at(-1)[5],200)
 assert.equal(bars(h,'4h',end+60000).at(-1).closeTime,start+4*hour-1)
})
test('30m history keeps 13 KRX regular candles and excludes the next half hour',()=>{
 const r=sample()
 r.timestamp=Array.from({length:14},(_,i)=>(start+i*hour/2)/1000)
 const candles=bars(r,'30m',end+60000)
 assert.equal(candles.length,13)
 assert.equal(candles[0].closeTime,start+hour/2-1)
 assert.equal(candles.at(-1).closeTime,end-1)
})
