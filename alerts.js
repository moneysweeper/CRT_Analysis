// Shared by chart and server. A BOS without a confirmed gap is still step 4.
function confirmedFvg(pending,closed,period,now){
 const step=period==='30m'?1800000:period==='1h'?3600000:0
 const end=closed.at(-1)?.[6]+1
 if(!step||end!==Math.floor(now/step)*step)return []
 return pending.filter(s=>s.gap && s.gap.start+2===closed.length-1)
}
if(typeof module!=='undefined')module.exports=confirmedFvg

const alertState=new Map()
function obAlert(d){
 if(!d||d.stock||d.past||document.hidden||!$('ob').checked||!['1h','4h'].includes(display))return ''
 const closed=d.bars.slice(0,-1)
 if(!confirmedBlocks(closed,display,Date.now()).length)return ''
 return '오더블록 '+frames[display]+requestAlert('ob',closed.at(-1)[6]+1)
}
function requestAlert(kind,end){
 const step=display==='4h'?14400000:display==='1h'?3600000:1800000
 const key=kind+"?"+new URLSearchParams({coin,period:display,end}).toString()
 for(const [id,item] of alertState)if(item.until<=Date.now())alertState.delete(id)
 if(!alertState.has(key)){
  const item={text:'전송 중',until:end+step}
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
