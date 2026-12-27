// moneysweeper/CRT dist/order-block.js (calculation only)
/*
 * Adapted from Volumized Order Blocks | Flux Charts, © fluxchart.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. A copy is available at https://mozilla.org/MPL/2.0/.
 */

const orderBlockSettings = {
  swingLength:10, zoneCount:'Low', obEndMethod:'Wick', showInvalidated:true,
  volumetricInfo:true, combine:true, maxATRMult:3.5,
  bullColor:'#089981', bearColor:'#f23646', textColor:'#ffffff80'
}
const extendedOrderBlockSettings = {...orderBlockSettings}
function mergeOrderBlocks(zones, lastTime) {
  const end = zone => zone.breakTime ?? lastTime
  const area = zone => (end(zone)-zone.start)*Math.abs(zone.top-zone.bottom)
  let combinations
  do {
    combinations = 0
    const outerLength = zones.length
    for (let i=0;i<outerLength;i++) {
      const first = zones[i]
      const innerLength = zones.length
      for (let j=0;j<innerLength;j++) {
        const second = zones[j]
        if (i === j || first.disabled || second.disabled || first.bullish !== second.bullish) continue
        const intersection = Math.max(0,Math.min(end(first),end(second))-Math.max(first.start,second.start))*Math.max(0,Math.min(first.top,second.top)-Math.max(first.bottom,second.bottom))
        const union = area(first)+area(second)-intersection
        if (!(intersection/union*100 > 0)) continue
        first.disabled = second.disabled = true
        zones.unshift({
          bullish:first.bullish,start:Math.min(first.start,second.start),
          top:Math.max(first.top,second.top),bottom:Math.min(first.bottom,second.bottom),
          topVolume:first.topVolume+second.topVolume,bottomVolume:first.bottomVolume+second.bottomVolume,
          flowBars:[...new Set([...first.flowBars,...second.flowBars])],
          obVolume:first.obVolume+second.obVolume,bbVolume:(first.bbVolume ?? 0)+(second.bbVolume ?? 0),
          breaker:first.breaker || second.breaker,
          breakTime:Math.max(first.breakTime ?? 0,second.breakTime ?? 0) || null,
          combined:true,disabled:false,renderTime:lastTime
        })
        combinations++
      }
    }
  } while (combinations > 0)
  return zones.filter(zone => !zone.disabled)
}

function calculateOrderBlocks(rows, timestamp, settings = orderBlockSettings, onCreate = null) {
  const {swingLength} = settings
  const bullish = []
  const bearish = []
  let swingType = 0
  let swingHigh
  let swingLow
  let atr = NaN
  let trSum = 0
  const startIndex = Math.max(swingLength, rows.length-1750)
  let lastTime = 0

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]
    if (row.closeTime >= timestamp) break
    lastTime = row.time+1
    const prior = rows[index-1]
    const trueRange = prior
      ? Math.max(row.high-row.low,Math.abs(row.high-prior.close),Math.abs(row.low-prior.close))
      : row.high-row.low
    trSum += trueRange
    if (index === 9) atr = trSum/10
    else if (index > 9) atr = (atr*9+trueRange)/10
    if (index < startIndex) continue

    const candidateIndex = index-swingLength
    const candidate = rows[candidateIndex]
    const recent = rows.slice(candidateIndex+1,index+1)
    const nextType = recent.every(bar => candidate.high > bar.high) ? 0
      : recent.every(bar => candidate.low < bar.low) ? 1 : swingType
    if (nextType !== swingType) {
      if (nextType === 0) swingHigh = {index:candidateIndex, price:candidate.high}
      else swingLow = {index:candidateIndex, price:candidate.low}
      swingType = nextType
    }

    for (const [isBull, zones, swing] of [[true,bullish,swingHigh],[false,bearish,swingLow]]) {
      for (let i = zones.length-1; i >= 0; i--) {
        const zone = zones[i]
        if (zone.breakTime === null) {
          const low = settings.obEndMethod === 'Close' ? Math.min(row.open,row.close) : row.low
          const high = settings.obEndMethod === 'Close' ? Math.max(row.open,row.close) : row.high
          if (isBull ? low < zone.bottom : high > zone.top) {
            zone.breakTime = row.time
            zone.breaker = true
            zone.bbVolume = row.volume
          }
        } else if (isBull ? row.high > zone.top : row.low < zone.bottom) {
          zones.splice(i,1)
        }
      }
      if (!swing || swing.crossed || !(isBull ? row.close > swing.price : row.close < swing.price)) continue
      swing.crossed = true
      let anchor = prior
      for (let i = index-2; i > swing.index; i--) {
        const bar = rows[i]
        if (isBull ? bar.low <= anchor.low : bar.high >= anchor.high) anchor = bar
      }
      if (!(Math.abs(anchor.high-anchor.low) <= atr*settings.maxATRMult)) continue
      const breakoutVolume = row.volume+prior.volume
      const earlierVolume = rows[index-2].volume
      zones.unshift({
        bullish:isBull, start:anchor.time, top:anchor.high, bottom:anchor.low, breakTime:null,
        formedAt:row.time,confirmedAt:row.closeTime+1,
        flowBars:[index-2,index-1,index],breaker:false,bbVolume:0,obVolume:breakoutVolume+earlierVolume,disabled:false,
        topVolume:isBull ? breakoutVolume : earlierVolume,
        bottomVolume:isBull ? earlierVolume : breakoutVolume
      })
      if (onCreate) onCreate({...zones[0]})
      if (zones.length > 30) zones.pop()
    }
  }
  const count = {One:1,Low:3,Medium:5,High:10}[settings.zoneCount] ?? 3
  let zones = [...bearish.slice(0,count).reverse(),...bullish.slice(0,count).reverse()]
    .map(zone => ({...zone,renderTime:lastTime}))
  if (settings.combine) zones = mergeOrderBlocks(zones,lastTime)
  return zones.filter(zone => settings.showInvalidated || !zone.breaker)
}


