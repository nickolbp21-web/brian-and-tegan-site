'use strict'
;(() => {
  const el=id=>document.getElementById(id)
  const choose=el('choose'),input=el('file'),canvas=el('model'),ctx=canvas.getContext('2d')
  const items=el('items'),instructions=el('wait'),issue=el('problem')
  const save=el('save'),zip=el('zip'),selection=el('selection'),result=el('result')
  const angles=[...document.querySelectorAll('[data-view]')]
  const controls=[...document.querySelectorAll('.views button')]
  const fmt=new Intl.NumberFormat('en-US')
  const mm=v=>v>0&&v<.005?'<0.01':v.toFixed(2)
  const sides=v=>v.map(mm).join(' × ')
  const clean=v=>v.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,105)
  const anglesAt={angle:[-.115,.61],top:[0,0],front:[0,Math.PI/2]}
  let worker=null,model=null,selected=-1,demo=false,gen=0,deadline,objectURL=null,expiry
  let [yaw,pitch]=anglesAt.angle,zoom=1,cursor=null,painting=false,queue=null,serial=0
  let saving=false,hits=null
  function presses(key){for(const e of angles)e.setAttribute('aria-pressed',String(e.dataset.view===key))}
  function message(s){instructions.textContent=s;instructions.hidden=!s}
  function unlink(){clearTimeout(expiry);if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null}
  function buttons(){
    for(const c of controls)c.disabled=!model
    el('less').disabled=!model||zoom<=.55;el('more').disabled=!model||zoom>=4
    save.disabled=!model||saving;zip.disabled=save.disabled
    zip.hidden=!!model&&model.items.length<2
  }
  function release(next='Open a 3MF or STL, or load the example.'){
    gen++;clearTimeout(deadline);worker?.terminate();worker=null;model=null
    input.value='';el('clear').hidden=true
    painting=false;queue=null;saving=false;cursor=null;hits=null
    canvas.classList.remove('moving')
    unlink();items.replaceChildren();issue.hidden=true;issue.textContent=''
    ctx?.clearRect(0,0,canvas.width,canvas.height);canvas.setAttribute('aria-label','Empty model viewer')
    el('filename').textContent='No file open';el('dimensions').textContent='—'
    for(const id of ['selection','notice','count','facts','result'])el(id).textContent=''
    save.textContent='Download STL';zip.textContent='Separate STLs (.zip)';el('units').textContent='mm'
    message(next);buttons();presses('angle')
  }
  function error(reason){
    release();issue.hidden=false;issue.textContent=reason
  }
  function render(quick=false){
    if(!model)return
    const {width,height}=canvas.getBoundingClientRect()
    const f=Math.min(quick?1.12:2.5,(quick?620:1740)/Math.max(1,width),(quick?360:1090)/Math.max(1,height))
    queue={type:'view',serial:++serial,quick,selected,yaw,pitch,zoom,w:Math.max(1,Math.round(width*f)),h:Math.max(1,Math.round(height*f))}
    send()
  }
  function send(){
    if(!worker||!queue||painting)return
    worker.postMessage(queue);painting=true;queue=null
  }
  function paint(r){
    painting=false
    if(r.serial===serial||queue?.quick){
      if(!ctx||r.tooDense){
        hits=null
        ctx?.clearRect(0,0,canvas.width,canvas.height)
        message('This view is too dense. Try Top or select a single object. Check the STL in your slicer.')
      }else{
        canvas.width=r.w;canvas.height=r.h;hits=r.hit;canvas.dataset.render=String(r.serial)
        ctx.putImageData(new ImageData(r.pix,r.w,r.h),0,0);message('')
      }
    }
    send()
  }
  function current(){
    if(!model)return
    const all=selected===-1,entry=all?model.total:model.items[selected],single=model.items.length===1
    const name=all?'Full layout':entry.name
    el('dimensions').textContent=sides(entry.size)
    el('facts').textContent=fmt.format(entry.faces)+' triangles'+(entry.meshes>1?' · '+entry.meshes+' meshes':'')
    el('units').textContent=model.unit?'mm':'mm (assumed)'
    canvas.setAttribute('aria-label',name+', '+sides(entry.size)+' millimetres. Rotate with arrow keys.')
    selection.textContent=(all?'All '+model.items.length+' objects in one STL':(single?'One object':('Item '+(selected+1)+' only')))+' · '+(all?'original placement':name)
    save.textContent=(all?'Download full layout':single?'Download':'Download item '+(selected+1))+' (.stl)'
    zip.textContent='All '+model.items.length+' STLs separately (.zip)'
    const removed=model.items.reduce((n,i)=>n+i.dropped,0)
    let notices=[]
    if(demo)notices.push('Sample for evaluation only.')
    if(!model.unit)notices.push('STL has no unit. Confirm the scale.')
    if(model.unit&&model.unit!=='millimeter')notices.push('Converted from '+model.unit+' units.')
    if(model.hidden)notices.push(model.hidden+' non-printable item(s) omitted.')
    if(removed)notices.push(removed+' zero-area triangle(s) omitted.')
    if(model.unit)notices.push('Geometry only. Check the size and placement before slicing.')
    el('notice').textContent=notices.join(' ')
    for(const row of items.children)row.setAttribute('aria-pressed',String(Number(row.dataset.part)===selected))
    result.textContent='';zoom=1;buttons();render()
  }
  function selectItem(i){
    if(!model||saving||!Number.isInteger(i)||i< -1||i>=model.items.length)return
    if(model.items.length===1&&i===-1)return
    selected=i;hits=null;current()
    const button=items.querySelector('[aria-pressed="true"]')
    if(button){
      const y=button.getBoundingClientRect(),box=items.getBoundingClientRect()
      if(y.top<box.top||y.bottom>box.bottom)items.scrollTop+=y.top-box.top
    }
  }
  function row(i,name,size){
    const b=document.createElement('button')
    if(i>=0)b.dataset.tone=i%5
    b.type='button';b.className='row';b.dataset.part=i
    const columns=[['num',i<0?'∑':String(i+1).padStart(2,'0')],['label',name],['width',mm(size[0])]]
    for(const [cls,v] of columns){
      const node=document.createElement('span');node.className=cls;node.textContent=v;b.append(node)
    }
    b.setAttribute('aria-label',(i<0?'':'Item '+(i+1)+', ')+name+', '+mm(size[0])+' mm wide')
    b.addEventListener('click',()=>selectItem(i))
    items.append(b)
  }
  function loaded(m){
    clearTimeout(deadline);model=m
    if(m.items.length>1)row(-1,'Full layout',m.total.size)
    m.items.forEach((v,i)=>row(i,v.name,v.size))
    selected=m.items.length===1?0:-1
    el('count').textContent=fmt.format(m.items.length)+(m.items.length===1?' object':' objects')+' · '+m.kind
    el('clear').hidden=demo
    ;[yaw,pitch]=anglesAt.angle
    presses('angle');current()
  }
  function download(m){
    const a=document.createElement('a')
    unlink();objectURL=URL.createObjectURL(m.blob)
    a.href=objectURL;a.download=m.file;document.body.appendChild(a);a.click();a.remove()
    expiry=setTimeout(unlink,60000)
    result.textContent=m.file+' prepared · '+fmt.format(m.blob.size)+' bytes.'
    saving=false;buttons()
  }
  async function open(file){
    release('Reading geometry…');const token=gen
    demo=!file
    const ext=file?file.name.toLowerCase().split('.').pop():'3mf'
    if(file&&(!/\.(stl|3mf)$/i.test(file.name)||!file.size||file.size>32*1048576)){
      error('Choose a single non-empty .3mf or .stl up to 32 MiB. Extract ZIP downloads first.');return
    }
    el('clear').hidden=demo
    el('filename').textContent=demo?'Example · three-tags.3mf':clean(file.name)
    try{
      const w=worker=new Worker('reader.js',{type:'module'})
      w.onerror=()=>{if(gen===token)error('The local model reader could not start. Reload in a current browser and try again.')}
      w.onmessage=({data:m})=>{
        if(gen!==token)return
        if(m.type==='loaded')loaded(m)
        if(m.type==='image')paint(m)
        if(m.type==='ready')download(m)
        if(m.type==='error')error(m.reason)
      }
      deadline=setTimeout(()=>{if(gen===token)error('The local read took over 45 seconds. Try one plate or simplify a copy.')},45000)
      let data
      if(demo){
        const r=await fetch('three-tags.3mf',{credentials:'omit',referrerPolicy:'no-referrer'})
        if(!r.ok)throw Error('Example')
        data=await r.arrayBuffer()
      }else data=await file.arrayBuffer()
      if(gen!==token)return
      w.postMessage({type:'open',ext,buffer:data,example:demo},[data])
    }catch(e){if(gen===token)error(demo?'The sample could not load. You can still choose your own file.':'This file could not be read locally. Select it again or try a fresh copy.')}
  }
  function exportFile(asZip){
    if(!worker||!model||saving)return
    saving=true;buttons()
    result.textContent='Preparing the download…'
    worker.postMessage({type:'save',selected,zip:asZip})
  }
  function scale(n){zoom=Math.min(4,Math.max(.55,n));buttons();render()}
  for(const a of angles)a.addEventListener('click',()=>{
    ;[yaw,pitch]=anglesAt[a.dataset.view];presses(a.dataset.view);scale(1)
  })
  el('less').onclick=()=>scale(zoom/1.35);el('more').onclick=()=>scale(zoom*1.35)
  el('fit').onclick=()=>scale(1)
  canvas.addEventListener('pointerdown',e=>{
    if(!model||cursor||e.button!==0)return
    cursor={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(cursor.id);canvas.classList.add('moving')
  })
  canvas.addEventListener('pointermove',e=>{
    if(cursor?.id!==e.pointerId)return
    if(!cursor.moved&&Math.hypot(e.clientX-cursor.x,e.clientY-cursor.y)<5)return
    cursor.moved=true
    yaw+=(e.clientX-cursor.x)*.012;pitch-=(e.clientY-cursor.y)*.012;cursor.x=e.clientX;cursor.y=e.clientY
    presses('custom');render(true)
  })
  for(const action of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(action,e=>{
    if(cursor?.id!==e.pointerId)return
    const tap=!cursor.moved&&action==='pointerup'
    cursor=null;canvas.classList.remove('moving')
    if(tap&&hits&&model?.items.length>1){
      const box=canvas.getBoundingClientRect()
      const x=Math.floor((e.clientX-box.left)*canvas.width/box.width)
      const y=Math.floor((e.clientY-box.top)*canvas.height/box.height)
      if(x>=0&&x<canvas.width&&y>=0&&y<canvas.height){
        const n=hits[y*canvas.width+x]
        if(n){selectItem(selected<0?n-1:-1);return}
      }
    }
    render()
  })
  canvas.addEventListener('keydown',e=>{
    const moves={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.14],ArrowDown:[0,-.14]}
    if(!model||!(Object.hasOwn(moves,e.key)))return
    e.preventDefault();const [dx,dy]=moves[e.key];yaw+=dx;pitch+=dy;presses('custom');render()
  })
  function accept(files){if(files?.length!==1){error('Choose just one model at a time.');return}open(files[0])}
  choose.onclick=()=>input.click()
  input.onchange=()=>{if(input.files.length)accept(input.files)}
  el('example').onclick=()=>open(null)
  el('clear').onclick=()=>{release();choose.focus()}
  save.onclick=()=>exportFile(false);zip.onclick=()=>exportFile(true)
  const bench=el('inspect')
  document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();bench.classList.add('drag')}})
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)bench.classList.remove('drag')})
  document.addEventListener('drop',e=>{
    if(!e.dataTransfer.types.includes('Files'))return
    e.preventDefault();bench.classList.remove('drag');accept(e.dataTransfer.files)
  })
  bench.hidden=false
  window.addEventListener('pagehide',()=>{release()})
  if('ResizeObserver' in window)new ResizeObserver(()=>render()).observe(el('stage'))
  else window.addEventListener('resize',()=>render())
  open(null)
})()
