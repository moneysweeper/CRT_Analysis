const crtAlerts={
 'Bull TBS':['Bullish TBS Detected','[CRT] Bullish Turtle Body Soup (TBS) Signal Formed!'],
 'Bear TBS':['Bearish TBS Detected','[CRT] Bearish Turtle Body Soup (TBS) Signal Formed!'],
 'M1 BUY':['Model 1 Buy Triggered','[CRT] Model #1 Buy Entry Confirmed!'],
 'M1 SELL':['Model 1 Sell Triggered','[CRT] Model #1 Sell Entry Confirmed!']
}
function scanCRT(bars,{lengthBars=2,minInside=2,maxInside=6}={},closedCount=bars.length){
 const L=lengthBars,marks=[],signals=[]
 let top,bottom,buy,sell
 function pivot(p,k,dir){
  const v=bars[p][k]*dir
  for(let j=1;j<=L;j++){
   if(bars[p-j][k]*dir>v||bars[p+j][k]*dir>=v)return false
  }
  return true
 }
 function inside(i,p){
  const count=i-p-1
  return count>=minInside&&count<=maxInside
 }
 // Only confirmed bars can establish pivots or triggers. EQ stays anchored to the visible chart.
 for(let i=0;i<closedCount;i++){
  const p=i-L
  if(p>=L){
   if(pivot(p,2,1)){top=p;marks.push({i:p,name:'OHP',above:true})}
   if(pivot(p,3,-1)){bottom=p;marks.push({i:p,name:'OLP',above:false})}
  }
  const [,,high,low,close]=bars[i],prev=bars[i-1]?.[4]
  const prevBuy=buy,prevSell=sell
  function signal(name,above){
   const mark={i,name,above}
   signals.push(mark);marks.push(mark)
  }
  if(inside(i,bottom)&&low<bars[bottom][3]&&close<bars[bottom][3]){
   buy=high;signal('Bull TBS',false)
  }
  if(inside(i,top)&&high>bars[top][2]&&close>bars[top][2]){
   sell=low;signal('Bear TBS',true)
  }
  if(close>buy&&prev<=prevBuy){signal('M1 BUY',false);buy=undefined}
  if(close<sell&&prev>=prevSell){signal('M1 SELL',true);sell=undefined}
 }
 const c=bars.at(-6)
 return {marks,signals,eq:c?(c[2]+c[3])/2:null}
}
if(typeof module!=='undefined')module.exports=scanCRT

let crtSettings={},crtLast=null
if(typeof document!=='undefined'){
 const form=document.getElementById('crtForm'),dialog=document.getElementById('crtOptions')
 try{crtSettings=JSON.parse(localStorage.getItem('crtTbsSettings'))||{}}catch{}
 document.getElementById('crtEdit').onclick=()=>{
  form.reset()
  for(const input of form.querySelectorAll('input')){
   if(input.name in crtSettings)input[input.type==='checkbox'?'checked':'value']=crtSettings[input.name]
  }
  dialog.showModal()
 }
 document.getElementById('crtCancel').onclick=()=>dialog.close()
 form.onsubmit=e=>{
  e.preventDefault()
  for(const input of form.querySelectorAll('input')){
   crtSettings[input.name]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value
  }
  localStorage.setItem('crtTbsSettings',JSON.stringify(crtSettings))
  crtLast=null;dialog.close();boardCache.forEach(paintCRTCell);draw()
 }
}

function paintCRT({ctx,d,n,w,h,x,y,line}){
 const bars=d.bars,offset=bars.length-n
 const closedCount=bars.length-(d.closed?0:1)
 const {marks,signals,eq}=scanCRT(bars,crtSettings,closedCount)
 const {eqColor='#ff9800',swings=true,tbs=true,eq:showEq=true}=crtSettings
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 if(showEq&&eq!==null){
  ctx.lineWidth=2;line(Math.max(0,x(n-11)),y(eq),x(n+4),y(eq),eqColor,[6,4])
 }
 ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
 const colors={'OHP':'#e53935','OLP':'#269550','Bull TBS':'#19c4b4','Bear TBS':'#b33a55','M1 BUY':'#236ade','M1 SELL':'#893cbe'}
 const occupied=[]
 for(const {i,name,above} of marks){
  const triangle=name.endsWith('TBS')
  if(i<offset||(!swings&&name.startsWith('O'))||(!tbs&&triangle))continue
  const width=ctx.measureText(name).width+6
  const center=x(i-offset),cx=Math.max(width/2,Math.min(w-width/2,center))
  const dir=above?-1:1,tip=y(bars[i][above?2:3])+dir*2
  let cy=tip+dir*13
  while(occupied.some(([a,b,r])=>Math.abs(a-cx)<(r+width)/2&&Math.abs(b-cy)<15))cy+=dir*15
  cy=Math.max(7,Math.min(h-7,cy))
  occupied.push([cx,cy,width])
  ctx.fillStyle=colors[name]
  ctx.beginPath();ctx.moveTo(center,tip);ctx.lineTo(center-4,tip+dir*7);ctx.lineTo(center+4,tip+dir*7);ctx.fill()
  if(!triangle){ctx.fillRect(cx-width/2,cy-7,width,14);ctx.fillStyle='white'}
  else if(above)ctx.fillStyle='#ff8798'
  ctx.fillText(name,cx,cy)
 }
 ctx.restore()
 const closed=closedCount-1,key=coin+'/'+display
 const last=signals.at(-1)
 const status='CRT'+(showEq&&eq!==null?' · 50% '+fmt(eq):'')+' · '+(last?last.name+' '+time(bars[last.i][0],true)+' KST 확정':'신호 대기')
 if($('crtStatus').textContent!==status)$('crtStatus').textContent=status
 if(d.past||closed<0)return
 if(crtLast?.key===key){
  for(const {i,name} of signals){
   if(i>closed||bars[i][0]<=crtLast.at)continue
   const [title,message]=crtAlerts[name]
   window.dispatchEvent(new CustomEvent('crt-alert',{detail:{coin,display,title,message,at:bars[i][0]}}))
  }
 }
 crtLast={key,at:bars[closed][0]}
}