function flowRows(z){
  const buy={name:'매수',pct:z.pct,color:'#35d5aa'}
  const sell={name:'매도',pct:100-z.pct,color:'#ff7489'}
  return z.bullish?[buy,sell]:[sell,buy]
}
function flowPercent(bars,indices){
  let total=0,buy=0
  for(const i of indices){
    const b=bars[i]
    if(!Number.isFinite(b.buy)||!Number.isFinite(b.volume)||b.buy<0||b.buy>b.volume)return null
    total+=b.volume
    buy+=b.buy
  }
  return total>0?Math.round(100*buy/total):null
}
function chartBlocks(bars,start){
  const rows=bars.map(b=>({time:b.openTime,closeTime:b.t-1,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.volume}))
  return calculateOrderBlocks(rows,Date.now()).filter(z=>!z.breaker||z.breakTime>=rows[start].time)
    .map(z=>({...z,pct:flowPercent(bars,z.flowBars),from:rows.findIndex(b=>b.time===z.start),to:z.breaker?rows.findIndex(b=>b.time===z.breakTime):rows.length-1}))
}

// Capture creation before merging overlapping zones for display.
function confirmedBlocks(closed,period,now){
 const getStep=typeof module==='undefined'?alertStep:require('./alerts').alertStep
 const step=getStep('ob',period)
 const end=closed.at(-1)?.[6]+1
 if(!step||end!==Math.floor(now/step)*step)return []
 const rows=closed.map(([time,open,high,low,close,volume,closeTime])=>
  ({time,open,high,low,close,volume,closeTime}))
 return latestBlocks(rows,now)
}
function latestBlocks(rows,now){
 const end=rows.at(-1)?.closeTime+1
 const events=[]
 calculateOrderBlocks(rows,now,orderBlockSettings,z=>{
  if(z.confirmedAt===end)events.push(z)
 })
 return events
}
if(typeof module!=='undefined')module.exports=confirmedBlocks
if(typeof module!=='undefined')module.exports.latestBlocks=latestBlocks

// Record each confirmation before display merging or removal, using closed bars only.
function blockHistory(bars,now=Date.now()){
 const rows=bars.filter(b=>b[6]<now).map(([time,open,high,low,close,volume,closeTime])=>
  ({time,open,high,low,close,volume,closeTime}))
 const events=[]
 calculateOrderBlocks(rows,now,orderBlockSettings,z=>{
  const invalid=rows.find(b=>b.time>=z.confirmedAt&&(z.bullish?b.low<z.bottom:b.high>z.top))
  events.push({at:z.confirmedAt,bull:z.bullish,lo:z.bottom,hi:z.top,invalid:!!invalid})
 })
 return events
}
if(typeof module!=='undefined')module.exports.blockHistory=blockHistory
