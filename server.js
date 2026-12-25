const http=require('node:http')
const fs=require('node:fs/promises')
const assets=new Set('index.html calculator.html style.css app.js ict.js liquidity.js order-block.js sessions.js snapshot.js'.split(' '))
const types={html:'text/html',css:'text/css',js:'text/javascript'}

http.createServer(async(req,res)=>{
 try{
  const {pathname}=new URL(req.url,'http://localhost')
  if(pathname==='/health')return res.end('ok')
  const file=pathname==='/'?'index.html':pathname.slice(1)
  if(!assets.has(file))return res.writeHead(404).end()
  const body=await fs.readFile(__dirname+'/'+file)
  res.setHeader('Content-Type',types[file.split('.').pop()]+'; charset=utf-8')
  res.end(body)
 }catch{res.writeHead(500).end()}
}).listen(Number(process.env.PORT)||3000,'0.0.0.0')
