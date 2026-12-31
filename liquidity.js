// Prices use the chart's [time, open, high, low, close, volume, inclusiveEnd] rows.
const liquidity=(()=>{
const defaults={tf:'1h',n:3,depth:50,k:2,premium:true,gapTicks:1,buffer:0,midTest:true,expiry:500,marks:true}
const teal='#00897b',red='#d84356',blue='#287bc1',gold='#bb7900'
function pivot(rows,i,n,col){
 if(i<2*n)return
 const value=rows[i-n][col],sign=col===2?1:-1
 for(let j=i-2*n;j<=i;j++){
  const diff=(rows[j][col]-value)*sign
  if(diff>0||j>i-n&&diff===0)return
 }
 return value
}
function structure(rows,{n,depth}){
 let lastLow,base,ceiling,pull,origin
 return rows.map((row,i)=>{
  const ph=pivot(rows,i,n,2),pl=pivot(rows,i,n,3)
  if(ph!=null&&lastLow!=null){
   ceiling=ph;base=lastLow;pull=Infinity
   for(let j=i-n+1;j<=i;j++){
    if(rows[j][3]<=pull){pull=rows[j][3];origin=rows[j][0]}
   }
  }
  if(pl!=null)lastLow=pl
  if(ceiling==null)return
  if(pull<=base){ceiling=undefined;return}
  if(row[4]>ceiling){
   const event={valid:pull<=ceiling-(ceiling-base)*depth/100,ceiling,pull,origin}
   ceiling=undefined
   return event
  }
  if(row[3]<pull){pull=row[3];origin=row[0]}
 })
}
function analyze(rows,upper,tick,settings={}){
 const o={...defaults,...settings},events=structure(upper,o)
 let gaps=[],peak,bottom,idm,top,bot,broken,start,born,flip,phase=0,bias=0
 let j=-1,running,idx=-1
 const result=[]
 for(let i=0;i<rows.length;i++){
  const [time,open,high,low,close]=rows[i]
  const above=[],below=[],alerts=[]
  while(j+1<upper.length&&upper[j+1][0]<=time)j++
  // security(..., [1], lookahead_on): only the previous completed interval.
  const changed=j!==idx
  const event=changed&&idx>=0?events[j-1]:null
  const previous=running
  running=changed?high:Math.max(running??high,high)
  idx=j
  if(event&&!event.valid)above.push(o.depth+'% 조건 미달')
  if(event?.valid){
   phase=1;born=i;start=event.origin;bias=0
   peak=Math.max(previous??high,high);bottom=event.pull;broken=event.ceiling
   idm=top=bot=undefined
   below.push('① BOS 확정');alerts.push('BOS')
  }
  const ssl=low<=bottom,bsl=phase>=2&&high>=peak
  if(phase&&(i-born>=o.expiry||ssl||bsl)){
   above.push(ssl&&bsl?'양쪽 도달':ssl?'SSL 도달':bsl?'BSL 도달':'기간 만료')
   alerts.push('범위 종료');phase=bias=0
  }
  if(phase===1){
   peak=Math.max(peak,high)
   const mid=(peak+bottom)/2,p=pivot(rows,i,o.k,3)
   if(o.premium&&idm<mid)idm=undefined
   if(p!=null&&i-o.k>=born&&p>bottom&&(!o.premium||p>=mid)){
    idm=p;above.push('② IDM 형성')
   }
   top=bot=undefined
   for(let a=gaps.length-1;a>=0;a--){
    const g=gaps[a]
    if(g.time<start)break
    if(g.lo>=bottom&&(idm==null||g.hi<=idm)){top=g.hi;bot=g.lo;break}
   }
   if(idm!=null&&low<idm){
    phase=2;below.push('③ IDM 이탈 · CTR 확정');alerts.push('CTR 확정')
   }
  }
  const buffer=tick*o.buffer
  if(phase>=2&&phase<=4&&top!=null){
   const center=(top+bot)/2,overlap=low<=top&&high>=bot
   if(phase===2&&overlap){phase=3;below.push('④ FVG 접촉');alerts.push('FVG 접촉')}
   if(phase<=3){
    if(close<bot-buffer){
     phase=4;flip=i;above.push('⑤ IFVG 전환');alerts.push('IFVG 전환')
    }else if(phase===3&&overlap&&(!o.midTest||low<=center)&&close>center&&close>open){
     phase=5;bias=1;below.push('⑤ 지지 ↑ BSL');alerts.push('상승 반응')
    }
   }else if(i>flip){
    if(close>top){phase=6;above.push('IFVG 무효')}
    else if(overlap&&(!o.midTest||high>=center)&&close<center&&close<open){
     phase=5;bias=-1;above.push('⑥ 저항 ↓ SSL');alerts.push('하락 반응')
    }
   }
  }
  // Test the previous inventory first, including gaps broken on this close.
  gaps=gaps.filter(g=>close>=g.lo-buffer)
  if(i>=2&&low-rows[i-2][2]+Number.EPSILON*low>=o.gapTicks*tick){
   gaps.push({hi:low,lo:rows[i-2][2],time:rows[i-2][0]})
   if(gaps.length>100)gaps.shift()
  }
  const fixed=phase>=2,zone=phase>0&&phase!==6&&top!=null
  const values=[phase?broken:null,phase?idm:null,fixed?peak:null,fixed?bottom:null,
   fixed?(peak+bottom)/2:null,zone?top:null,zone?bot:null]
  result.push({phase,bias,values,inverse:phase===4||bias===-1,alerts,
   above:o.marks?above.join(' · '):'',below:o.marks?below.join(' · '):''})
 }
 return result
}
function status({phase,bias,values:v}){
 return ['① 상위봉 BOS 대기',v[1]==null?'② 내부 저점 탐색':'③ IDM 이탈 대기',
  v[5]==null?'CTR 확정 · 대상 FVG 없음':'④ FVG 접촉 대기','⑤ 지지 또는 이탈 대기',
  '⑥ IFVG 재시험 대기',bias===1?'상승 반응 · BSL 관찰':'하락 반응 · SSL 관찰',
  'IFVG 무효 · 다음 구조 대기'][phase]
}
function paint({points,header,format},{ctx,w,h,x,y,line}){
 ctx.save()
 ctx.font="9px Pretendard, sans-serif"
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 const left=i=>Math.max(0,(x(i-1)+x(i))/2),right=i=>Math.min(w,left(i+1))
 const names=['BOS','IDM','BSL','SSL','CTR 50%']
 const labels=[]
 points.forEach(({values:v,inverse,above,below,alerts,bar},i)=>{
  const z=inverse?red:blue
  if(v[5]!=null){
   ctx.fillStyle=z+'2b';ctx.fillRect(left(i),y(v[5]),right(i)-left(i),y(v[6])-y(v[5]))
   ctx.fillStyle=z;ctx.beginPath();ctx.arc(x(i),y((v[5]+v[6])/2),1.7,0,2*Math.PI);ctx.fill()
  }
  v.forEach((p,k)=>{
   if(p==null)return
   const color=['#969ca4',gold,teal,red,'#c0c0c0',z,z][k]
   const prev=points[i-1]?.values[k]
   ctx.lineWidth=k>=1&&k<=3?2:1
   if(prev!=null)line(left(i),y(prev),left(i),y(p),color)
   line(left(i),y(p),right(i),y(p),color)
   if(k<5&&i===points.length-1){ctx.fillStyle=color;ctx.fillText(names[k],Math.max(2,left(i)-38),y(p)-3)}
  })
  if(above)labels.push([above,i,y(bar[2])-20,alerts.includes('하락 반응')||alerts.includes('IFVG 전환')?red:gold,-1])
  if(below)labels.push([below,i,y(bar[3])+5,alerts.includes('상승 반응')?teal:blue,1])
 })
 const last=points.at(-1),v=last?.values
 const panel=[header,last?status(last):'마감봉 대기',v?.[5]!=null?(last.inverse?'IFVG':'FVG')+' 중앙 '+format((v[5]+v[6])/2):'갭 없음']
 const width=Math.min(w,Math.max(...panel.map(s=>ctx.measureText(s).width))+16)
 const placed=[[w-width,0,width,46]]
 for(const [s,i,t,color,dir] of labels){
  const len=Math.min(w,ctx.measureText(s).width+10),l=Math.max(0,Math.min(w-len,x(i)-len/2))
  let top=Math.max(0,Math.min(h-14,t))
  for(let a=0;a<8&&placed.some(([u,r,b,d])=>u<l+len&&l<u+b&&r<top+14&&top<r+d);a++){
   const next=top+dir*15
   top=next<0||next>h-14?Math.max(0,Math.min(h-14,t-dir*15*(a+1))):next
  }
  placed.push([l,top,len,14])
  ctx.lineWidth=1;line(x(i),top+7,x(i),t+(dir<0?20:-5),color)
  ctx.fillStyle=color;ctx.fillRect(l,top,len,14)
  ctx.fillStyle='#fff';ctx.fillText(s,l+5,top+10,len-10)
 }
 panel.forEach((s,i)=>{
  ctx.fillStyle=['#192c40','#34516d',v?.[5]==null?'#586475':last.inverse?red:blue][i]
  ctx.fillRect(w-width,i*15,width,15)
  ctx.fillStyle='white';ctx.fillText(s,w-width+7,i*15+11,width-12)
 })
 ctx.restore()
}
return {defaults,analyze,structure,status,paint}
})()
if(typeof module!=='undefined')module.exports=liquidity
