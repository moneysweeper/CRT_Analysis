const bollinger=(()=>{
 const defaults={period:20,multiplier:2,source:'close',fill:true,
  upperColor:'#46ceff',middleColor:'#ffcf54',lowerColor:'#46ceff',
  upperWidth:1.5,middleWidth:1,lowerWidth:1.5,
  upperType:'solid',middleType:'dashed',lowerType:'solid'}
 function calculate(bars,options={}){
  const {period,multiplier,source}={...defaults,...options}
  const values=bars.map(([,open,high,low,close])=>({
   open,high,low,close,hl2:(high+low)/2,hlc3:(high+low+close)/3,ohlc4:(open+high+low+close)/4
  })[source])
  return values.map((_,i)=>{
   if(i+1<period)return null
   const start=i+1-period
   let sum=0,squared=0
   for(let j=start;j<=i;j++)sum+=values[j]
   const middle=sum/period
   for(let j=start;j<=i;j++)squared+=(values[j]-middle)**2
   const distance=multiplier*Math.sqrt(squared/period)
   return {upper:middle+distance,middle,lower:middle-distance}
  })
 }
 if(typeof document==='undefined')return {calculate}
 const {prefs,box}=indicatorSettings('bb','crt.bollinger.v1',defaults)
 let cachedBars,signature,values
 function prepare(bars,n,scaled){
  const key=[prefs.period,prefs.multiplier,prefs.source].join('/')
  if(bars!==cachedBars||signature!==key){
   values=calculate(bars,prefs)
   cachedBars=bars
   signature=key
  }
  const visible=values.slice(-n)
  const lines=['upper','middle','lower'].map(name=>({
   points:[],style:{color:prefs[name+'Color'],width:prefs[name+'Width'],type:prefs[name+'Type']}
  }))
  visible.forEach((p,i)=>{
   if(!p)return
   scaled.push([0,0,p.upper,p.lower])
   lines[0].points.push([i,p.upper])
   lines[1].points.push([i,p.middle])
   lines[2].points.push([i,p.lower])
  })
  const note=document.getElementById('bbNote')
  note.hidden=bars.length>prefs.period
  if(!note.hidden)note.textContent='볼린저 · 선 표시에는 '+(prefs.period+1)+'봉 이상 필요 (현재 '+bars.length+'봉)'
  return lines
 }
 function shade(ctx,lines,x,y){
  if(!prefs.fill||!lines[0].points.length)return
  ctx.save()
  ctx.beginPath()
  for(const [i,p] of lines[0].points)ctx.lineTo(x(i),y(p))
  for(const [i,p] of lines[2].points.slice().reverse())ctx.lineTo(x(i),y(p))
  ctx.fillStyle=prefs.upperColor+'16'
  ctx.fill()
  ctx.restore()
 }
 return {calculate,prepare,shade,box}
})()
if(typeof module!=='undefined')module.exports=bollinger
