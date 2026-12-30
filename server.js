const http=require('node:http')
const fs=require('node:fs/promises')
const confirmedBlocks=require('./order-block')
const scan=require('./ict')
const confirmedFvg=require('./alerts')
const assets=new Set('index.html desktop.css krx-list.js PretendardVariable.woff2 Pretendard-LICENSE.txt calculator.html oscillators.js indicator-settings.js bollinger.js supertrend.js style.css app.js crt.js ict.js liquidity.js order-block.js sessions.js snapshot.js'.split(' '))
const types={txt:"text/plain",html:'text/html',css:'text/css',js:'text/javascript'}
const kst=t=>new Date(t+32400000).toISOString().slice(0,16).replace('T',' ')+' KST'

async function market(symbol,period){
 for(const host of ['data-api.binance.vision','api.binance.com']){
  try{
   const r=await fetch('https://'+host+'/api/v3/klines?symbol='+symbol+'USDT&interval='+period+'&limit=310',{signal:AbortSignal.timeout(6000)})
   if(!r.ok)continue
   const rows=await r.json()
   if(rows.length>=25 && rows.at(-1)[6]>=Date.now())return rows.slice(0,-1).map(r=>r.slice(0,7).map(Number))
  }catch{}
 }
 throw Error('market')
}
const header='[CRT_Analysis]\n'
const sendTest=(send=telegram)=>send(header+'🔔 텔레그램 연결 테스트\n실제 매매 신호가 아닙니다.\nhttps://crt-analysis.onrender.com')
async function telegram(text){
 const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
  method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
  body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})
 })
 if(!r.ok||!(await r.json()).ok)throw Error('telegram')
}
const symbols=['BTC','ETH','SOL','ADA','NEAR']
const obSymbols=[...new Set([...symbols,...(process.env.OB_CRYPTO_SYMBOLS||'').toUpperCase().split(',').map(s=>s.trim()).filter(s=>/^[A-Z0-9]{1,20}$/.test(s)).slice(0,3)])]
function dispatcher(read,send,now=Date.now){
 const jobs=new Map()
 return async (symbol,period,end,kind="ict")=>{
  const step=confirmedFvg.alertStep(kind,period)
  const frameLabel={'30m':'30분봉','1h':'1시간봉','4h':'4시간봉'}[period]
  if(!(kind==='ob'?obSymbols:symbols).includes(symbol)||!step||end!==Math.floor(now()/step)*step)return 400
  const key=[kind,symbol,period,end].join('/')
  for(const [id,item] of jobs)if(item.until<=now())jobs.delete(id)
  if(jobs.has(key))return jobs.get(key).result
  const item={until:end+step}
  jobs.set(key,item)
  item.result=(async()=>{
   try{
    const input=await read(symbol,period)
    const bars=kind==='ob'?input:input.slice(-299)
    if(bars.at(-1)?.[6]+1!==end)throw Error('stale')
    if(kind==='ob'){
     const blocks=confirmedBlocks.blockHistory(bars,now()).filter(z=>z.at===end)
     if(!blocks.length)return 204
     const price=v=>v.toLocaleString('en-US',{maximumFractionDigits:8})
     const lines=blocks.map(z=>[
      (z.bull?'🟢 상승':'🔴 하락')+' 오더블록 확정',
      symbol+'/USDT · '+frameLabel,
      '구간 '+price(z.lo)+' ~ '+price(z.hi)+' USDT',
      '확정 '+kst(end),
      'https://crt-analysis.onrender.com'
     ].join('\n'))
     await send(header+lines.join('\n\n'))
     return 200
    }
    const original=scan(bars),video=scan.video(bars)
    const last=bars.at(-1)
    const turns=video.entries.concat(original.entries).filter(e=>
     e.i===bars.length-1 && (e.long?last[4]>last[1]:last[4]<last[1]))
    if(turns.length){
     const e=turns[0]
     const lines=[e.long?'🟢 롱 · FVG 상승 반전':'🔴 숏 · FVG 하락 반전',
      symbol+'/USDT · '+frameLabel,e.weak?'ICT 약한 유동성 · ⑥ 반전 확정':'ICT 구조 전환 · 6단계 확정',
      'FVG '+e.gap.lower+' ~ '+e.gap.upper+' USDT','확정 종가 '+e.price+' USDT']
     if(e.target!=null)lines.push('목표 '+e.target+' USDT')
     lines.push(kst(end),'https://crt-analysis.onrender.com')
     await send(header+lines.join('\n'))
     return 200
    }
    const signals=confirmedFvg(original.pending,bars,period,now())
    if(!signals.length)return 204
    const lines=signals.map(s=>(s.long?'🟢 롱 · FVG 반등 대기':'🔴 숏 · FVG 반락 대기')+'\nFVG '+s.gap.lower+' ~ '+s.gap.upper+' USDT')
    await send(header+['ICT 5단계 확정 · '+symbol+'/USDT · '+frameLabel,...lines,kst(end),'6단계 진입 전'].join('\n'))
    return 200
   }catch{
    item.until=now()+30000
    return 502
   }
  })()
  return item.result
 }
}
// Run once per Binance close. A short grace window covers delayed data and retries.
function monitor(read,send,now=Date.now){
 const completed=new Set()
 let running=false,lastEnd
 const prices=new Map()
 const dispatch=dispatcher((symbol,period)=>prices.get(symbol+period),send,now)
 return async function tick(){
  const t=now(),end=Math.floor(t/1800000)*1800000
  if(running||t-end<5000||t-end>=600000)return
  running=true
  try{
   if(lastEnd!==end){
    completed.clear()
    lastEnd=end
   }
   for(const period of ['30m','1h','4h']){
    const kinds=['ict','ob'].filter(kind=>{
     const step=confirmedFvg.alertStep(kind,period)
     return step && end%step===0
    })
    if(!kinds.length)continue
    await Promise.all(obSymbols.map(async symbol=>{
     const key=symbol+period
     if(completed.has(key))return
     try{
      const bars=await read(symbol,period)
      if(bars.at(-1)?.[6]+1!==end)throw Error('stale')
      prices.set(key,bars)
      const results=await Promise.all(kinds.filter(kind=>kind==='ob'||symbols.includes(symbol)).map(kind=>dispatch(symbol,period,end,kind)))
      if(results.every(status=>status===200||status===204))completed.add(key)
      else console.warn('Alert retry',key,results)
     }catch{
      console.warn('Market retry',key)
     }finally{prices.delete(key)}
    }))
   }
  }finally{running=false}
 }
}
const testMode=process.argv[2]==='--test-telegram'
if(require.main===module&&testMode){
 if(!process.env.TELEGRAM_BOT_TOKEN||!process.env.TELEGRAM_CHAT_ID){
  console.error('Missing Telegram credentials')
  process.exitCode=1
 }else sendTest().then(()=>console.log('Telegram test accepted')).catch(()=>{
  console.error('Telegram test failed')
  process.exitCode=1
 })
}
if(require.main===module&&!testMode){
 if(process.env.TELEGRAM_BOT_TOKEN&&process.env.TELEGRAM_CHAT_ID){
  const tick=monitor(market,telegram)
  const stocks=require("./stocks").stockMonitor(telegram)
  const pollStocks=()=>stocks().catch(()=>console.warn("Stock scan failed"))
  pollStocks()
  setInterval(pollStocks,120000)
  const run=()=>tick().catch(()=>console.error('Alert scan failed'))
  run()
  setInterval(run,10000)
  console.log('Binance close monitoring enabled')
 }else console.warn('Telegram disabled: missing credentials')
}
if(require.main===module&&!testMode)http.createServer(async(req,res)=>{
 const finish=(code,body='')=>{res.statusCode=code;res.end(body)}
 try{
  const {pathname}=new URL(req.url,'http://localhost')
  if(pathname==='/kis'||pathname.startsWith('/kis/stocks/')){
   const kis=require('./kis')
   res.setHeader('Cache-Control','private, no-store')
   if(!kis.configured())return finish(503,'KIS configuration required')
   if(pathname!=='/kis')return kis.respond(pathname.slice('/kis/stocks/'.length),res)
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return finish(200,await fs.readFile(__dirname+'/index.html'))
  }
  if(pathname.startsWith('/api/half/'))return require('./kis').halfResponse(pathname.slice(10),res)
  if(pathname.startsWith('/api/stocks/'))return require('./stocks').chartResponse(pathname.slice(12),res)
  if(pathname==='/health'){res.setHeader('X-Stock-Alerts','KRX-OB');return finish(200,'ok')}
  const file=pathname==='/'?'index.html':pathname.slice(1)
  if(!assets.has(file))return finish(404)
  if(file.endsWith(".woff2")){
   res.setHeader("Content-Type","font/woff2")
   res.setHeader("Cache-Control","public, max-age=604800")
   return res.end(await fs.readFile(__dirname+"/"+file))
  }
  res.setHeader('Content-Type',types[file.split('.').pop()]+'; charset=utf-8')
  finish(200,await fs.readFile(__dirname+'/'+file))
 }catch{finish(500)}
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
module.exports=dispatcher
module.exports.monitor=monitor
module.exports.sendTest=sendTest
