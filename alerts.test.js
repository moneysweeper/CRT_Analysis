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
for(const [period,step] of [['30m',1800000],['1h',3600000],['4h',14400000]]){
 for(const long of [false,true])test(period+(long?' long':' short'),async()=>{
  const data=bars(long?rows.map(([h,l,c])=>[20-l,20-h,20-c]):rows,step)
  const messages=[]
  const post=dispatcher(async()=>data,async text=>messages.push(text),()=>end+10)
  await Promise.all([1,2,3].map(()=>post('BTC',period,end)))
  assert.equal(messages.length,1)
  if(period==='4h')assert.match(messages[0],/4시간봉/)
  assert.equal(messages[0].split('\n')[0],'[CRT_Analysis]')
  assert.match(messages[0],long?/롱 · FVG 반등 대기/:/숏 · FVG 반락 대기/)
  assert.equal(confirmed(scan(data).pending,data,period,end+step).length,0)
 })
}
test('reject other periods and stale requests before market access',async()=>{
 const post=dispatcher(null,null,()=>end)
 for(const p of ['1m','3m','5m','15m','1d','1w'])assert.equal(await post('BTC',p,end),400)
 assert.equal(await post('BTC','1h',end-3600000),400)
})
test('no notification before confirmation, on an old gap or at entry',async()=>{
 for(const input of [rows.slice(0,-1),rows.concat([[4,3,4]]),rows.concat([[5.5,3,4]])]){
  const post=dispatcher(async()=>bars(input,1800000),null,()=>end)
  assert.equal(await post('SOL','30m',end),204)
 }
})
function blockRows(up){
 const flat=[11,9,10]
 return [[11,5,10],...Array(10).fill(flat),[15,9,10],...Array(10).fill(flat),up?[17,9,16]:[11,3,4]]
}
for(const [period,step] of [['30m',1800000],['1h',3600000],['4h',14400000]]){
 for(const up of [true,false])test(period+' confirmed OB '+(up?'bull':'bear'),async()=>{
  const data=bars(blockRows(up),step)
  const messages=[]
  const post=dispatcher(async()=>data,async text=>messages.push(text),()=>end)
  if(period==='1h')await post('ETH',period,end,'ict')
  await Promise.all([1,2,3].map(()=>post('ETH',period,end,'ob')))
  assert.equal(messages.length,1)
  const [header,...lines]=messages[0].split('\n')
  assert.equal(header,'[CRT_Analysis]')
  assert.equal(lines[1],'ETH/USDT · '+(period==='30m'?'30분봉':period==='1h'?'1시간봉':'4시간봉'))
  assert.match(lines[2],/^구간 .+ ~ .+ USDT$/)
  assert.equal(lines[3],'확정 2026-01-01 09:00 KST')
  assert.equal(lines[4],'https://crt-analysis.onrender.com')
  assert.match(messages[0],up?/상승 오더블록/:/하락 오더블록/)
  assert.match(messages[0],period==='30m'?/30분봉/:period==='1h'?/1시간봉/:/4시간봉/)
 })
}
test('reject other OB intervals, old blocks and intrabar wicks',async()=>{
 const post=dispatcher(null,null,()=>end)
 for(const period of ['1m','3m','5m','15m','1d','1w'])
  assert.equal(await post('BTC',period,end,'ob'),400)
 for(const rows of [blockRows(true).concat([[17,14,16]]),blockRows(true).with(-1,[17,9,10])]){
  const dispatch=dispatcher(async()=>bars(rows,3600000),null,()=>end)
  assert.equal(await dispatch('BTC','1h',end,'ob'),204)
 }
})
test('only the five dashboard symbols can trigger either alert',async()=>{
 const post=dispatcher(async()=>bars([[10,8,9]],14400000),async()=>{},()=>end)
 for(const kind of ['ict','ob']){
  for(const symbol of ['BTC','ETH','SOL','ADA','NEAR'])
   assert.equal(await post(symbol,'4h',end,kind),204)
  assert.equal(await post('OTHER','4h',end,kind),400)
 }
})

