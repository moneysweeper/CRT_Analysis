function alertStep(kind,period){
 if(period==='1h')return 3600000
 if(period==='4h')return 14400000
 if(kind==='ict'&&period==='30m')return 1800000
 if(kind==='ob'&&period==='1d')return 86400000
 return 0
}
// Shared by chart and server. A BOS without a confirmed gap is still step 4.
function confirmedFvg(pending,closed,period,now){
 const step=alertStep('ict',period)
 const end=closed.at(-1)?.[6]+1
 if(!step||end!==Math.floor(now/step)*step)return []
 return pending.filter(s=>s.gap && s.gap.start+2===closed.length-1)
}
if(typeof module!=='undefined')module.exports=Object.assign(confirmedFvg,{alertStep})
