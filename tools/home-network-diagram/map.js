'use strict'
;(() => {
  const m=HomeMap, $=id=>document.getElementById(id)
  let state=m.sample(),edit=null,log=[],epoch=0,layout=''
  const label=id=>m.at(state,id)?.label
  const option=(v,label)=>new Option(label,v)
  const join=x=>x.parent+'/'+x.via
  const bind=(id,ev,handler)=>$(id).addEventListener(ev,handler)
  function choices(id,els,selected){
    $(id).replaceChildren(...els)
    if(selected!=null)$(id).value=selected
  }
  function block(tag,text,cls){
    const el=document.createElement(tag)
    el.textContent=text
    if(cls)el.className=cls
    return el
  }
  let printing=false
  function modelImage(){
    const v=$('drawing')
    const mode=printing?'paper':v.clientWidth<580?'small':'wide'
    const marker=mode+epoch
    if(layout===marker)return
    const diagram=DrawHomeMap.draw(state,mode)
    const doc=new DOMParser().parseFromString(diagram.src,'image/svg+xml')
    if(doc.documentElement.nodeName!=='svg'||doc.querySelector('parsererror'))throw Error('Unable to render the labels.')
    v.replaceChildren(document.importNode(doc.documentElement,true))
    v.classList.toggle('compact',diagram.compact)
    layout=marker
  }
  function routes(){
    const {local,localOpen,externalOpen}=m.assess(state)
    choices('from',m.ends(state).map(d=>option(d.id,d.label)),state.from)
    choices('to',m.ends(state).filter(d=>d.id!==state.from).map(d=>option(d.id,d.label)),state.to)
    choices('down',[option('','Nothing'),...state.nodes.map(d=>option(d.id,d.label))],state.down||'')
    $('finding').textContent=localOpen?'Local path open':'Local path blocked'
    $('finding').className=localOpen?'open':'blocked'
    $('route').textContent=local.map(label).join(' → ')
    $('internet').textContent=label(state.from)+' to internet — '+(externalOpen?'open':'blocked')
    const lost=label(state.down)
    let help
    if(!state.down)help='All boxes in this drawing are on. Pick one to see what changes.'
    else if(!localOpen)help=lost+' is on the selected route. '+(externalOpen?'The starting device still has a path to the internet.':'The starting device also loses its path to the internet.')
    else if(state.down==='wan')help='This route stays inside your home. A service that needs the internet could still fail.'
    else if(state.down==='r')help='Both ends still share working equipment. This assumes their addresses and local connection stay usable.'
    else help='The local route avoids '+lost+'. '+(externalOpen?'The starting device also has a path to the internet.':'The internet route crosses the missing box.')
    $('explain').textContent=help
    $('count').textContent=(state.nodes.length-1)+' devices'
    $('case').textContent=lost?'Offline in diagram · '+lost:'No simulated outage'
    modelImage()
  }
  function action(name,d,handler){
    const a=block('button',name)
    a.type='button'
    a.setAttribute('aria-label',name+' '+d.label)
    a.addEventListener('click',handler)
    return a
  }
  function list(){
    const rows=[]
    function show(item){
      const row=block('div','','equip')
      const info=block('div','')
      const way=item.parent?m.linkLabel[item.via]+' · '+label(item.parent):'Service from your provider'
      info.append(block('b',item.label),block('small',way))
      row.append(info,action('Edit',item,()=>begin(item)))
      const why=m.removable(state,item.id)
      if(!why)row.append(action('Remove',item,()=>{
        const changed=m.remove(state,item.id)
        replace(changed,item.label+' removed. Undo will restore it.')
        $('undo').focus()
      }))
      rows.push(row)
      for(const k of m.kids(state,item.id))show(k)
    }
    show(m.at(state,'wan'))
    $('list').replaceChildren(...rows)
  }
  function updateParents(){
    const existing=edit?m.at(state,edit):null
    const links=m.choices(state,edit,existing?.kind||$('type').value)
    const prev=existing?join(existing):$('parent').value
    choices('parent',links.map(x=>option(join(x),label(x.parent)+' · '+m.linkLabel[x.via])),links.some(c=>join(c)===prev)?prev:undefined)
  }
  function begin(item=null,focus=true){
    edit=item?.id??null
    $('deviceForm').reset()
    $('name').value=item?.label||''
    $('formLabel').textContent=item?'Edit '+item.label:'Add a device'
    $('typeLabel').hidden=!!item
    const fixed=edit==='r'||edit==='wan'
    $('parentLabel').hidden=fixed
    if(!fixed)updateParents()
    $('fixed').hidden=!item
    $('fixed').textContent=item?m.removable(state,edit):''
    $('apply').textContent=item?'Save changes':'Add device'
    $('cancel').hidden=!item
    $('error').textContent=''
    if(focus)$('name').focus()
  }
  function replace(input,note,remember=true){
    const next=m.validate(input)
    if(remember){log.push(state);if(log.length>20)log.shift()}
    state=next;epoch++
    $('undo').disabled=log.length===0
    $('edit-note').textContent=note
    $('notice').textContent=''
    $('file-note').textContent=''
    list();begin(null,false);routes()
  }
  function control(id){
    bind(id,'change',()=>{
      const v=$(id).value||null
      let next={...state,[id]:v}
      if(id==='from'&&next.from===next.to)next.to=state.from
      state=m.validate(next);epoch++
      $('notice').textContent=''
      routes()
    })
  }
  for(const key of ['from','to','down'])control(key)
  bind('type','change',updateParents)
  bind('cancel','click',()=>begin())
  bind('go-edit','click',()=>{$('edit-title').focus({preventScroll:true})})
  bind('deviceForm','submit',e=>{
    e.preventDefault()
    try{
      const prev=m.at(state,edit)
      const title=m.cleanLabel($('name').value)
      const [parent,via]=$('parent').value.split('/')
      const fixed=edit==='r'||edit==='wan'
      const next=edit?m.change(state,edit,title,fixed?prev.parent:parent,fixed?prev.via:via):m.append(state,title,$('type').value,parent,via)
      const was=!!edit
      replace(next,title+(was?' updated.':' added.'))
      $('formLabel').textContent='Add a device'
      if(was)$('edit-title').focus()
      else $('name').focus()
    }catch(e){$('error').textContent=e.message}
  })
  bind('undo','click',()=>{
    if(!log.length)return
    replace(log.pop(),'Last equipment edit undone.',false)
    $('edit-title').focus()
  })
  bind('load-example','click',()=>{
    replace(m.sample($('sample').value),'Example loaded. You can undo to return to your previous map.')
    $('from').focus()
  })
  bind('pick','click',()=>{$('local').click()})
  bind('local','change',async()=>{
    const f=$('local').files[0]
    if(!f)return
    const before=epoch
    $('local').value=''
    try{
      if(!f.name.toLowerCase().endsWith('.json')||f.size>32768||!f.size)throw Error('Open a saved JSON map up to 32 KB.')
      const txt=await f.text()
      if(epoch!==before)throw Error('Your drawing changed while the file opened. Try again if you still want to replace it.')
      let content
      try{content=JSON.parse(txt.replace(/^\uFEFF/,''))}catch{throw Error('This file is not a readable JSON map.')}
      const next=m.validate(content)
      replace(next,'Saved map opened. You can undo to return to your previous map.')
      $('from').focus()
    }catch(error){$('file-note').textContent=error.message+' The current map is unchanged.'}
  })
  function save(name,body,mime){
    try{
      const url=URL.createObjectURL(new Blob([body],{type:mime}))
      const link=document.createElement('a')
      link.download=name;link.href=url
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      $('notice').textContent='Requested '+name+'. Check your downloads. Only the JSON file reopens here.'
    }catch{$('notice').textContent='The browser could not start a download. Try printing the diagram instead.'}
  }
  bind('json','click',()=>save('home-network.json',JSON.stringify(state,null,2)+'\n','application/json'))
  bind('svg','click',()=>save('home-network.svg',DrawHomeMap.draw(state,'wide',true).src,'image/svg+xml'))
  window.addEventListener('beforeprint',()=>{printing=true;modelImage()})
  window.addEventListener('afterprint',()=>{printing=false;modelImage()})
  bind('print','click',()=>window.print())
  $('work').hidden=false
  try{
    replace(state,'',false)
    $('fallback').hidden=true
    new ResizeObserver(modelImage).observe($('drawing'))
  }catch{
    $('work').hidden=true
    $('fallback').hidden=false
  }
})()