test('server scans only due closes for all five symbols without a browser',async()=>{
 for(const [offset,count] of [[0,15],[1800000,5],[3600000,10],[14400000,15]]){
  let now=end+offset
  const calls=[],messages=[]
  const tick=dispatcher.monitor(async(symbol,period)=>{
   calls.push(symbol+period)
   const step=confirmed.alertStep('ict',period)
   return bars(rows,step).map(b=>{
    b[0]+=offset;b[6]+=offset;return b
   })
  },async msg=>messages.push(msg),()=>now)
  await tick()
  assert.equal(calls.length,0)
  now+=6000
  await Promise.all([tick(),tick()])
  await tick()
  assert.equal(calls.length,count)
  assert.equal(new Set(calls).size,count)
  assert.equal(messages.length,count)
 }
})
test('failure retries only the failed symbol',async()=>{
 let now=end+1806000,reads=0
 const tick=dispatcher.monitor(async()=>{
  if(++reads===1)throw Error()
  return [[0,1,1,1,1,0,end+1799999]]
 },()=>{},()=>now)
 await tick()
 now+=10000
 await tick()
 assert.equal(reads,6)
})
test('test message is clearly marked and sent once',async()=>{
 const out=[]
 await dispatcher.sendTest(text=>out.push(text))
 assert.equal(out.length,1)
 assert.ok(out[0].startsWith('[CRT_Analysis]\n🔔 텔레그램 연결 테스트'))
})

const pattern=[
 [11,13,10,12],[12,20,11,17],[17,18,9,10],[10,16,10,15],
 [15,17,12,14],[14,15,7,8],[8,10,7.5,9],[9,14,9,13],
 [13,15,12,14],[14,14,11,11],[11,15,10.5,14]
]
function videoBars(step,long=true){
 return pattern.map(([o,h,l,c],i)=>{
  const t=end-(pattern.length-i)*step
  return [t,...(long?[o,h,l,c]:[30-o,30-l,30-h,30-c]),1,t+step-1]
 })
}
for(const [period,step] of [['30m',1800000],['1h',3600000],['4h',14400000]]){
 for(const long of [true,false])test('weak liquidity reversal '+period+' '+long,async()=>{
  const data=videoBars(step,long),messages=[]
  const e=scan.video(data).entries.at(-1)
  assert.equal(e.long,long)
  assert.deepEqual(scan.steps(e).map(v=>v[0]),[1,4,5,8,9,10])
  assert.equal(e.target,long?17:13)
  const post=dispatcher(async()=>data,text=>messages.push(text),()=>end+6000)
  await Promise.all([post('BTC',period,end),post('BTC',period,end)])
  assert.equal(messages.length,1)
  assert.match(messages[0],long?/FVG 상승 반전/:/FVG 하락 반전/)
  assert.equal(await post('BTC','1d',end),400)
 })
}
test('touch alone, invalidated gap, consumed target or opposite body cannot signal',()=>{
 const b=videoBars(3600000)
 for(const data of [b.slice(0,-1),b.with(9,[9,14,14,8,9]),b.with(8,[8,13,18,12,14]),b.with(10,[10,15,16,11,14])])
  assert.equal(scan.video(data).entries.length,0)
})

test('OB history retains both directions after invalidation and ignores live wicks',()=>{
 const {blockHistory}=require('./order-block')
 for(const step of [1800000,3600000,14400000])for(const bull of [true,false]){
  const data=bars(blockRows(bull),step)
  assert.deepEqual(blockHistory(data,end-1),[])
  data.push([end,10,20,1,10,1,end+step-1])
  const [event]=blockHistory(data,end)
  assert.equal(event.at,end)
  assert.equal(event.bull,bull)
  assert.equal(event.invalid,false)
  assert.equal(blockHistory(data,end+step)[0].invalid,true)
 }
})
