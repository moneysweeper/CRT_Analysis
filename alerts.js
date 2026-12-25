// Shared by chart and server. A BOS without a confirmed gap is still step 4.
// KRX opens at 00:00 UTC. Accept the shortened final bar and delayed quotes.
function stockWindow(end,step,now,asOf=now){
 const open=Math.floor(end/86400000)*86400000
 const close=open+390*60000
 if(!step||end<=open||end>close||!Number.isFinite(asOf))return false
 if(end!==close&&(end-open)%step!==0)return false
 const next=end===close?Infinity:Math.min(end+step,close)
 return end<=now && end<=asOf && asOf<next && now<Math.min(close,next)+1800000
}
function confirmedFvg(pending,closed,period,now,stock){
 const step=period==='30m'?1800000:period==='1h'?3600000:0
 const end=closed.at(-1)?.[6]+1
 if(!step||(stock?!stockWindow(end,step,now,stock.asOf):end!==Math.floor(now/step)*step))return []
 return pending.filter(s=>s.gap && s.gap.start+2===closed.length-1)
}
if(typeof module!=='undefined')module.exports=Object.assign(confirmedFvg,{stockWindow})

const alertState=new Map()
function obAlert(d){
 if(!d||d.past||document.hidden||!$('ob').checked||!['1h','4h'].includes(display))return ''
 const closed=d.closed?d.bars:d.bars.slice(0,-1)
 if(!confirmedBlocks(closed,display,Date.now(),d.stock?d:null).length)return ''
 return '오더블록 '+frames[display]+requestAlert('ob',closed.at(-1)[6]+1)
}
function requestAlert(kind,end){
 const step=display==='4h'?14400000:display==='1h'?3600000:1800000
 const key=kind+"?"+new URLSearchParams({coin,period:display,end}).toString()
 for(const [id,item] of alertState)if(item.until<=Date.now())alertState.delete(id)
 if(!alertState.has(key)){
  const item={text:'전송 중',until:end+step+1800000}
  alertState.set(key,item)
  fetch('/api/'+key,{method:'POST',headers:kind==='ob'?{'X-OB':'1'}:{'X-ICT':'5'},signal:AbortSignal.timeout(24000)})
   .then(r=>{
    if(r.status===503||[404,405].includes(r.status)||!r.headers.get('content-type')?.includes('application/json'))item.text='서버 설정 필요'
    else if(r.status===200)item.text='전송 완료'
    else throw Error()
   }).catch(()=>{item.text='확인 실패 · 재시도 대기';item.until=Date.now()+30000})
   .finally(()=>{draw();if(kind==='ob')updateObAlert()})
 }
 return ' · 텔레그램 '+alertState.get(key).text
}
