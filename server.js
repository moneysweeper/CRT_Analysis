const http=require('node:http')
const fs=require('node:fs/promises')
const confirmedBlocks=require('./order-block')
const {symbols,stock}=require('./stocks')
const scan=require('./ict')
const confirmedFvg=require('./alerts')
const assets=new Set('index.html calculator.html style.css app.js ict.js alerts.js liquidity.js order-block.js sessions.js snapshot.js 005930.KS.json 066570.KS.json'.split(' '))
const types={json:'application/json',html:'text/html',css:'text/css',js:'text/javascript'}
const kst=t=>new Date(t+32400000).toISOString().slice(0,16).replace('T',' ')+' KST'

async function market(symbol,period){
 for(const host of ['data-api.binance.vision','api.binance.com']){
  try{
   const r=await fetch('https://'+host+'/api/v3/klines?symbol='+symbol+'USDT&interval='+period+'&limit=300',{signal:AbortSignal.timeout(6000)})
   if(!r.ok)continue
   const rows=await r.json()
   if(rows.length===300 && rows.at(-1)[6]>=Date.now())return rows.slice(0,-1).map(r=>r.slice(0,7).map(Number))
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
function dispatcher(read,send,now=Date.now,readStock=stock){
 const jobs=new Map()
 return async (symbol,period,end,kind="ict")=>{
  const step=confirmedFvg.alertStep(kind,period)
  const frameLabel={'30m':'30분봉','1h':'1시간봉','4h':'4시간봉','1d':'일봉'}[period]
  const equity=Object.hasOwn(symbols,symbol)
  if(!step)return 400
  if(equity){
   if(!confirmedFvg.stockWindow(end,step,now(),end))return 400
  }else if(!['BTC','ETH','SOL','ADA','NEAR'].includes(symbol)||end!==Math.floor(now()/step)*step)return 400
  const title=equity?symbol+' ('+symbols[symbol].slice(0,6)+')':symbol+'/USDT'
  const range=(low,high)=>equity?low.toLocaleString('ko-KR')+' ~ '+high.toLocaleString('ko-KR')+'원':low+' ~ '+high+' USDT'
  const key=[kind,symbol,period,end].join('/')
  for(const [id,item] of jobs)if(item.until<=now())jobs.delete(id)
  if(jobs.has(key))return jobs.get(key).result
  const item={until:end+step+(equity?1800000:0)}
  jobs.set(key,item)
  item.result=(async()=>{
   try{
    const quote=equity?await readStock(symbol,period):null
    const bars=equity?(quote.closed?quote.bars:quote.bars.slice(0,-1)):await read(symbol,period)
    if(bars.at(-1)?.[6]+1!==end)throw Error('stale')
    if(kind==='ob'){
     const blocks=confirmedBlocks(bars,period,now(),quote)
     if(!blocks.length)return 204
     const lines=blocks.map(z=>(z.bullish?'🟢 상승':'🔴 하락')+' 오더블록 · '+range(z.bottom,z.top))
     await send(['오더블록 확정 · '+title+' · '+frameLabel,...lines,'확정 '+kst(end)].join('\n'))
     return 200
    }
    const signals=confirmedFvg(scan(bars).pending,bars,period,now(),quote)
    if(!signals.length)return 204
    const lines=signals.map(s=>(s.long?'🟢 롱 · FVG 반등 대기':'🔴 숏 · FVG 반락 대기')+'\nFVG '+range(s.gap.lower,s.gap.upper))
    await send(['ICT 5단계 확정 · '+title+' · '+frameLabel,...lines,kst(end),'6단계 진입 전'].join('\n'))
    return 200
   }catch{
    item.until=now()+30000
    return 502
   }
  })()
  return item.result
 }
}
const dispatch=dispatcher(market,telegram)
if(require.main===module)http.createServer(async(req,res)=>{
 const finish=(code,body='')=>{res.statusCode=code;res.end(body)}
 try{
  const {pathname,searchParams:q}=new URL(req.url,'http://localhost')
  if(pathname==='/health')return finish(200,'ok')
  if(pathname==='/api/stock'){
   res.setHeader('Content-Type','application/json')
   res.setHeader('Cache-Control','no-store')
   try{return finish(200,JSON.stringify(await stock(q.get('name'),q.get('period'))))}
   catch{return finish(502,'{}')}
  }
  if(pathname==='/api/ict'||pathname==='/api/ob'){
   res.setHeader('Content-Type','application/json')
   if(req.method!=='POST'||(pathname==='/api/ob'?req.headers['x-ob']!=='1':req.headers['x-ict']!=='5'))return finish(403)
   if(!process.env.TELEGRAM_BOT_TOKEN||!process.env.TELEGRAM_CHAT_ID)return finish(503)
   return finish(await dispatch(q.get('coin'),q.get('period'),Number(q.get('end')),pathname.slice(5)))
  }
  const file=pathname==='/'?'index.html':pathname.slice(1)
  if(!assets.has(file))return finish(404)
  res.setHeader('Content-Type',types[file.split('.').pop()]+'; charset=utf-8')
  finish(200,await fs.readFile(__dirname+'/'+file))
 }catch{finish(500)}
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
module.exports=dispatcher
