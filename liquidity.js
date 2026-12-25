// Adapted from moneysweeper/turtlesoup index.html, Liquidity tab.
// Use the default video model; the other models confirm starred signals.
const liquidity=(()=>{
function priceGaps(bars){
  const gaps=[]
  for(let i=2;i<bars.length;i++){
    const a=bars[i-2],b=bars[i]
    const d=b.l>a.h?1:b.h<a.l?-1:0
    if(!d)continue
    const lo=d>0?a.h:b.h,hi=d>0?b.l:a.l
    const z={i,d,lo,hi}
    for(let k=i+1;k<bars.length;k++){
      const r=bars[k]
      if(d>0?r.l<=hi:r.h>=lo)z.touch??=k
      if(d>0?r.l<=lo:r.h>=hi){z.fill=k;break}
    }
    gaps.push(z)
  }
  return gaps
}
function extreme(rows,d){return d>0?Math.min(...rows.map(b=>b.l)):Math.max(...rows.map(b=>b.h))}
function divergence(a,b){
  const ref=new Map(b.map(r=>[r.t,r]))
  const matches=a.filter(r=>ref.has(r.t)),other=matches.map(r=>ref.get(r.t))
  if(matches.length<24||matches.at(-1)!==a.at(-1)||other.at(-1)!==b.at(-1))return null
  let result={d:0,count:0},prev=0
  for(let i=matches.length-12;i<matches.length;i++){
    const diffs=[1,-1].filter(d=>{
      const swept=rows=>d*(extreme(rows.slice(i-10,i),d)-extreme([rows[i]],d))>0
      return swept(matches)!==swept(other)
    })
    const dir=diffs.length===1?diffs[0]:0
    if(dir&&dir!==prev)result={d:dir,count:result.d===dir?2:1,t:matches[i].t}
    prev=dir
  }
  return result
}
function inversions(rows){
  const flips=[]
  for(const z of priceGaps(rows)){
    if(z.fill==null)continue
    for(let i=z.fill;i<rows.length;i++){
      if(z.d>0?rows[i].c<z.lo:rows[i].c>z.hi){
        flips.push({...z,flip:i,d:-z.d})
        break
      }
    }
  }
  return flips.sort((a,b)=>a.flip-b.flip)
}
function minuteShift(rows,n){
  const signals=[]
  for(const d of [1,-1]){
    let level,watch
    for(let i=2*n;i<rows.length;i++){
      const j=i-n,b=rows[i],p=extreme([rows[j]],d)
      if(rows.slice(j-n,i+1).every((r,k)=>k===n||d*(extreme([r],d)-p)>0))level=p
      const edge=extreme([b],d)
      if((level!=null&&d*(edge-level)<0)||(watch&&d*(edge-watch.edge)<0)){
        let k=d*(b.c-b.o)<0?i:i-1
        watch=null
        if(d*(rows[k].c-rows[k].o)<0){
          while(k>0&&d*(rows[k-1].c-rows[k-1].o)<0)k--
          watch={v:rows[k].o,edge,d,k}
        }
        level=null
      }
      if(watch&&d*(b.c-watch.v)>0){
        signals.push({...watch,i,t:b.t})
        watch=null
      }
    }
  }
  return signals.sort((a,b)=>a.i-b.i)
}
function sessions(rows){
  const groups=[]
  for(const r of rows){
    const date=new Date(r.t-1),h=date.getUTCHours()
    const name=['아시아','런던','뉴욕 AM','뉴욕 PM'][Math.floor(h/6)]

    if(groups.at(-1)?.name!==name)groups.push({name,rows:[]})
    groups.at(-1).rows.push(r)
  }
  const [base,prev,now]=groups.slice(-3)
  if(groups.length<3)return {note:'세션 자료 대기'}
  const reversal=(prior,g)=>{
    const a=g.rows,o=a[0].o,c=a.at(-1).c,h=extreme(a,-1),l=extreme(a,1)
    const dirs=[1,-1].filter(d=>{
      const key=extreme(prior.rows,d)
      return d*(extreme(a,d)-key)<0&&d*(c-key)>0&&d*(c-o)>0
    })
    if(dirs.length!==1)return null
    const d=dirs[0],wick=d>0?o-l:h-o
    return {d,long:wick>=(h-l)*.4}
  }
  const last=reversal(base,prev),live=reversal(prev,now)
  if(live)return {note:now.name+' '+side(live.d)+(live.long?' 긴 꼬리 · 다음 세션 확장 관찰':' 짧은 꼬리 · 현 세션 반전 관찰')}
  if(last){
    const held=last.d*(extreme(now.rows,last.d)-extreme(prev.rows,last.d))>0
    return {note:prev.name+' 반전 → '+now.name+(held?' '+side(last.d)+' 확장 관찰':' 반전 무효')}
  }
  return {note:now.name+' 명확한 반전 없음 · 다음 세션 대기'}
}
function cyclePlan(m,peer,five,n,bias){
  if(!bias.d)return {wait:bias.gate}
  const {d,t}=bias,day=Math.floor((t-1)/86400000)*86400000
  const end=m.at(-1).t,last=five.at(-1)
  if(last.t<end||last.t>=end+900000)return {wait:'5분 동기화 대기'}
  const target=extreme(m.filter(r=>r.t>day-86400000&&r.t<=day),-d)
  const out={target,poi:d>0?'전일 저점 SMT':'전일 고점 SMT'}
  if(d*(extreme(m.filter(r=>r.t>day),-d)-target)>=0)return {...out,wait:'전일 목표 소진'}
  const pack=rows=>{
    const result=[]
    for(let i=5;i<rows.length;i++){
      if(rows[i].t%5400000)continue
      const block=rows.slice(i-5,i+1)
      if(block[5].t-block[0].t===4500000)result.push({t:block[5].t,o:block[0].o,c:block[5].c,l:extreme(block,1),h:extreme(block,-1)})
    }
    return result
  }
  const a=pack(m),b=pack(peer),pair=divergence(a,b)
  if(pair?.count!==2||pair.d!==d||pair.t<t)return {...out,wait:'90분 2단계 SMT 대기'}
  out.pair=pair.t
  const expansion=a.find(r=>r.t>pair.t&&d*(r.c-r.o)>0&&Math.abs(r.c-r.o)>=(r.h-r.l)*.5)
  if(!expansion)return {...out,wait:'90분 확장봉 대기'}
  out.expansion=expansion.t
  const gaps=rows=>priceGaps(rows).filter(z=>z.d===d&&rows[z.i].t>=expansion.t-5400000)
  const peerGaps=new Map(gaps(peer).map(z=>[peer[z.i].t,z]))
  const gap=gaps(m).reverse().find(z=>{
    const other=peerGaps.get(m[z.i].t)
    return other&&z.touch!=null&&m[z.touch].t>expansion.t&&other.touch==null&&z.fill==null
  })
  if(!gap)return {...out,wait:'15분 FVG 접촉 괴리 대기'}
  const touch=m[gap.touch].t
  out.poi='FVG '+fmt(gap.lo)+' – '+fmt(gap.hi)
  out.stop=d>0?gap.lo:gap.hi
  if(five.some(r=>r.t>touch&&d*(extreme([r],d)-out.stop)<=0))return {...out,wait:'FVG 무효'}
  const hit=minuteShift(five,n).find(x=>x.d===d&&x.t>touch&&x.edge>=gap.lo&&x.edge<=gap.hi)
  if(!hit)return {...out,wait:'5분 CISD 대기'}
  const entry=five[hit.i].c,risk=d*(entry-out.stop)
  const later=five.slice(hit.i+1)
  if(risk<=0||later.some(r=>d*(extreme([r],d)-out.stop)<=0))return {...out,wait:'FVG 무효'}
  if(five.some(r=>r.t>end&&d*(extreme([r],-d)-target)>=0))return {...out,wait:'전일 목표 소진'}
  return {...out,entry,hit:{name:'5분 CISD',t:hit.t},rr:d*(target-entry)/risk,wait:last.t===hit.t?null:'확인 이력'}
}
// Reconstruct the developing UTC day and completed hours from synchronized 15m closes.
function videoSetup(m,peer){
  const end=m.at(-1).t,day=Math.floor((end-1)/86400000)*86400000
  const pairs=new Map(peer.map(r=>[r.t,r]))
  const x=m.filter(r=>r.t>day-86400000),y=x.map(r=>pairs.get(r.t))
  if(peer.at(-1).t!==end||y.some(r=>!r)||x.length!==96+(end-day)/900000)return {gate:'15분 시각 동기화 대기'}
  const flags=[1,-1].map(d=>{
    const crossings=[x,y].map(rows=>{
      const key=extreme(rows.slice(0,96),d)
      return rows.slice(96).find(r=>d*(extreme([r],d)-key)<0)
    })
    return !!crossings[0]!==!!crossings[1]?{d,t:crossings.find(Boolean).t}:null
  }).filter(Boolean)
  if(flags.length!==1)return {gate:flags.length?'일봉 양방향 SMT 충돌':'전일 고저점 SMT 대기'}
  const {d,t}=flags[0],result={d,t,gate:'1시간 PSP 대기'}
  const [a,b]=[x,y].map(rows=>{
    const hours=[]
    for(let i=0;i+4<=rows.length;i+=4){
      const block=rows.slice(i,i+4)
      hours.push({o:block[0].o,c:block[3].c,h:extreme(block,-1),l:extreme(block,1),t:block[3].t})
    }
    return hours
  })
  for(let k=1;k<a.length-1;k++){
    const r=a[k],q=b[k]
    if(r.t<t||(r.c-r.o)*(q.c-q.o)>=0)continue
    const v=extreme([r],d)
    if(d*(extreme([a[k-1],a[k+1]],d)-v)>0&&v===extreme(x.slice(96),d))result.psp=a[k+1].t
  }
  if(!result.psp)return result
  result.gate='15분 POI 및 SMT 대기'
  for(let k=x.length-3;k<x.length;k++){
    if(x[k].t<=result.psp)continue
    const sweep=rows=>d*(extreme(rows.slice(k-10,k),d)-extreme([rows[k]],d))>0
    if(sweep(x)!==sweep(y)){result.smt=x[k].t;result.gate=''}
  }
  return result
}
function resting(rows,n,d){
  const out=[]
  for(let j=n;j<rows.length-n;j++){
    const v=extreme([rows[j]],d)
    if(rows.slice(j-n).every((r,k)=>k===n||d*(extreme([r],d)-v)>0))out.push({j,v})
  }
  return out.sort((a,b)=>d*(b.v-a.v))
}
// A remaining high must have displaced a prior low, and vice versa.
function reversePlan(h,m,peer,one,n){
  const x=m.slice(-22),y=peer.slice(-22)
  if(x.length<22||y.length!==22||x.some((r,i)=>r.t!==y[i].t||i&&r.t-x[i-1].t!==900000))return {wait:'15분 비교 시각 불일치'}
  const breaks=(rows,i,d)=>d*(extreme([rows[i]],d)-extreme(rows.slice(i-10,i),d))<0
  for(let i=21;i>=10;i--){
    const r=x[i],before=h.filter(b=>b.t<=x[i-1].t)
    if(!before.length||x[i-1].t-before.at(-1).t>=14400000)continue
    const interim=m.filter(b=>b.t>before.at(-1).t&&b.t<r.t)
    const gaps=priceGaps(before).filter(g=>g.touch==null&&!interim.some(b=>g.d>0?b.l<=g.hi:b.h>=g.lo))
    for(const d of [1,-1]){
      if(breaks(x,i,d)===breaks(y,i,d))continue
      const stop=extreme([r],d)
      const swing=qualified(before,n,d).find(p=>d*(p.v-stop)>0&&d*(r.c-p.v)>0&&!interim.some(b=>d*(extreme([b],d)-p.v)<=0))
      const gap=gaps.find(g=>g.d===d&&r.l<=g.hi&&r.h>=g.lo&&(d>0?r.c>g.lo:r.c<g.hi))
      if(!swing&&!gap)continue
      const poi=swing?'4시간 스윕 '+fmt(swing.v):'4시간 FVG '+fmt(gap.lo)+' – '+fmt(gap.hi)
      const targets=qualified(before,n,-d).map(p=>p.v).concat(gaps.filter(g=>g.d===-d).map(g=>d>0?g.lo:g.hi))
      const target=targets.filter(v=>d*(v-r.c)>0&&!interim.some(b=>d*(extreme([b],-d)-v)>=0)).sort((a,b)=>d*(a-b))[0]
      const p={d,stop,target,poi,first:r.t}
      if(target==null)return {...p,wait:'4시간 목표 없음'}
      const invalid=b=>d*(extreme([b],d)-stop)<=0||d*(extreme([b],-d)-target)>=0
      if(d*(extreme([r],-d)-target)>=0||x.slice(i+1).some(invalid)||one.some(b=>b.t>x.at(-1).t&&invalid(b)))return {...p,wait:'무효화 가격 또는 목표 도달'}
      for(let j=i+1;j<x.length;j++){
        const {t,c:entry,o}=x[j]
        if(!breaks(x,j,-d)||breaks(y,j,-d)||d*(entry-o)<=0)continue
        return {...p,hit:{name:'15분 반대편 SMT',t},entry,rr:(target-entry)/(entry-stop),wait:j===21?'':'확인 이력'}
      }
      return {...p,wait:'15분 반대편 SMT 대기'}
    }
  }
  return {wait:'4시간 관심 구간 + 첫 SMT 대기'}
}
function qualified(rows,n,d){
  const pivots=[]
  for(let i=n;i<rows.length-n;i++){
    const v=extreme([rows[i]],-d)
    if(rows.slice(i-n,i+n+1).every((r,k)=>k===n||d*(extreme([r],-d)-v)<0))pivots.push({i,v})
  }
  return resting(rows,n,d).filter(({j})=>{
    const p=pivots.findLast(p=>p.i+n<=j)
    return p&&rows.slice(j+1).some(r=>d*(r.c-p.v)>0)
  })
}
function amdState(rows){
  const [a,b,c]=rows.slice(-3)
  for(const d of [1,-1]){
    const v=extreme([a],d)
    if(d*(extreme([b],d)-v)>=0||d*(b.c-v)<=0)continue
    if(d*(extreme([c],d)-extreme([b],d))<=0)continue
    if(d*(c.c-extreme([b],-d))>0)return side(d)+' C3 확장'
  }
  return 'C1 범위 → C2 스윕 → C3 돌파 대기'
}
function routePlan(h,hour,m,peer,one,n){
  const end=m.at(-1).t,last=one.at(-1)
  if(hour.at(-1).t!==Math.floor(end/3600000)*3600000||h.at(-1).t!==Math.floor(end/14400000)*14400000||peer.at(-1).t!==end||last.t<end||last.t>=end+900000)return {wait:'시간봉 동기화 대기'}
  const gaps=priceGaps(h)
  let out={wait:'4시간 FVG 첫 접촉 대기'}
  for(let i=hour.length-1;i>=hour.length-4;i--){
    const r=hour[i],prev=hour[i-1]
    const z=gaps.findLast(g=>{
      const t=h[g.i].t
      if(t>=r.t||g.touch!=null&&h[g.touch].t<=prev.t)return false
      const touched=b=>g.d>0?b.l<=g.hi:b.h>=g.lo
      return touched(r)&&!hour.slice(Math.max(0,i-4),i).some(b=>b.t>t&&touched(b))
    })
    if(!z)continue
    const d=z.d,stop=extreme([r],d),key=extreme([prev],d)
    out={d,poi:'4시간 FVG '+fmt(z.lo)+' – '+fmt(z.hi),wait:'1시간 스윕 회복 대기'}
    if(d*(stop-key)>=0||d*(r.c-key)<=0||d*(r.c-(d>0?z.lo:z.hi))<=0)continue
    out.stop=stop
    out.sweep=r.t
    const after=m.filter(b=>b.t>r.t)
    const live=one.filter(b=>b.t>end)
    if([...after,...live].some(b=>d*(extreme([b],d)-stop)<=0))return {...out,wait:'1시간 스윙 무효'}
    const a=m.filter(b=>b.t>r.t-900000*11),b=peer.filter(b=>b.t>r.t-900000*11)
    let count=0,prior=false
    if(a.length!==b.length||a.some((v,k)=>v.t!==b[k].t))return {...out,wait:'SMT 동기화 대기'}
    for(let k=11;k<a.length;k++){
      const swept=rows=>d*(extreme(rows.slice(k-10,k),d)-extreme([rows[k]],d))>0
      const diff=swept(a)!==swept(b)
      if(diff&&!prior&&++count===2){out.smt=a[k].t;break}
      prior=diff
    }
    if(!out.smt)return {...out,wait:'15분 2단계 SMT 대기 · '+count+'/2'}
    const target=qualified(h.filter(b=>b.t<=r.t),n,-d)[0]?.v
    if(target==null)return {...out,wait:'유효한 4시간 외부 목표 없음'}
    out.target=target
    if([r,...after,...live].some(b=>d*(extreme([b],-d)-target)>=0))return {...out,wait:'외부 목표 소진'}
    const hit=minuteShift(one,n).find(v=>v.d===d&&v.t>out.smt)
    if(!hit)return {...out,wait:'1분 CISD 대기'}
    const entry=one[hit.i].c
    return {...out,hit:{name:'CISD',t:hit.t},entry,rr:d*(target-entry)/(d*(entry-stop)),wait:last.t===hit.t?null:'확인 이력'}
  }
  return out
}
function liquidityPlan(m,one,n,d,ready,video){
  const gaps=priceGaps(m),end=m.length-1
  const edge=r=>extreme([r],d)
  for(let j=end;j>=Math.max(n*2+1,end-2);j--){
    if(video&&m[j].t!==video.smt)continue
    const c=m[j],prior=edge(m[j-1]),stop=edge(c)
    if(d*(prior-stop)<=0||d*(c.c-prior)<=0)continue
    const swept=qualified(m.slice(0,j),n,d).find(p=>d*(p.v-stop)>0&&d*(c.c-p.v)>0)
    const gap=gaps.find(z=>z.d===d&&z.touch===j&&c.c>= (d>0?z.lo:-Infinity)&&c.c<=(d<0?z.hi:Infinity))
    if(!swept&&!gap)continue
    const stage=2+end-j
    const plan={stage,stop,poi:swept?(d>0?'SSL ':'BSL ')+fmt(swept.v):'FVG '+fmt(gap.lo)+'–'+fmt(gap.hi)}
    const after=one.filter(r=>r.t>c.t)
    if([...m.slice(j+1),...after].some(r=>d*(edge(r)-stop)<=0))return {...plan,wait:'C2 무효'}
    const pivot=one.findLast(r=>r.t>m[j-1].t&&r.t<=c.t&&edge(r)===stop)
    if(!pivot||one.at(-1).t<m[end].t)return {...plan,wait:'1분 동기화 대기'}
    let from=pivot.t
    if(stage>2){
      const closed=one.filter(r=>r.t<=m[end].t)
      const p=resting(closed,n,d).find(p=>one[p.j].t>c.t)
      if(!p)return {...plan,wait:'새 보호 스윙 대기'}
      plan.stop=p.v
      if(one.slice(closed.length).some(r=>d*(edge(r)-p.v)<=0))return {...plan,wait:"보호 스윙 무효"}
      from=one[p.j+n].t
    }
    const last=one.at(-1)
    if(last.t!==m[end].t&&last.t>=m[end].t+900000)return {...plan,wait:'15분 동기화 대기'}
    const since=Math.max(from,ready,m[end-1].t+1)
    const signals=minuteShift(one,n).filter(x=>x.d===d&&x.t>=since).map(x=>({t:x.t,name:'CISD'}))
    if(!video)for(const z of inversions(one)){
      const t=one[z.flip].t
      if(z.d===d&&t>=since&&one[z.i].t>m[j-1].t&&one[z.i].t<=from)signals.push({t,name:'IFVG'})
    }
    const hit=signals.sort((a,b)=>b.t-a.t)[0]
    if(!hit)return {...plan,wait:video?'1분 CISD 종가 대기':'1분 CISD / IFVG 대기'}
    const at=Math.max(hit.t,m[end].t)
    const entry=one.find(r=>r.t===at)
    if(!entry)return {...plan,wait:'1분 동기화 대기'}
    const target=qualified(m,n,-d).find(p=>d*(p.v-entry.c)>0)
    if(!target)return {...plan,wait:'반대편 목표 없음'}
    const reached=one.some(r=>r.t>at&&d*(extreme([r],-d)-target.v)>=0)
    const swing=resting(one.filter(r=>r.t<from),n,-d)[0]?.v
    const mss=one.some(r=>r.t>=hit.t&&r.t<=at&&d*(r.c-swing)>0)
    const risk=d*(entry.c-plan.stop)
    if(risk<=0)return {...plan,wait:'무효화 가격 이탈'}
    return {...plan,hit,at,mss,entry:entry.c,rr:d*(target.v-entry.c)/risk,target:target.v,wait:reached?'목표 도달':at<last.t?'확인 이력':null}
  }
  return {wait:'15분 POI 접촉 및 반전 대기'}
}
function aggregateClosed(rows,count,step){
  const out=[]
  for(let i=count-1;i<rows.length;i++){
    if(rows[i].t%(count*step))continue
    const group=rows.slice(i-count+1,i+1)
    if(group.some((r,k)=>r.t!==rows[i].t-(count-1-k)*step))continue
    out.push({openTime:group[0].openTime,buy:group.reduce((v,b)=>v+b.buy,0),volume:group.reduce((v,b)=>v+b.volume,0),t:rows[i].t,o:group[0].o,c:rows[i].c,h:extreme(group,-1),l:extreme(group,1)})
  }
  return out
}
function twoSided(m){
  const base=m.slice(-16,-4),recent=m.slice(-4)
  if(base.length<12)return false
  const hi=extreme(base,-1),lo=extreme(base,1),span=hi-lo
  return span>0&&extreme(recent,-1)>hi&&extreme(recent,1)<lo&&
    recent.at(-1).c>lo&&recent.at(-1).c<hi&&Math.abs(recent.at(-1).c-base.at(-1).c)<=span*.35
}
function c3Setup(m,peer,d,t){
  const a=aggregateClosed(m,6,900000),b=aggregateClosed(peer,6,900000)
  const [c1,c2]=a.slice(-2),q=b.at(-1)
  if(!c1||!q||q.t!==c2.t||c2.t<t||m.at(-1).t-c2.t>=5400000)return {wait:'90분 C2 마감 대기'}
  const key=extreme([c1],d),stop=extreme([c2],d),target=extreme([c1],-d)
  if(d*(key-stop)<=0||d*(c2.c-key)<=0||d*(target-c2.c)<=0)return {wait:'C1 범위 스윕 및 C2 회복 대기'}
  const smt=divergence(a,b)
  return {start:c2.t,stop,target,psp:(c2.c-c2.o)*(q.c-q.o)<0,pair:smt?.count===2&&smt.d===d&&smt.t===c2.t}
}
function insidePlan(m,peer,one,n,bias,c3=false){
  const end=m.at(-1).t,day=Math.floor((end-1)/86400000)*86400000
  const previous=m.filter(r=>r.t>day-86400000&&r.t<=day)
  const mother=m.filter(r=>r.t>day-172800000&&r.t<=day-86400000)
  if(previous.length!==96||mother.length!==96)return {wait:'일봉 자료 대기'}
  if(extreme(previous,1)<=extreme(mother,1)||extreme(previous,-1)>=extreme(mother,-1))return {wait:'전일 인사이드 바 미형성'}
  if(!bias.d)return {wait:bias.gate}
  const {d,t}=bias,last=one.at(-1)
  const setup=c3?c3Setup(m,peer,d,t):{}
  if(setup.wait)return {...setup,first:t}
  const target=setup.target??extreme(previous,-d)
  const out={...setup,target,first:t}
  if(last.t<end||last.t>=end+900000)return {...out,wait:'1분 동기화 대기'}
  const live=one.filter(r=>r.t>end)
  const active=[...m.filter(r=>r.t>(setup.start??day)),...live]
  if(c3&&last.t>=setup.start+5400000)return {...out,wait:'C3 종료'}
  if(c3&&active.some(r=>d*(extreme([r],d)-setup.stop)<=0))return {...out,wait:'C2 극값 이탈'}
  if(active.some(r=>d*(extreme([r],-d)-target)>=0))return {...out,wait:c3?'C1 목표 소진':'전일 목표 소진'}
  const other=priceGaps(peer).filter(z=>z.d===d)
  for(const z of priceGaps(m).reverse()){
    if(z.d!==d||m[z.i-1].t<=(setup.start??t))continue
    const bar=m[z.i-1]
    if(d*(bar.c-bar.o)<.5*(bar.h-bar.l)||bar.h===bar.l)continue
    const match=other.find(g=>peer[g.i].t===m[z.i].t)
    if(!match)continue
    const a=m[z.touch]?.t,b=peer[match.touch]?.t
    if(!!a===!!b)continue
    out.smt=a||b
    out.poi='15분 FVG '+fmt(z.lo)+' – '+fmt(z.hi)
    out.stop=d>0?z.lo:z.hi
    if(z.fill!=null||match.fill!=null||live.some(r=>d*(extreme([r],d)-out.stop)<=0))return {...out,wait:'FVG 무효'}
    if(!a&&live.some(r=>d*(extreme([r],d)-(d>0?z.hi:z.lo))<=0))return {...out,wait:'접촉 괴리 소멸'}
    if(one[0].t>out.smt)return {...out,wait:'1분 확인 범위 초과'}
    const hit=minuteShift(one,n).find(x=>x.d===d&&x.t>out.smt&&one[x.k].t>=out.smt)
    if(!hit)return {...out,wait:c3?'2분 CISD 대기':'1분 CISD 대기'}
    const entry=one[hit.i].c,risk=d*(entry-out.stop)
    if(risk<=0)return {...out,wait:'진입 범위 이탈'}
    return {...out,entry,rr:d*(target-entry)/risk,hit:{name:'CISD',t:hit.t},wait:last.t===hit.t?null:'확인 이력'}
  }
  return {...out,wait:'확장 후 15분 FVG 접촉 괴리 대기'}
}
function cleanV(rows,signal){
  if(!signal)return false
  const {k,i,d,edge,v}=signal
  const leg=rows.slice(k,i+1)
  const pivot=leg.findLastIndex(r=>extreme([r],d)===edge)
  if(pivot<0||leg.length-pivot>5)return false
  const typical=rows.slice(Math.max(0,k-14),k)
  const range=typical.reduce((sum,r)=>sum+r.h-r.l,0)/(typical.length||1)
  const turn=rows[i]
  if(d*(v-edge)<range||d*(turn.c-turn.o)<.5*(turn.h-turn.l))return false
  const path=[edge,...leg.slice(pivot).map(r=>r.c)]
  const distance=path.slice(1).reduce((sum,p,j)=>sum+Math.abs(p-path[j]),0)
  return distance>0&&d*(turn.c-edge)>=.7*distance
}
function stopGap(h,m,one,d,stop){
  if(stop==null||!d)return null
  const recent=[...m.filter(r=>r.t>h.at(-1).t),...one.filter(r=>r.t>m.at(-1).t)]
  return priceGaps(h).findLast(z=>z.d===d&&z.fill==null&&stop>=z.lo&&stop<=z.hi&&
    !recent.some(r=>d*(extreme([r],d)-(d>0?z.lo:z.hi))<=0))
}
function evaluateLiquidity(mode,n,h,h2,m,m2,one,five,hour,two,pending){
  const cycle=mode==='cycle',route=mode==='route',c3=mode==='c3'
  const execution=cycle?five:c3?(two.length>=20?two:null):one
  const a=divergence(h,h2),b=divergence(m,m2),s=minuteShift(one,n).at(-1),session=sessions(m)
  const bar=h.at(-1),body=(bar.c-bar.o)/(bar.h-bar.l||1)
  const retest=s&&one.slice(s.i+1).find(r=>r.l<=s.v&&r.h>=s.v)
  const reverse=mode==='reverse'
  const inside=c3||mode==='inside'
  const video=inside||cycle||mode==='video'?videoSetup(m,m2):null
  const strict=true
  const bias=video?video.d:strict?(a?.count===2&&b?.count===2&&a.d===b.d?a.d:0):Math.sign(body)
  const gate=c3&&!execution?"2분 자료 대기":pending? "시세 갱신 대기":inside||cycle||route||reverse?'':video?video.gate:strict&&(!a||!b)?'비교 시각 불일치':strict&&!bias?'2단계 SMT 일치 대기':body*bias<.5?'4시간 몸통 확인 대기':strict&&b.t<a.t?'15분 재확인 대기':''
  const plan=gate?{wait:gate}:reverse?reversePlan(h,m,m2,one,n):inside?insidePlan(m,m2,execution,n,video,c3):route?routePlan(h,hour,m,m2,one,n):cycle?cyclePlan(m,m2,five,n,video):liquidityPlan(m,one,n,bias,video?video.psp:Math.max(bar.t,strict?b.t:0),video)
  const d=route||reverse?plan.d:bias
  const isCisd=plan.hit?.name.includes('CISD')
  const clean=isCisd&&cleanV(execution,minuteShift(execution,n).find(x=>x.t===plan.hit.t&&x.d===d))
  if(isCisd&&!clean&&(!plan.wait||plan.wait==='확인 이력'))plan.wait='V자 반전 미충족 · 후보 제외'
  const conflict=stopGap(h,m,one,d,plan.stop)
  const chop=twoSided(m)
  if(chop&&!plan.wait)plan.wait='양방향 스윕 후 횡보 · 진입 보류'
  return {a,b,s,session,body,retest,reverse,inside,video,plan,d,isCisd,clean,conflict,chop}
}
let signalCache={}
function liquiditySignals(mode,n,peer,h,h2,m,m2,one,five,hour,two){
  const key=[coin,peer,mode,n,true,...[h,h2,m,m2,one,five,hour].map(r=>r?.at(-1)?.t)].join('/')
  if(signalCache.key===key)return signalCache.signals
  const signals=[]
  const clock=mode==='cycle'?five:mode==='c3'?two:mode==='reverse'?m:one
  const f=five||aggregateClosed(one,5,60000),hr=hour||aggregateClosed(m,4,900000)
  const modes=['video','cycle','route','inside','c3','reverse','classic']
  // Only replay closes capable of confirming the selected setup.
  const candidates=new Set(minuteShift(clock,n).map(v=>v.t))
  if(mode==='classic')for(const z of inversions(one))candidates.add(one[z.flip].t)
  if(mode==='classic'||mode==='video')for(const b of m)candidates.add(b.t)
  for(const {t} of clock.slice(-120)){
    if(mode!=='reverse'&&!candidates.has(t))continue
    if(mode==='reverse'){
      const i=m.findIndex(r=>r.t===t)
      if(i<10||![1,-1].some(d=>d*(extreme([m[i]],d)-extreme(m.slice(i-10,i),d))<0))continue
    }
    const rows=[h,h2,m,m2,one,f,hr,two].map(arr=>arr.filter(b=>b.t<=t))
    const [H,P,M,Q,O,F,R,T]=rows
    if(Math.min(H.length,P.length,M.length,Q.length)<30||M.at(-1).t!==Q.at(-1).t||H.at(-1).t!==P.at(-1).t)continue
    function confirmed(id){
      if(id!=='reverse'&&id!=='cycle'&&O.length<20)return
      if(id==='route'&&R.length<20||id==='cycle'&&F.length<20||id==='c3'&&T.length<20)return
      const clock=id==='cycle'?F:id==='c3'?T:id==='reverse'?M:O
      if(clock.at(-1)?.t!==t)return
      const {plan,d}=evaluateLiquidity(id,n,...rows,false)
      if(d&&plan.hit&&!plan.wait&&(plan.at??plan.hit.t)===t)return {t,d,entry:plan.entry,name:plan.hit.name}
    }
    const hit=confirmed(mode)
    if(!hit)continue
    hit.star=modes.some(id=>id!==mode&&confirmed(id)?.d===hit.d)
    signals.push(hit)
  }
  signalCache={key,signals}
  return signals
}
const side=d=>d>0?'롱':'숏'
const cache=new Map()
function closed(d){
 return (d.past?d.bars:d.bars.slice(0,-1)).map(([openTime,o,h,l,c,volume,end])=>
  ({openTime,o,h,l,c,volume,t:end==null?openTime+900000:end+1}))
}
function series(symbol,period){
 const key=symbol+period,old=cache.get(key)
 if(old && old.until>Date.now())return old
 const item={until:Infinity}
 cache.set(key,item)
 candles(symbol,period).then(d=>{
  item.rows=closed(d)
  item.until=d.end+1
 }).catch(()=>{
  item.error=true
  item.until=Date.now()+10000
 }).finally(()=>{if($('liquidity').checked)draw()})
 return item
}
function overlay(d,n){
 const bars=closed(d),start=d.bars.length-n
 const events=inversions(bars).filter(z=>z.flip>=start).slice(-5)
 const shifts=minuteShift(bars,3).filter(s=>s.i>=start).slice(-4)
 const targets=[-1,1].map(dir=>qualified(bars,3,dir)[0]).filter(Boolean)
 const levels=targets.map(t=>t.v).concat(events.flatMap(z=>[z.lo,z.hi]))
 const marks=new Map()
 let note='과거 자료 · 매매 신호 제외'
 if(!d.past){
  const peer=coin==='BTC'?'ETH':'BTC'
  const src=[series(coin,'4h'),series(peer,'4h'),series(coin,'15m'),series(peer,'15m'),series(coin,'1m')]
  note='Liquidity · '+peer+' 비교 · '
  if(src.some(s=>s.error))note+='매매 신호 조회 실패'
  else if(src.some(s=>!s.rows))note+='매매 신호 조회 중'
  else{
   const rows=src.map(s=>s.rows)
   const signals=liquiditySignals('video',3,peer,...rows,null,null,aggregateClosed(rows[4],2,60000))
   for(const hit of signals){
    const i=bars.findIndex(r=>r.t>=hit.t)
    if(i<start||hit.t<=bars[i].openTime)continue
    const key=i+'/'+hit.d
    if(!marks.has(key))marks.set(key,{i,d:hit.d,count:0})
    const mark=marks.get(key)
    mark.count++
    mark.star ||= hit.star
   }
   const last=signals.at(-1)
   note+=last?(last.d>0?'BUY ':'SELL ')+time(last.t,true)+' KST · '+fmt(last.entry)+(last.t>bars.at(-1).t?' (마감 대기)':''):'최근 확정 신호 없음'
  }
 }
 const info=$('liquidityInfo')
 if(info.textContent!==note)info.textContent=note
 return {events,shifts,targets,levels,marks,bars,start,live:d.past?null:d.bars.at(-1)}
}
function paint({events,shifts,targets,marks,bars,start,live},{ctx,w,h,x,y,line,text}){
 ctx.save()
 ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
 ctx.font='11px system-ui'
 const X=i=>Math.max(0,x(i-start))
 const labels=[]
 const occupied=[]
 function label(s,u,v,c){
  const width=ctx.measureText(s).width
  const left=Math.max(0,Math.min(w-width,u-width/2))
  if(v<10||v>h-2||occupied.some(([l,r,t])=>left<r+3&&left+width>l-3&&Math.abs(t-v)<14))return
  occupied.push([left,left+width,v])
  text(s,left,v,c)
 }
 for(const z of events){
  const a=X(z.i-2),b=X(z.flip),c=z.d>0?'#33cfb2':'#ff657b',v=y(z.d>0?z.hi:z.lo)
  ctx.fillStyle=c+'2e'
  ctx.fillRect(a,y(z.hi),b-a,Math.max(2,y(z.lo)-y(z.hi)))
  line(a,v,b,v,c,[4,3])
  labels.push(['IFVG',b,v-6,c])
 }
 for(const s of shifts){
  line(X(s.k),y(s.v),X(s.i),y(s.v),'#bb98ff')
  labels.push(['CISD',X(s.i),y(s.v)-6,'#bb98ff'])
 }
 for(const t of targets){
  const upper=t.v>bars.at(-1).c,c=upper?'#ffbf6e':'#66c9ff'
  const crossed=live&&(upper?live[2]>t.v:live[3]<t.v)
  line(X(t.j),y(t.v),w,y(t.v),c,[6,3])
  label((upper?'BSL ':'SSL ')+fmt(t.v)+(crossed?' 잠정 돌파':''),w,y(t.v)-5,c)
 }
 for(const {i,d,count,star} of [...marks.values()].reverse()){
  const up=d>0,c=up?'#4de2b9':'#ff7489',v=y(up?bars[i].l:bars[i].h)+(up?14:-10)
  text(up?'▲':'▼',X(i)-5,v,c)
  label((star?'★ ':'')+(up?'BUY':'SELL')+(count>1?' ×'+count:''),X(i),v+(up?13:-13),c)
 }
 for(const item of labels.sort((a,b)=>b[1]-a[1]))label(...item)
 ctx.restore()
}
return {overlay,paint}
})()
