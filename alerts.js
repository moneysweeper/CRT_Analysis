// Shared by chart and server. A BOS without a confirmed gap is still step 4.
function confirmedFvg(pending,closed,period,now){
 const step=period==='30m'?1800000:period==='1h'?3600000:0
 const end=closed.at(-1)?.[6]+1
 if(!step||end!==Math.floor(now/step)*step)return []
 return pending.filter(s=>s.gap && s.gap.start+2===closed.length-1)
}
if(typeof module!=='undefined')module.exports=confirmedFvg
