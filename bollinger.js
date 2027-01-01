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
 const second={...defaults,period:50,multiplier:2.5,fill:false,
  upperColor:'#f283bc',lowerColor:'#f283bc',middleColor:'#ac96ff'}
 function profiles(prefs={}){
  const mode=prefs.mode||'first'
  return ['', '2'].flatMap((suffix,index)=>{
   if(mode!=='both'&&mode!==(index?'second':'first'))return []
   const base=index?second:defaults
   return [{number:index+1,...Object.fromEntries(Object.keys(base).map(key=>
    [key,prefs[key+suffix]??base[key]]))}]
  })
 }
 if(typeof document==='undefined')return {calculate,profiles}
 const first=document.querySelector('#bbForm fieldset')
 const copy=first.cloneNode(true)
 copy.querySelector('legend').textContent='밴드 2'
 const settings={...defaults,mode:'first'}
 for(const field of copy.querySelectorAll('[name]')){
  const key=field.name
  field.name=key+'2'
  settings[field.name]=second[key]
  if(field.hasAttribute('aria-label'))field.setAttribute('aria-label','밴드 2 · '+field.getAttribute('aria-label'))
 }
 first.after(copy)
 const {prefs,box}=indicatorSettings('bb','crt.bollinger.v1',settings)
 const cache=[{},{}]
 function prepareBand(bars,n,scaled,prefs){
  const slot=cache[prefs.number-1]
  const key=[prefs.period,prefs.multiplier,prefs.source].join('/')
  if(bars!==slot.bars||slot.signature!==key){
   slot.values=calculate(bars,prefs)
   slot.bars=bars
   slot.signature=key
  }
  const visible=slot.values.slice(-n)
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
  return {lines,prefs}
 }
 function prepare(bars,n,scaled){
  const active=profiles(prefs)
  const note=document.getElementById('bbNote')
  const short=active.filter(p=>bars.length<=p.period)
  note.hidden=!short.length
  if(short.length)note.textContent=short.map(p=>'밴드 '+p.number+' · '+(p.period+1)+'봉 이상 필요').join(' / ')
  return active.map(p=>prepareBand(bars,n,scaled,p))
 }
 function shade(ctx,{lines,prefs},x,y){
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
