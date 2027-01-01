const http=require('node:http')
const fs=require('node:fs/promises')
const {frames,notification}=require('./alerts')
const assets=new Set('index.html desktop.css krx-list.js PretendardVariable.woff2 Pretendard-LICENSE.txt calculator.html oscillators.js indicator-settings.js bollinger.js supertrend.js style.css app.js crt.js ict.js liquidity.js order-block.js sessions.js snapshot.js'.split(' '))
const types={txt:"text/plain",html:'text/html',css:'text/css',js:'text/javascript'}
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
async function telegram(text){
 const r=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
  method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
  body:JSON.stringify({chat_id:process.env.TELEGRAM_CHAT_ID,text})
 })
 if(!r.ok||!(await r.json()).ok)throw Error('telegram')
}
const symbols=['BTC','ETH','SOL','ADA','NEAR']
const trackedSymbols=[...new Set([...symbols,...(process.env.OB_CRYPTO_SYMBOLS||'').toUpperCase().split(',').map(s=>s.trim()).filter(s=>/^[A-Z0-9]{1,20}$/.test(s)).slice(0,3)])]
function dispatcher(read,send,now=Date.now){
 const jobs=new Map()
 return async (symbol,period,end)=>{
  const step=frames.get(period)?.[0]
  if(!trackedSymbols.includes(symbol)||!step||end!==Math.floor(now()/step)*step)return 400
  const key=[symbol,period,end].join('/')
  for(const [id,item] of jobs)if(item.until<=now())jobs.delete(id)
  if(jobs.has(key))return jobs.get(key).result
  const item={until:end+step}
  jobs.set(key,item)
  item.result=(async()=>{
   try{
    const bars=await read(symbol,period)
    if(bars.at(-1)?.[6]+1!==end)throw Error('stale')
    const message=notification(bars,end,period,symbol+'/USDT')
    if(!message)return 204
    await send(message)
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
 const dispatch=dispatcher(read,send,now)
 return async function tick(){
  const t=now(),end=Math.floor(t/1800000)*1800000
  if(running||t-end<5000||t-end>=600000)return
  running=true
  try{
   if(lastEnd!==end){
    completed.clear()
    lastEnd=end
   }
   for(const [period,[step]] of frames){
    if(end%step)continue
    await Promise.all(trackedSymbols.map(async symbol=>{
     const key=symbol+period
     if(completed.has(key))return
     const status=await dispatch(symbol,period,end)
     if(status===200||status===204)completed.add(key)
    }))
   }
  }finally{running=false}
 }
}
const enabled=Boolean(process.env.TELEGRAM_BOT_TOKEN&&process.env.TELEGRAM_CHAT_ID)
if(require.main===module&&process.argv.length===2){
 if(enabled){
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
if(require.main===module&&process.argv.length===2)http.createServer(async(req,res)=>{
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
  if(pathname==='/health'){res.setHeader('X-Stock-Alerts',enabled?'KRX-OB-ICT6-SWEEP-WL6':'disabled');return finish(200,'ok')}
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
