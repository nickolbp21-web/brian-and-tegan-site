'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const text=$('name'),num=$('num'),sheet=$('paper'),rows=$('rows'),notice=$('notice'),print=$('print')
  const ns='http://www.w3.org/2000/svg'
  const svg=(kind,attributes)=>{
    const e=document.createElementNS(ns,kind)
    Object.entries(attributes).forEach(([k,v])=>e.setAttribute(k,String(v)))
    return e
  }
  const el=(tag,words='',cls='')=>{
    const e=document.createElement(tag)
    if(cls)e.className=cls
    e.textContent=words
    return e
  }
  const path=loops=>loops.map(loop=>'M'+loop.map(([x,y])=>x+' '+y).join('L')+'Z').join('')
  function draw(row,key,hardcopy=false) {
    const title=key+', '+row.length.toFixed(2)+' mm long, 22 mm tall'
    const view=svg('svg',{viewBox:'0 0 130 22',role:'img','aria-label':title,width:hardcopy?'130mm':650,height:hardcopy?'22mm':110})
    view.append(svg('path',{class:'cut',d:path([row.outer,row.cut]),'fill-rule':'evenodd'}))
    view.append(svg('path',{class:'ink',d:path(row.ink),'fill-rule':'evenodd'}))
    return view
  }
  function capLabel(row) {
    return row.full?'Full-size name':(row.percent===100?'Slightly reduced':row.percent+'% lettering')
  }
  function printReady(accepted,key,opening) {
    if(!accepted.size)return
    const intro=el('div','','ticket-title')
    const line=svg('svg',{viewBox:'0 0 52 6',width:'52mm',height:'6mm'})
    line.append(svg('path',{d:'M1 0V6 M1 3H51 M51 0V6',stroke:'#111','stroke-width':.25,fill:'none'}))
    const gauge=el('div','Measure this line (50 mm)','gauge')
    gauge.append(line)
    intro.append(el('h2','Bag tag size check'),gauge)
    const desc=opening==='loop'?'6.3 mm round hole':'5.1 × 11.9 mm strap slot'
    sheet.append(intro,el('p',key+'  /  '+desc+'  /  22 mm tall','spec'))
    const group=el('div','','templates')
    for(const {row,limits} of accepted.values()){
      const card=el('div','','cutout')
      card.append(el('h3',limits.join(' or ')+' mm limit'),el('span',row.length.toFixed(2)+' mm long / '+capLabel(row)),draw(row,key,true))
      group.append(card)
    }
    sheet.append(group)
    const foot=el('div','','print-note')
    foot.append(el('b','Before cutting'),
      el('p','Print in portrait at 100% on Letter or A4. Measure the 50 mm line. If it is off, turn off page fitting and print again. Cut around the outside edge.'),
      el('p','Use the paper to check length and spelling. Test one physical print for clearance and strength. Identical sizes appear once.'),
      el('p','Roster Tags     /     brianandtegan.com/tools/bag-tag-size/','imprint'))
    sheet.append(foot)
  }
  function paint(){
    rows.replaceChildren();sheet.replaceChildren()
    print.disabled=true
    notice.className=''
    let result
    try{
      const choice=document.querySelector('input[name=opening]:checked')
      result=paperFit.layout(text.value,num.value,choice.value)
    }catch(e){
      notice.textContent=e.message
      notice.className='issue'
      sheet.append(el('p','Enter a name and check its length before printing.'))
      return
    }
    const key=[result.name,result.digits].filter(Boolean).join(' '),valid=new Map()
    for(const row of result.rows){
      const item=el('div','','scale-row')
      const info=el('div','','readout')
      info.append(el('b',row.limit+' mm limit'))
      item.append(info)
      if(!row.fits){
        item.classList.add('invalid')
        info.append(el('span','Too long at this size'))
      }else{
        const size=row.length.toFixed(2)+' mm'
        const code=[row.length,row.percent,row.full].join('|')
        const prev=valid.get(code)
        if(prev)prev.limits.push(row.limit)
        else valid.set(code,{row,limits:[row.limit]})
        info.append(el('span',prev?'Same as '+prev.row.limit+' mm':capLabel(row)),el('strong',size))
        item.append(draw(row,key))
      }
      rows.append(item)
    }
    let note=''
    const values=Array.from(valid.values(),o=>o.row)
    const largest=values.at(-1)
    const smallest=values[0]
    if(!valid.size){
      note=result.digits?'Try a shorter name or leave the number blank. None of the three sizes can keep this name legible.':'Use fewer letters. Even the 130 mm setting would make this name too small.'
      notice.className='issue'
      sheet.append(el('p',note))
    }else{
      if(smallest.full)note='Full lettering fits at '+smallest.limit+' mm. The tag measures '+smallest.length.toFixed(2)+' mm.'
      else if(largest.full)note='Choose '+largest.limit+' mm for full lettering or '+smallest.limit+' mm for the shortest tag.'
      else if(valid.size>1)note='The 130 mm setting gives the largest lettering. Use '+smallest.limit+' mm for the shortest tag.'
      else note='Only the 130 mm setting fits this name. Check the smaller letters on paper.'
      printReady(valid,key,result.opening)
      print.disabled=false
    }
    notice.textContent=note
    print.textContent=valid.size?'Print '+valid.size+(valid.size===1?' template':' templates'):'Print template'
  }
  function example(n,numText){
    text.value=n;num.value=numText
    document.querySelector('input[value=loop]').checked=true
    paint()
  }
  document.querySelectorAll('#work input').forEach(e=>e.addEventListener('input',paint))
  document.querySelectorAll('.examples button').forEach(e=>e.addEventListener('click',()=>example(e.dataset.name,e.dataset.number)))
  document.querySelectorAll('.quick button').forEach(e=>e.addEventListener('click',()=>{
    const target=$(e.getAttribute('aria-controls'))
    target.focus({preventScroll:true})
    target.scrollIntoView({block:'start'})
  }))
  $('clear').addEventListener('click',()=>{example('','');text.focus()})
  print.addEventListener('click',()=>{paint();if(!print.disabled)window.print()})
  addEventListener('beforeprint',paint)
  addEventListener('pageshow',paint)
  // Only the fixed public example can be selected by a link. Keep edited drafts on back navigation.
  if(location.hash==='#avery-12' && text.value===text.defaultValue && num.value===num.defaultValue){
    example('Avery','12')
  }else paint()
  $('work').hidden=false
  $('static').hidden=true
})()
