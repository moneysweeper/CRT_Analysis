// Run with Node before a static build. Never store credentials or send alerts.
const {stock,symbols}=require('./stocks')
const fs=require('node:fs/promises')
async function build(){
 for(const name of Object.keys(symbols)){
  const data={}
  for(const period of ['1d','1h','4h','5m','15m','30m','1m','3m']){
   const quote=await stock(name,period)
   if(!Number.isFinite(quote.asOf)||!quote.price)throw Error('Missing quote')
   data[period]=quote
   console.log(name,period,quote.bars.length,new Date(quote.asOf).toISOString())
  }
  await fs.writeFile(symbols[name]+'.json',JSON.stringify(data))
 }
}
build().catch(err=>{console.error(err);process.exitCode=1})
