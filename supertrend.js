const superTrend=(()=>{
const defaults={period:10,multiplier:2,source:'hl2',wilder:true,signals:true,highlight:true,
 upColor:'#089981',downColor:'#f23645',upWidth:2,downWidth:2,upStyle:'solid',downStyle:'solid',
 multiplier2:4,upWidth2:2,downWidth2:2,upStyle2:'dash',downStyle2:'dash'}
function calculate(bars,options={}){
 const {period,multiplier,source,wilder}={...defaults,...options}
 const result=Array(bars.length).fill(null),ranges=[]
 let sum=0,atr,up,dn,trend=1
 for(let i=0;i<bars.length;i++){
  const [,open,high,low,close]=bars[i],prev=bars[i-1]?.[4]
  // Pine atr() seeds with high-low; the plain tr series needs a prior close.
  if(!i&&!wilder)continue
  const tr=i?Math.max(high,prev)-Math.min(low,prev):high-low
  ranges.push(tr)
  sum+=tr
  if(ranges.length<period)continue
  if(ranges.length>period)sum-=ranges[ranges.length-period-1]
  atr=wilder&&atr!=null?(atr*(period-1)+tr)/period:sum/period
  const src={open,high,low,close,hl2:(high+low)/2,hlc3:(high+low+close)/3,ohlc4:(open+high+low+close)/4}[source]
  const lower=src-multiplier*atr,upper=src+multiplier*atr
  const prevUp=up??lower,prevDn=dn??upper,last=trend
  up=prev>prevUp?Math.max(lower,prevUp):lower
  dn=prev<prevDn?Math.min(upper,prevDn):upper
  if(last===-1&&close>prevDn)trend=1
  if(last===1&&close<prevUp)trend=-1
  result[i]={atr,trend,value:trend===1?up:dn,mid:(open+high+low+close)/4,flip:last!==trend}
 }
 return result
}
function pair(bars,options={}){
 const first={...defaults,...options}
 const second={...first}
 for(const option of Object.keys(defaults)){
  if(option.endsWith('2'))second[option.slice(0,-1)]=first[option]
 }
 return [first,second].map(style=>({style,points:calculate(bars,style)}))
}
if(typeof document==='undefined')return {calculate,pair}
const id=s=>document.getElementById(s),box=id('stToggle'),dialog=id('stDialog'),form=id('stForm')
const key='crt.supertrend.v1'
let prefs={...defaults},previous=null,segments=[]
try{
 const saved=JSON.parse(localStorage.getItem(key))
 if(saved){
  // Migrate a single-line profile without carrying over its old multiplier.
  if(saved.multiplier2==null)delete saved.multiplier
  delete saved.upColor2
  delete saved.downColor2
  Object.assign(prefs,saved)
 }
}catch{}
box.checked=!!prefs.enabled
function save(){
 prefs.enabled=box.checked
 try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
 previous=null
 draw()
}
const picker=id('stPicker'),preview=id('stPreview')
function showColor(field,color){
 field.value=color
 field.style.setProperty('--preview',color)
 field.title=color.toUpperCase()
}
for(const field of form.querySelectorAll('.stColor')){
 field.onclick=()=>{
  id('stPickerTitle').textContent=field.getAttribute('aria-label')+' · 256색'
  openLinePalette(id('stPalette'),field.value,color=>showColor(preview,color))
  id('stChoose').onclick=()=>{
   showColor(field,preview.value)
   picker.close()
  }
  picker.showModal()
 }
}
id('stBack').onclick=()=>picker.close()
function populate(values){
 for(const field of form.elements){
  if(!field.name)continue
  if(field.type==='button'){showColor(field,values[field.name]);continue}
  field[field.type==='checkbox'?'checked':'value']=values[field.name]
 }
}
function edit(){
 populate(prefs)
 dialog.showModal()
}
box.onchange=save
id('stEdit').onclick=edit
id('stCancel').onclick=()=>dialog.close()
id('stReset').onclick=()=>populate(defaults)
form.onsubmit=e=>{
 e.preventDefault()
 for(const field of form.elements){
  if(!field.name)continue
  prefs[field.name]=field.type==='checkbox'?field.checked:field.type==='number'?field.valueAsNumber:field.value
 }
 box.checked=true
 dialog.close()
 save()
}
id('mainCanvas').addEventListener('click',e=>{
 if(!box.checked)return
 if(segments.some(([x1,y1,x2,y2,width])=>{
  const dx=x2-x1,dy=y2-y1
  const t=Math.max(0,Math.min(1,((e.offsetX-x1)*dx+(e.offsetY-y1)*dy)/(dx*dx+dy*dy||1)))
  return Math.hypot(e.offsetX-x1-t*dx,e.offsetY-y1-t*dy)<=5+width/2
 }))edit()
})
function prepare(d,n,scaled,coin,display){
 segments=[]
 const series=pair(d.bars,prefs)
 const last=d.bars.length-(d.closed?1:2),symbol=coin+'/'+display
 if(!d.past&&last>=0){
  const at=d.bars[last][0]
  if(previous?.symbol===symbol&&previous.at<at){
   for(let i=last;i>=0&&d.bars[i][0]>previous.at;i--){
    for(const {style,points} of series){
     if(!points[i]?.flip)continue
     const side=points[i].trend===1?'Buy':'Sell'
     for(const [title,message] of [['SuperTrend '+side,'SuperTrend '+side+'!'],['SuperTrend Direction Change','SuperTrend has changed direction!']]){
      window.dispatchEvent(new CustomEvent('supertrend-alert',{detail:{coin,display,multiplier:style.multiplier,at:d.bars[i][0],title,message}}))
     }
    }
   }
  }
  previous={symbol,at}
 }
 for(const line of series){
  line.points=line.points.slice(-n)
  for(const p of line.points)if(p)scaled.push([0,0,p.value,p.value])
 }
 return series
}
function paint(series,ctx,x,y,w,h,background){
 for(const {style,points} of series)paintLine(points,style,ctx,x,y,w,h,background)
}
function paintLine(points,style,ctx,x,y,w,h,background){
 if(background&&!prefs.highlight)return
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.lineJoin='round'
 for(let i=0;i<points.length;){
  const p=points[i]
  if(!p){i++;continue}
  const rising=p.trend===1,side=rising?'up':'down',color=style[side+'Color'],width=style[side+'Width']
  let end=i
  while(points[end+1]?.trend===p.trend)end++
  ctx.beginPath()
  ctx.moveTo(x(i),y(p.value))
  for(let j=i+1;j<=end;j++)ctx.lineTo(x(j),y(points[j].value))
  if(background){
   for(let j=end;j>=i;j--)ctx.lineTo(x(j),y(points[j].mid))
   ctx.fillStyle=color+'18';ctx.fill()
  }else{
   ctx.strokeStyle=color;ctx.lineWidth=width
   ctx.setLineDash({solid:[],dash:[8,5],dot:[2,4]}[style[side+'Style']])
   ctx.stroke()
   for(let j=i;j<=end;j++){
    const k=Math.max(i,j-1)
    segments.push([x(k),y(points[k].value),x(j),y(points[j].value),width])
   }
   if(p.flip){
    const u=x(i),v=y(p.value)
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(u,v,3.5,0,Math.PI*2);ctx.fill()
    if(prefs.signals){
     const label=(rising?'Buy':'Sell')+' ×'+style.multiplier
     ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
     const size=Math.ceil(ctx.measureText(label).width)+10
     const left=Math.min(w-size,Math.max(0,u-size/2)),top=Math.min(h-17,Math.max(0,v+(rising?5:-22)))
     ctx.fillRect(left,top,size,17)
     ctx.fillStyle='#fff'
     ctx.strokeStyle='#0008';ctx.lineWidth=2;ctx.setLineDash([])
     ctx.strokeText(label,left+size/2,top+8.5)
     ctx.fillText(label,left+size/2,top+8.5)
    }
   }
  }
  i=end+1
 }
 ctx.restore()
}
return {calculate,pair,prepare,paint}
})()
if(typeof module!=='undefined')module.exports=superTrend
