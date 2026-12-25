const assert=require('node:assert/strict')
const {aggregate}=require('./stocks')
const day=86400000,min=60000
const start=Date.UTC(2026,0,2)
const ticks=[0,5,235,240,385,3*1440,3*1440+5].map(i=>start+i*min)
const prices=[100,110,115,120,118,130,131]
const data={timestamp:ticks.map(t=>t/1000),meta:{regularMarketTime:ticks.at(-1)/1000},
 indicators:{quote:[{open:prices,close:prices,high:prices,low:prices,volume:prices.map(()=>10)}]}}
const chart=aggregate(data,'4h',start+3*day+6*min)
assert.deepEqual(chart.bars[0],[start,100,115,100,115,30,start+240*min-1])
assert.equal(chart.bars[1][6],start+390*min-1)
assert.equal(chart.bars[2][0],start+3*day)
assert.equal(chart.closed,false)
data.meta.regularMarketTime=(start+3*day+390*min)/1000
assert.equal(aggregate(data,'4h',start+4*day).closed,true)
assert.equal(aggregate(data,'3m',start+4*day).bars[1][0],start+3*min)
