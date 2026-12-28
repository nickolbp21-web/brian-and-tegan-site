import {letter} from './read.js'
import {compare,keyHint} from './match.js'
import {report} from './report.js'
import {Notice} from './package.js'

const $=name=>document.getElementById(name)
const show=(el,yes=true)=>{el.hidden=!yes}
const say=(el,s)=>{el.textContent=s;show(el,!!s)}
function el(tag,content,cls){
  const item=document.createElement(tag)
  if(content!=null)item.textContent=content
  if(cls)item.className=cls
  return item
}
function options(select,values,empty,skip=[]){
  const list=empty?[new Option(empty,'-1')]:[]
  values.forEach((t,i)=>{if(!skip.includes(i))list.push(new Option(t,''+i))})
  select.replaceChildren(...list)
}
const columns=table=>table.head.names.map((name,i)=>letter(i)+' · '+name)
const which=(side,name)=>$((side?'b':'a')+name)
const blank=()=>({file:null,worker:null,timer:0,table:null})
const state=[blank(),blank()]
let single=false,result=null,filter='all',page=0,example='',fields=[]
const PAGE=20
function invalidate(){
  result=null
  show($('log'),false)
  for(const id of ['grid','counts','resultTitle','conclusion','warnings','matchBy','kind'])$(id).replaceChildren()
  say($('saved'),'');say($('error'),'')
}
function stop(n){
  const s=state[n]
  if(s.worker)s.worker.terminate()
  clearTimeout(s.timer);s.worker=null;s.timer=0
}
function resetSide(n){
  const q=id=>which(n,id)
  stop(n);state[n]=blank()
  q('File').value='';q('Sep').value='auto';q('Header').value=''
  for(const id of ['Key','Key2','Sheet'])q(id).replaceChildren()
  for(const id of ['SheetBox','Options'])show(q(id),false)
  q('Info').textContent='';q('Info').className='read'
  q('Name').textContent='or drop a file here'
  q('Choose').textContent=n?'Choose updated':single?'Choose workbook':'Choose original'
}
function clearMatch(){
  invalidate()
  fields=[];$('mapList').replaceChildren()
  show($('match'),false)
  for(const id of ['matchNote','hint','fieldCount'])$(id).textContent=''
  $('mapping').open=false;$('extra').checked=false;show($('second'),false)
  for(const n of [0,1])for(const key of ['Key','Key2'])which(n,key).replaceChildren()
}
function modes(one){
  single=one
  $('one').setAttribute('aria-pressed',String(one));$('two').setAttribute('aria-pressed',String(!one))
  for(const id of ['aTitle','bTitle'])$(id).textContent=(id==='aTitle'?'Before':'After')+(one?' sheet':'')
  $('aFile').accept=one?'.xlsx':'.xlsx,.csv,.tsv'
  show($('bDrop'),!one);show($('helpMode'),one)
}
function clear(one){
  modes(one);resetSide(0);resetSide(1)
  clearMatch();show($('clear'),false);show($('samples'))
  demo('roster')
}
function modeTo(one){
  if(single===one)return
  const file=state[0].file
  clear(one)
  if(file&&/\.xlsx$/i.test(file.name))start(0,file)
}
function start(n,file){
  if(!file)return
  if(single&&!/\.xlsx$/i.test(file.name)){
    resetSide(0);resetSide(1);clearMatch();show($('samples'),false);show($('clear'))
    say($('error'),'Choose an XLSX workbook with two worksheets, or switch to Two files for CSV or TSV.')
    return
  }
  example=''
  if(single){resetSide(1);resetSide(0)}
  else resetSide(n)
  show($('clear'));show($('samples'),false)
  state[n].file=file
  which(n,'Name').textContent=file.name;which(n,'Choose').textContent='Replace '+(single?'workbook':n?'updated':'original')
  read(n)
}
function read(n){
  const q=id=>which(n,id),s=state[n]
  const file=s.file
  if(!file)return
  clearMatch();stop(n);s.table=null
  const isBook=/\.xlsx$/i.test(file.name)
  show(q('Options'));show(q('SepBox'),!isBook)
  q('Info').className='read'
  const fail=message=>{
    stop(n);s.table=null;q('Info').textContent=message;q('Info').className='read problem'
  }
  if(!q('Header').checkValidity()){fail('Use a whole row number starting at 1.');return}
  q('Info').textContent='Reading on this device…'
  const selection=Number(q('Sheet').value||0)
  const unavailable='This browser could not start the local reader. Try a current browser with workers enabled.'
  let worker
  try{worker=new Worker(new URL('./reader.js',import.meta.url),{type:'module'})}
  catch{fail(unavailable);return}
  s.worker=worker
  s.timer=setTimeout(()=>{if(s.worker===worker)fail('Reading took too long. Export just the table to UTF-8 CSV and try again.')},25000)
  worker.onerror=()=>{if(s.worker===worker)fail(unavailable)}
  worker.onmessage=({data})=>{
    if(s.worker!==worker)return
    if(data.sheets){
      const {names,omitted}=data.sheets
      options(q('Sheet'),names);q('Sheet').value=String(selection);show(q('SheetBox'))
      s.omitted=omitted
      if(single&&!n&&!state[1].file){
        if(names.length<2){
          say($('hint'),'This file has one visible worksheet. Use Two files to compare it with another file.')
          return
        }
        state[1].file=file
        options($('bSheet'),names);$('bSheet').value='1';show($('bSheetBox'))
        read(1)
      }
      return
    }
    if(data.error){fail(data.error);return}
    stop(n)
    const t=s.table=data.result
    let info=t.rows.length.toLocaleString('en-US')+' rows · '+t.head.names.length+' columns · headings in row '+t.head.n
    if(t.head.trimmed)info+=' · Trimmed outer spaces on '+t.head.trimmed+' heading'+(t.head.trimmed===1?'':'s')
    if(t.separator)info+=' · '+t.separator
    if(t.hidden||t.head.hidden||t.hiddenCols)info+=' · Includes hidden cells'
    if(s.omitted)info+=' · Only visible worksheets listed'
    if(t.formulas)info+=' · '+t.formulas+' formula cells'
    if(t.dates)info+=' · '+t.dates+' date cells'
    q('Info').textContent=info
    if(state.every(s=>s.table))setup()
    else if(!single&&isBook&&q('Sheet').options.length>1&&!n&&!state[1].file){
      say($('hint'),'Comparing tabs in this workbook? Choose Two sheets in one file above.')
    }
  }
  worker.postMessage({file,selection,header:Number(q('Header').value||0),separator:q('Sep').value})
}
function setup(){
  if(single&&$('aSheet').value===$('bSheet').value){
    say($('hint'),'Select two different worksheets to compare.');return
  }
  say($('hint'),'')
  const hints=state.map(s=>keyHint(s.table.head.names))
  if(hints[0]!==-1){
    const exact=state[1].table.head.names.indexOf(state[0].table.head.names[hints[0]])
    if(exact!==-1)hints[1]=exact
  }
  for(const n of [0,1]){
    for(const key of ['Key','Key2'])options(which(n,key),columns(state[n].table),'Choose a column')
    which(n,'Key').value=String(hints[n])
  }
  show($('match'));pairFields()
}
const selected=()=>($('extra').checked?['Key','Key2']:['Key']).map(id=>[0,1].map(n=>Number(which(n,id).value)))
const mapped=()=>fields.filter(x=>Number(x.select.value)>=0).map(x=>[x.i,Number(x.select.value)])
function coverage(){
  invalidate()
  const pairs=mapped(),keys=selected()
  const n=state.map((s,i)=>s.table.head.names.length-keys.length-pairs.length)
  $('fieldCount').textContent='('+pairs.length+')'
  const valid=keys.every(k=>!k.includes(-1))
  const repeat=[0,1].some(i=>new Set([...keys,...pairs].map(k=>k[i])).size!==keys.length+pairs.length)
  let note=!valid?'Choose a matching ID on each side.':repeat?'Use each column only once. Check the ID and field matches.':
    (pairs.length===0?'Checking IDs only. No values will be compared.':'Check the suggested IDs before comparing.')+
    (n.some(Boolean)?' Skipping '+n[0]+' before and '+n[1]+' after columns.':'')
  $('matchNote').textContent=note
  $('go').disabled=!valid||repeat
  $('go').textContent=pairs.length?'Compare rows':'Compare IDs only'
}
function pairFields(skip=false){
  const keys=selected(),left=keys.map(k=>k[0]),right=keys.map(k=>k[1])
  const table=state[1].table,labels=columns(table),list=$('mapList')
  list.replaceChildren();fields=[]
  state[0].table.head.names.forEach((name,i)=>{
    if(left.includes(i))return
    const item=el('label'),select=el('select')
    item.append(el('span',letter(i)+' · '+name),select)
    select.setAttribute('aria-label','Compare '+name+' with')
    options(select,labels,'Skip',right)
    const index=table.head.names.indexOf(name)
    if(!skip&&index>=0&&!right.includes(index))select.value=String(index)
    select.addEventListener('change',coverage)
    list.append(item)
    fields.push({i,select})
  })
  if(!fields.length)list.append(el('p','All the original columns are ID columns.'))
  coverage()
}


