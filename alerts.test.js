const test=require('node:test')
const assert=require('node:assert/strict')
const dispatcher=require('./server')
const scan=require('./ict')
const confirmed=require('./alerts')
const end=Date.UTC(2026,0,1)
const rows=[[9,6,8],[12,8,10],[10,7,9],[13,9,11],[10,5,6],[9,4,5],[10,6,9],[8,5,6],[5,2,3]]
function bars(rows,step){
 return rows.map(([h,l,c],i)=>{
  const t=end-(rows.length-i)*step
  return [t,c,h,l,c,1,t+step-1]
 })
}
for(const [period,step] of [['30m',1800000],['1h',3600000]]){
 for(const long of [false,true])test(period+(long?' long':' short'),async()=>{
  const data=bars(long?rows.map(([h,l,c])=>[20-l,20-h,20-c]):rows,step)
  const messages=[]
  const post=dispatcher(async()=>data,async text=>messages.push(text),()=>end+10)
  await Promise.all([1,2,3].map(()=>post('BTC',period,end)))
  assert.equal(messages.length,1)
  assert.match(messages[0],long?/롱 · FVG 반등 대기/:/숏 · FVG 반락 대기/)
  assert.equal(confirmed(scan(data).pending,data,period,end+step).length,0)
 })
}
test('reject other periods and stale requests before market access',async()=>{
 const post=dispatcher(null,null,()=>end)
 for(const p of ['1m','3m','5m','15m','4h','1d'])assert.equal(await post('BTC',p,end),400)
 assert.equal(await post('BTC','1h',end-3600000),400)
})
test('no notification before confirmation, on an old gap or at entry',async()=>{
 for(const input of [rows.slice(0,-1),rows.concat([[4,3,4]]),rows.concat([[5.5,3,4]])]){
  const post=dispatcher(async()=>bars(input,1800000),null,()=>end)
  assert.equal(await post('SOL','30m',end),204)
 }
})
test('chart requires visible checked ICT and ignores repeated redraws',async()=>{
 const vm=require('node:vm'),fs=require('node:fs')
 const requests=[],box={checked:false}
 const ctx=vm.createContext({URLSearchParams,AbortSignal,document:{hidden:false},$:()=>box,
  display:'30m',coin:'ADA',Date:{now:()=>end},draw:()=>{},fetch:async url=>{
   requests.push(url)
   return {status:200,headers:{get:()=>'application/json'}}
  }})
 vm.runInContext(fs.readFileSync('alerts.js','utf8')+'\n'+fs.readFileSync('ict.js','utf8'),ctx)
 const data=bars(rows,1800000)
 const render=past=>ctx.ictAlert(scan(data).pending,data,past)
 render(false)
 box.checked=true
 render(true)
 ctx.document.hidden=true
 render(false)
 ctx.document.hidden=false
 ctx.display='15m'
 render(false)
 assert.equal(requests.length,0)
 ctx.display='30m'
 render(false)
 render(false)
 assert.equal(requests.length,1)
 assert.match(requests[0],/coin=ADA&period=30m/)
})
