// Times in this module are integer seconds. Convert to local time only at the edges.
const minute=60,day=86400
export class PlanError extends Error{
  constructor(text,field=''){super(text);this.field=field}
}
export function expect(ok,text,field){if(!ok)throw new PlanError(text,field)}
const pad=n=>String(n).padStart(2,'0')
export const calendar=t=>{const d=new Date(t*1000);return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')}
export const dial=t=>{const d=new Date(t*1000);return [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':')}
export function offset(t){
  const n=-new Date(t*1000).getTimezoneOffset(),a=Math.abs(n)
  return 'UTC'+(n<0?'-':'+')+pad(Math.floor(a/60))+':'+pad(a%60)
}
export const stamp=t=>calendar(t)+' '+dial(t)+' '+offset(t)
export function lineTime(t,start){
  const d=new Date(t*1000)
  const ds=calendar(t)===calendar(start)?'':d.toLocaleDateString('en-US',{month:'short',day:'numeric'})+' '
  return ds+dial(t)
}
export function local(date,time,name='start'){
  const part=name==='start'?'start':'pickup'
  expect(/^(20\d{2})-\d{2}-\d{2}$/.test(date),'Choose a '+part+' date from 2000 through 2099.',name+'Date')
  expect(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),'Enter a '+part+' time in hours and minutes.',name+'Time')
  const [y,m,d]=date.split('-').map(Number),[h,n]=time.split(':').map(Number)
  const mid=new Date(y,m-1,d,12,0,0,0)
  expect(calendar(mid.getTime()/1000)===date,'Check the '+part+' date. That day does not exist here.',name+'Date')
  const base=new Date(y,m-1,d,h,n,0,0).getTime()/1000
  const matches=t=>calendar(t)===date&&dial(t)===time+':00'
  expect(matches(base),'That '+part+' time is skipped by a local clock change. Choose a different time.',name+'Time')
  // A fall-back transition can map one wall time to two different instants.
  // Try both neighboring offsets, including zones with a 30-minute change.
  const civil=Date.UTC(y,m-1,d,h,n)/1000
  for(const at of [base-2*day,base+2*day]){
    const candidate=civil+new Date(at*1000).getTimezoneOffset()*minute
    expect(candidate===base||!matches(candidate),'That '+part+' time occurs twice when the clock changes. Choose an unambiguous time.',name+'Time')
  }
  return base
}
export function duration(n){
  let t=Math.abs(n),m=Math.floor(t/60),h=Math.floor(m/60)
  return [h?h+' h':'',m%60?(m%60)+' min':'',t%60||!m?t%60+' s':''].filter(Boolean).join(' ')
}
export function integer(v,max,key,what,min=0){
  expect(typeof v==='string'&&/^\d{1,5}$/.test(v)&&Number(v)>=min&&Number(v)<=max,'Use a whole number from '+min+' to '+max+' for '+what+'.',key)
  return Number(v)
}
export function spec(values,id){
  const n=(p,cap,word,min=0)=>integer(values[id+p],cap,id+p,'plan '+id+' '+word,min)
  const runs=n('Count',99,'plate count',1)
  const run=n('Hours',999,'hours')*3600+n('Min',59,'minutes')*60+n('Sec',59,'seconds')
  expect(run>0,'Enter a nonzero time for one plate in plan '+id+'.',id+'Hours')
  return {id,runs,run}
}
export function timeline(plan,start,gap,finish,retry=false){
  const {id,runs,run}=plan
  const num=runs+Number(retry),blocks=[]
  // Model one full extra attempt at the end. If a different identical plate fails,
  // the total is unchanged as long as the same gap applies after every plate.
  let t=start
  for(let k=0;k<num;k++){
    if(k&&gap){blocks.push({type:'gap',from:t,to:t+gap});t+=gap}
    blocks.push({type:k===runs?'retry':'run',index:k+1,from:t,to:t+run})
    t+=run
  }
  const end=t
  if(finish){blocks.push({type:'finish',from:t,to:t+finish});t+=finish}
  return {id,blocks,end,ready:t,elapsed:t-start}
}
export function calculate(v){
  const start=local(v.startDate,v.startTime),due=local(v.dueDate,v.dueTime,'due')
  expect(due>start,'Pickup must follow the start. For an overnight job, check the pickup date.','dueTime')
  expect(due-start<=366*day,'Set pickup within 366 days of the start.','dueDate')
  const gap=integer(v.gap,1440,'gap','minutes between plates')*60
  const finish=integer(v.finish,1440,'finish','minutes after the last plate')*60
  const options=v.compare?['A','B']:['A']
  const plans=options.map(id=>{
    const p=spec(v,id)
    const normal=timeline(p,start,gap,finish),extra=timeline(p,start,gap,finish,true)
    expect(extra.elapsed<=366*day,'Plan '+id+' exceeds 366 days including a retry. Check the plate count and run time.',id+'Count')
    return {...p,normal,extra,slack:due-extra.ready,latest:due-extra.elapsed,cutoff:due-normal.elapsed}
  })
  const crossings=new Set([start,due])
  for(const p of plans){
    crossings.add(p.latest);crossings.add(p.cutoff)
    for(const track of [p.normal,p.extra])for(const block of track.blocks)crossings.add(block.to)
  }
  const change=new Set([...crossings].map(offset)).size>1
  return {start,due,gap,finish,plans,change}
}
export function slackMessage(n){
  return n===0?'right at pickup':n>0?duration(n)+' early':duration(n)+' late'
}
export function verdict({plans}){
  if(plans.length===1){
    const a=plans[0]
    if(a.slack<0 && a.slack+a.extra.elapsed-a.normal.elapsed<0)return 'Even a clean run finishes late.'
    return 'With one retry, ready '+slackMessage(a.slack)+'.'
  }
  const [a,b]=plans
  if(a.slack===b.slack)return 'Both plans finish '+slackMessage(a.slack)+' with one retry.'
  const plan=a.slack>b.slack?a:b,other=plan===a?b:a
  if(plan.slack<0)return 'Neither plan fits a full retry. '+plan.id+' is closer.'
  if(other.slack<0)return 'Only '+plan.id+' has time for a full retry.'
  return 'Both fit a retry. '+plan.id+' leaves '+duration(plan.slack-other.slack)+' more.'
}
export function receipt(result){
  const {start,due,gap,finish,plans}=result
  const rows=['3D PRINT JOB  /  ONE PRINTER',verdict(result),'',
    'Start   '+stamp(start),'Pickup  '+stamp(due),
    'Between plates  '+duration(gap),'After last run  '+duration(finish),
    'Each plan is a separate way to make the order.','All plates in one plan have the same duration.']
  for(const p of plans){
    rows.push('','PLAN '+p.id+'  /  '+p.runs+' x '+duration(p.run)+' per plate',
      'Last start without a retry  '+stamp(p.cutoff),'Last start with one retry   '+stamp(p.latest))
    for(const row of [p.normal,p.extra]){
      rows.push('',row===p.extra?'With one full repeat':'Without a repeat')
      for(const x of row.blocks){
        const word=x.type==='run'?'Plate '+x.index:x.type==='retry'?'Extra run':x.type==='gap'?'Turnaround':'Finishing'
        rows.push(word.padEnd(12)+stamp(x.from)+'  to  '+stamp(x.to))
      }
      rows.push('Printer stops  '+stamp(row.end),'Ready          '+stamp(row.ready)+'  ('+slackMessage(due-row.ready)+')')
    }
  }
  rows.push('','Estimates only. Check the plate totals and allow for pauses, staffing and other delays.',
    'No live printer connection. No file names or printer instructions are included.',
    'https://brianandtegan.com/tools/3d-print-finish-time/','')
  return rows.join('\r\n')
}