const examples={
  roster:{tables:[[["ID","Name","Number","Qty"],["T01","KIM","07",2],["T02","AVERI","12",1],["T03","REED","21",1],["T04","O'NEIL","05",2],["T05","JORDAN","33",1],["T06","DÍAZ","02",1]],[["Name","Number","ID","Qty"],["AVERY","12","T02",1],["DÍAZ","02","T06",1],["KIM","07","T01",2],["O'NEIL","05","T04",1],["PARKER","00","T07",1],["REED","21","T03",2]]],keys:[[0,2]],pairs:[[1,0],[2,1],[3,3]]},
  catalog:{tables:[
    [['SKU','Size','Unit price'],['TS-9','S','8.00'],['TS-9','M','9.00'],['TS-9','L','9.00'],['TS-4','S','11.00']],
    [['Item','Size','Price'],['TS-4','S','11.00'],['TS-9','M','9.50'],['TS-9','S','8.00'],['TS-9','L','9.00']]
  ],keys:[[0,0],[1,1]],pairs:[[2,2]]}
}
function demo(name){
  const d=examples[name]
  const tables=d.tables.map(([names,...rows])=>({head:{n:1,names},rows:rows.map((row,i)=>({n:i+2,cells:row.map(v=>({v:String(v)}))}))}))
  for(const id of ['roster','catalog'])$(id).setAttribute('aria-pressed',String(id===name))
  example=name
  display(compare(tables,d.keys,d.pairs))
}
function run(){
  invalidate()
  try{
    const tables=state.map(s=>s.table)
    const analysis=compare(tables,selected(),mapped())
    display(analysis)
    $('resultTitle').focus({preventScroll:true});$('log').scrollIntoView({block:'start'})
  }catch(e){say($('error'),e instanceof Notice?e.message:'Check your column choices, then try again.')}
}
const words=(n,one,many=one+'s')=>n.toLocaleString('en-US')+' '+(n===1?one:many)
const displayKey=pair=>result.tables[0].head.names[pair[0]]
function display(r){
  invalidate();result=r
  const t=r.totals
  $('kind').textContent=example?example==='roster'?'Example 01   /   Team order':'Example 02   /   Supplier prices':'Comparison results'
  $('matchBy').textContent='Matched by '+r.keys.map(displayKey).join(' + ')
  let title=words(t.edits,'changed cell')+' across '+words(t.changed,'ID')
  const qty=t.added+t.removed
  if(!r.fields.length)title=words(t.same,'matched ID')
  else if(!t.edits)title=t.review?'Review the held rows':qty?'Matched values agree':'Selected values agree'
  if(!t.same&&!t.changed)title=t.review?'Review the ID matches':'No IDs matched'
  $('resultTitle').textContent=title
  $('conclusion').textContent=example==='roster'?'The spelling changed, two quantities shifted and one player took another’s place.':
    example==='catalog'?'Three rows share SKU TS-9. Only the medium price rose, from 9.00 to 9.50.':
    words(r.tables[0].rows.length,'row')+' before, '+words(r.tables[1].rows.length,'row')+' after. '+(r.fields.length?words(r.fields.length,'field')+' compared per matched ID.':'Only the IDs were checked.')
  const problems=[]
  if(t.review)problems.push(words(t.left,'row')+' before and '+words(t.right,'row')+' after need review. Resolve these before treating unmatched IDs as changes.')
  if(r.omitted.some(list=>list.length)){
    const skip=r.omitted.map(l=>l.length?l.slice(0,4).join(', ')+(l.length>4?' and '+(l.length-4)+' more':''):'none')
    problems.push('Skipped before — '+skip[0]+'. Skipped after — '+skip[1]+'.')
  }
  if(!r.fields.length)problems.push('IDs only. Matching IDs can still have different values.')
  if(!t.changed&&!t.same&&qty)problems.push('Check the ID columns. A change to an ID itself looks like a removal and an addition.')
  say($('warnings'),problems.join(' '))
  const categories=[['all','To check',t.changed+qty+t.review],['changed','Changed',t.changed],['added','Only after',t.added],['removed','Only before',t.removed],['review','Review rows',t.review],['same',r.fields.length?'Same':'Paired',t.same]]
  filter=categories[0][2]?'all':'same'
  for(const [kind,title,total] of categories){
    const b=el('button')
    b.type='button';b.dataset.kind=kind;b.disabled=!total
    b.append(el('span',title),el('b',total.toLocaleString('en-US')))
    b.addEventListener('click',()=>{filter=kind;page=0;render()})
    $('counts').append(b)
  }
  page=0;show($('log'));render()
}
function cell(row,cls,tag='div'){
  const d=el(tag,null,cls)
  d.setAttribute('role',tag==='strong'?'columnheader':'cell')
  row.append(d)
  return d
}
function visible(raw){
  return raw.replace(/^ +| +$/g,m=>'·'.repeat(m.length))
    .replace(/\n/g,'↵\n').replace(/\r/g,'␍').replace(/\t/g,'⇥')
    .replace(/[\p{Cf}\p{Zl}\p{Zp}]|[^\S \n]/gu,c=>'[U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')+']')
}
function putText(parent,text,cls){
  if(!text){parent.append(el('em','blank','muted'));return}
  const t=visible(text)
  const b=el('bdi',t.length>150?t.slice(0,147)+'…':t,cls)
  parent.append(b)
  if(t.length>150){
    const toggle=el('button','Show full value','plain')
    toggle.type='button';toggle.setAttribute('aria-expanded','false')
    toggle.onclick=()=>{
      const expand=toggle.getAttribute('aria-expanded')==='false'
      b.textContent=expand?t:t.slice(0,147)+'…';toggle.setAttribute('aria-expanded',String(expand))
      toggle.textContent=expand?'Show less':'Show full value'
    }
    parent.append(toggle)
  }
}
function locate(parent,side,record,index,showValue){
  const header=el('span',side?'After':'Before','mobile')
  parent.append(header)
  if(!record){parent.append(el('span','—','muted'));return}
  const ref=index===undefined?'Row '+record.n:letter(index)+record.n
  const addr=el('span',ref,'coord')
  if(showValue)putText(parent,record.cells[index]?.v,'val')
  parent.append(addr)
}
function renderItem(item){
  const {status,ids,why,pair,deltas}=item
  const group=el('div',null,'entry '+status)
  group.setAttribute('role','rowgroup')
  const entry=cols=>{
    const r=el('div',null,'line')
    r.setAttribute('role','row')
    const id=cell(r,'identifier')
    for(const v of ids)putText(id,v,'idVal')
    const detail=cell(r,'detail')
    if(status!=='changed'){
      const labels={added:'Only after',removed:'Only before',review:'Review',same:result.fields.length?'Same':'Paired'}
      detail.append(el('strong',labels[status]))
      if(why)detail.append(el('small',why))
    }
    if(cols){
      const a=result.tables[0].head.names[cols[0]],b=result.tables[1].head.names[cols[1]]
      detail.append(el('span',a===b?a:a+' → '+b))
    }
    for(const side of [0,1])locate(cell(r,side?'after':'before'),side,pair[side],cols?.[side],!!cols)
    group.append(r)
  }
  const list=status==='changed'?deltas:['added','removed'].includes(status)?result.fields:[]
  if(!list.length)entry(null)
  else{
    list.slice(0,3).forEach(entry)
    if(list.length>3){
      const more=el('button','Show '+(list.length-3)+' more fields','plain')
      more.type='button';more.onclick=()=>{more.remove();list.slice(3).forEach(entry)}
      group.append(more)
    }
  }
  return group
}
function render(){
  for(const b of $('counts').children)b.setAttribute('aria-pressed',String(filter===b.dataset.kind))
  const items=result.items.filter(e=>filter==='all'?e.status!=='same':e.status===filter)
  const header=el('div',null,'line headings')
  header.setAttribute('role','row')
  for(const s of ['ID','Field','Before','After'])cell(header,'','strong').textContent=s
  const lo=page*PAGE,hi=Math.min(lo+PAGE,items.length)
  $('grid').replaceChildren(header,...items.slice(lo,hi).map(renderItem))
  show($('paging'),items.length>PAGE)
  $('page').textContent=(lo+1)+'–'+hi+' of '+items.length
  $('prev').disabled=page===0;$('next').disabled=hi>=items.length
}


