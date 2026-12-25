const assert=require('node:assert/strict')
const scan=require('./ict')
const bars=[[9,6,8],[12,8,10],[10,7,9],[13,9,11],[10,5,6],[9,4,5],[10,6,9],[8,5,6],[5,2,3],[5.5,3,4]]
const run=rows=>scan(rows.map(([h,l,c],i)=>[i,c,h,l,c]))
for(let i=1;i<bars.length;i++)assert.equal(run(bars.slice(0,i)).entries.length,0)
assert.equal(run(bars).entries.length,1)
assert.equal(run(bars.slice(0,-1).concat([[7,3,6.5],bars.at(-1)])).entries.length,0)
assert.equal(run(bars.with(3,[13,9,12.5])).entries.length,0)
assert.equal(run(bars.with(9,[4,3,4])).entries.length,0)
