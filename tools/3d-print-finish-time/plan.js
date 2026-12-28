import {calculate,calendar,dial,duration,lineTime,stamp,slackMessage,verdict,receipt,PlanError} from './schedule.js'

const $=id=>document.getElementById(id)
const ids=['A','B']
const fields=['startDate','startTime','dueDate','dueTime','gap','finish',...ids.flatMap(id=>['Hours','Min','Sec','Count'].map(key=>id+key))]
const state={A:{},B:{}}
const values=()=>({...Object.fromEntries(fields.map(key=>[key,$(key).value.trim()])),compare:$('compare').checked})
const set=(id,txt)=>{$(id).textContent=txt}
const build=(tag,txt,cls)=>{
  const el=document.createElement(tag)
  if(txt!==undefined)el.textContent=txt
  if(cls)el.className=cls
  return el
}
const same=(a,b,keys)=>keys.every(key=>a[key]===b[key])
const example={startTime:'13:30',dueTime:'17:00',gap:'5',finish:'10',AHours:'1',AMin:'42',ASec:'25',ACount:'1',BHours:'0',BMin:'54',BSec:'43',BCount:'2',compare:true}
let exampleShown=true
const nextMinute=()=>Math.floor(Date.now()/60000)*60+60
function useDate(key,t){
  $(key+'Date').value=calendar(t)
  $(key+'Time').value=dial(t).slice(0,5)
}
function applyTime(id,n){
  $(id+'Hours').value=n===null?'':String(Math.floor(n/3600))
  $(id+'Min').value=n===null?'':String(Math.floor(n/60)%60)
  $(id+'Sec').value=n===null?'':String(n%60)
}
function stop(id){
  const task=state[id]
  if(task.worker)task.worker.terminate()
  clearTimeout(task.timer)
  delete task.worker
  delete task.timer
}
function clear(id){
  stop(id)
  state[id]={}
  const file=$(id+'file')
  file.value=''
  $(id+'which').hidden=true
  $(id+'cancel').hidden=true
  $(id+'plate').replaceChildren()
  $('plan'+id).classList.remove('drag')
  set(id+'status','')
}
function setup(demo){
  exampleShown=demo
  ids.forEach(clear)
  const now=nextMinute()
  for(const k of fields)$(k).value=example[k]??calendar(now)
  $('compare').checked=demo
  if(!demo){
    useDate('start',now)
    useDate('due',now+4*3600)
    applyTime('A',0)
    applyTime('B',0)
    $('BCount').value='1'
  }
  render()
}
function graphic(p,r,last){
  const svg=(name,attrs={})=>{
    const tag=document.createElementNS('http://www.w3.org/2000/svg',name)
    for(const [key,value] of Object.entries(attrs))tag.setAttribute(key,value)
    return tag
  }
  const track=svg('svg',{viewBox:'0 0 1004 72',preserveAspectRatio:'none','aria-hidden':'true',focusable:'false'})
  const pos=t=>2+1000*(t-r.start)/(last-r.start)
  for(const [k,s] of [p.normal,p.extra].entries()){
    const y=6+k*34
    track.append(svg('rect',{class:'base',x:2,y,width:1000,height:25}))
    for(const x of s.blocks){
      const a=pos(x.from),b=pos(x.to)
      track.append(svg('rect',{class:x.type,x:a,y,width:b-a,height:25}))
      if(x.index>1&&r.gap===0)track.append(svg('line',{class:'splitline',x1:a,y1:y,x2:a,y2:y+25}))
    }
  }
  const pickup=pos(r.due)
  track.append(svg('line',{class:'marker',x1:pickup,y1:1,x2:pickup,y2:71}))
  return track
}
function planRow(parent,name,first,second){
  const row=build('tr'),head=build('th',name)
  head.scope='row'
  row.append(head,build('td',first),build('td',second))
  parent.append(row)
}
function showPlan(p,r,last,show){
  const block=build('div',undefined,'track'),head=build('div',undefined,'planLead')
  head.append(build('h3','Plan '+p.id),build('span',p.runs+' × '+duration(p.run)))
  block.append(head)
  const bar=build('div',undefined,'bars'),names=build('div')
  names.append(build('span','As planned'),build('span','One retry'))
  bar.append(names,graphic(p,r,last))
  block.append(bar)
  const table=build('table')
  table.setAttribute('aria-label','Times for plan '+p.id)
  const thead=build('thead'),tr=build('tr')
  for(const label of ['Local time','As planned','One retry']){
    const cell=build('th',label)
    cell.scope='col'
    tr.append(cell)
  }
  thead.append(tr)
  const body=build('tbody')
  planRow(body,'Printer stops',show(p.normal.end),show(p.extra.end))
  planRow(body,'Ready',show(p.normal.ready),show(p.extra.ready))
  planRow(body,'Last start',show(p.cutoff),show(p.latest))
  table.append(thead,body)
  block.append(table)
  const margin=build('p','With one retry, '+slackMessage(p.slack)+'.',p.slack<0?'late':'early')
  block.append(margin)
  return block
}
function render(){
  const v=values(),demo=exampleShown&&same(v,example,Object.keys(example))&&v.startDate===v.dueDate
  $('planB').hidden=!v.compare
  $('planB').disabled=!v.compare
  $('exampleInfo').hidden=!demo
  for(const id of ids)$(id+'example').hidden=!(demo&&!state[id].source)
  $('tracks').replaceChildren()
  $('valid').hidden=true
  $('save').disabled=true
  $('problem').hidden=true
  set('saved','')
  $('inline').hidden=true
  for(const key of fields){
    $(key).removeAttribute('aria-invalid')
    $(key).removeAttribute('aria-describedby')
  }
  try{
    for(const id of ids)if(id==='A'||v.compare){
      const issue=state[id].issue
      if(issue)throw new PlanError('Plan '+id+'. '+issue)
    }
    const r=calculate(v)
    const show=t=>r.change||calendar(t).slice(0,4)!==calendar(r.start).slice(0,4)?stamp(t):lineTime(t,r.start)
    const last=Math.max(r.due,...r.plans.map(p=>p.extra.ready))
    set('range','Start '+show(r.start)+'  →  Pickup '+show(r.due))
    set('headline',verdict(r))
    const brief=r.plans.map(p=>'Plan '+p.id+' at '+show(p.extra.ready)).join(' · ')
    $('short').classList.remove('warning')
    $('short').replaceChildren(build('strong',verdict(r)),build('span',brief+' with one retry.'))
    $('clocks').hidden=!r.change
    for(const p of r.plans)$('tracks').append(showPlan(p,r,last,show))
    $('valid').hidden=false
    $('save').disabled=false
    return r
  }catch(error){
    set('problem',error instanceof PlanError?error.message:'Check the plate times and try again.')
    if(error.field){
      $(error.field).setAttribute('aria-invalid','true')
      $(error.field).setAttribute('aria-describedby','problem')
    }
    $('short').classList.add('warning')
    set('short',$('problem').textContent)
    set('inline',$('problem').textContent)
    $('inline').hidden=false
    $('problem').hidden=false
    return null
  }
}
function describe(id,issue){
  state[id].issue=issue
  set(id+'status',issue)
  render()
}
function failed(id,issue){
  stop(id)
  applyTime(id,null)
  describe(id,issue)
}
function choose(id,selected){
  const task=state[id],row=task.list[selected]
  if(!row){
    applyTime(id,null)
    describe(id,'Select one plate or enter a time manually.')
    return
  }
  task.issue=''
  applyTime(id,row.total)
  const title=row.index===null?'G-code header':'Plate '+row.index
  const compared=row.model===null?'':'. Model alone '+duration(row.model)
  set(id+'status',title+' · Total '+duration(row.total)+compared+'. Check against your slicer.')
  render()
}
function loadFile(id,files){
  if(!files.length)return
  const file=files[0],count=files.length
  exampleShown=false
  clear(id)
  const task=state[id]
  task.source=true
  $(id+'cancel').hidden=false
  applyTime(id,null)
  if(count!==1){failed(id,'Drop just one file on a plan.');return}
  describe(id,'Reading the slice on this device…')
  const unsupported='Could not open a file in this browser. Enter the total manually.'
  try{
    const worker=new Worker('./open.js',{type:'module'})
    task.worker=worker
    task.timer=setTimeout(()=>{if(task.worker===worker)failed(id,'Reading took too long. Type the total time instead.')},12000)
    worker.onerror=e=>{e.preventDefault();if(task.worker===worker)failed(id,unsupported)}
    worker.onmessage=({data})=>{
      if(task.worker!==worker||state[id]!==task)return
      stop(id)
      if(data.error||!data.results?.length){failed(id,data.error||unsupported);return}
      task.list=data.results
      if(task.list.length===1){choose(id,0);return}
      const select=$(id+'plate')
      select.append(new Option('Choose a plate',''))
      task.list.forEach((row,i)=>select.append(new Option('Plate '+row.index+' · '+duration(row.total),String(i))))
      $(id+'which').hidden=false
      describe(id,'Select one plate or enter a time manually.')
    }
    worker.postMessage(file)
  }catch{failed(id,unsupported)}
}
for(const id of ids){
  const wrap=$('plan'+id)
  $(id+'open').onclick=()=>$(id+'file').click()
  $(id+'file').onchange=e=>loadFile(id,e.target.files)
  $(id+'cancel').onclick=()=>{
    const pending=state[id].issue
    clear(id)
    if(pending)applyTime(id,0)
    render()
    $(id+'Hours').focus()
  }
  $(id+'plate').onchange=e=>choose(id,e.target.value)
  wrap.ondragover=e=>{e.preventDefault();wrap.classList.add('drag')}
  wrap.ondragleave=e=>{if(!wrap.contains(e.relatedTarget))wrap.classList.remove('drag')}
  wrap.ondrop=e=>{e.preventDefault();wrap.classList.remove('drag');loadFile(id,e.dataTransfer.files)}
}
for(const kind of ['dragover','drop'])document.addEventListener(kind,e=>e.preventDefault())
for(const key of fields){
  $(key).oninput=()=>{
    exampleShown=false
    if(/^[AB](Hours|Min|Sec)$/.test(key)&&state[key[0]].source){
      const id=key[0]
      clear(id)
      for(const k of ['Hours','Min','Sec'])if(id+k!==key&&!$(id+k).value)$(id+k).value='0'
    }
    render()
  }
}
$('compare').onchange=()=>{
  if(!$('compare').checked&&state.B.source){
    clear('B')
    applyTime('B',0)
  }
  render()
}
$('inputs').onsubmit=e=>{e.preventDefault();render()}
$('now').onclick=()=>{exampleShown=false;useDate('start',nextMinute());render()}
$('new').onclick=()=>{setup(false);$('AHours').focus()}
$('exampleLoad').onclick=()=>setup(true)
$('save').onclick=()=>{
  const r=render()
  if(!r)return
  const file=new Blob([receipt(r)],{type:'text/plain;charset=utf-8'})
  const a=build('a')
  a.href=URL.createObjectURL(file)
  a.download='print-schedule-'+calendar(r.start)+'.txt'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
  set('saved','Schedule prepared. Check your downloads.')
}
set('zone','Local time · '+(Intl.DateTimeFormat().resolvedOptions().timeZone||'device clock').replaceAll('_',' '))
setup(true)
$('app').hidden=false
$('fallback').hidden=true