function save(refs){
  if(!result)return
  try{
    const blob=report(result,refs)
    const a=el('a'),url=URL.createObjectURL(blob)
    a.href=url
    a.download=(example?'example-':'')+(refs?'row-references':'spreadsheet-changes')+'.xlsx'
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    say($('saved'),refs?'Prepared row references for every difference. Check the counts and locations before sharing.':'Prepared the full comparison, including details outside the current filter.')
  }catch(e){say($('saved'),e instanceof Notice?e.message:'Could not prepare the workbook. Compare fewer rows or fields.')}
}
for(const n of [0,1]){
  const q=id=>which(n,id)
  q('Choose').addEventListener('click',()=>q('File').click())
  q('File').addEventListener('change',e=>start(n,e.target.files[0]))
  q('Read').onclick=()=>read(n)
  q('Sheet').onchange=q('Sep').onchange=()=>read(n)
  q('Header').oninput=()=>{
    stop(n);state[n].table=null;clearMatch()
    q('Info').textContent='Choose Read rows to apply this heading.'
  }
  q('Header').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();read(n)}}
  q('Key').onchange=q('Key2').onchange=()=>pairFields()
  q('Drop').ondragover=e=>{e.preventDefault();q('Drop').classList.add('drag')}
  q('Drop').ondragleave=()=>q('Drop').classList.remove('drag')
  q('Drop').ondrop=e=>{
    e.preventDefault();q('Drop').classList.remove('drag')
    if(e.dataTransfer.files.length!==1){say($('error'),'Drop one file at a time. Existing selections are unchanged.');return}
    start(n,e.dataTransfer.files[0])
  }
}
for(const type of ['drop','dragover'])document.addEventListener(type,e=>{
  if(e.dataTransfer.types.includes('Files'))e.preventDefault()
})
$('extra').onchange=()=>{show($('second'),$('extra').checked);pairFields()}
$('go').onclick=run
$('auto').onclick=()=>pairFields()
$('none').onclick=()=>pairFields(true)
$('one').onclick=()=>modeTo(true);$('two').onclick=()=>modeTo(false)
$('clear').onclick=()=>{clear(single);$('aChoose').focus()}
$('roster').onclick=()=>demo('roster');$('catalog').onclick=()=>demo('catalog')
$('next').onclick=()=>{page++;render();$('counts').scrollIntoView()}
$('prev').onclick=()=>{page--;render();$('counts').scrollIntoView()}
$('full').onclick=()=>save(false);$('refs').onclick=()=>save(true)
window.addEventListener('pagehide',()=>{if(state.some(s=>s.file))clear(false)})
clear(false)
show($('files'))
