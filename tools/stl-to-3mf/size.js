import {sizeFor} from './size-rule.js'

const id=key=>document.getElementById(key)
const file=id('file'),mode=id('mode'),axis=id('axis'),want=id('wanted')
const bench=document.querySelector('.bench'),canvas=id('mesh'),stage=id('stage'),save=id('save')
const eyes=[...document.querySelectorAll('[data-view]')]
const fmt=n=>n!==0&&Math.abs(n)<.001?Number(n.toPrecision(6)).toString():
    n.toLocaleString('en-US',{maximumFractionDigits:6,useGrouping:false})
const txt=(key,value)=>{id(key).textContent=value}
const raw=['x','y','z'],final=['out0','out1','out2']
let worker=null,url=null,position=0,exportId=0,viewId=0
let dims=null,demo=false,pending=false,timer=null,view='angle'
function error(s){
  id('error').hidden=!s
  txt('error',s)
}
function hideDownload(){
  save.removeAttribute('href')
  save.removeAttribute('download')
  save.setAttribute('aria-disabled','true')
  txt('bytes','')
  if(url)URL.revokeObjectURL(url)
  url=null
}
function standby(s){
  id('message').hidden=!s
  txt('message',s)
}
function clear(){
  const build=++position
  viewId++;exportId++;clearTimeout(timer)
  if(worker)worker.terminate()
  worker=null;dims=null;demo=false;pending=false
  hideDownload()
  file.value='';mode.value='mm';axis.value='0';want.value=''
  mode.disabled=true;id('custom').hidden=true;id('forget').hidden=true
  want.removeAttribute('aria-invalid')
  error('');txt('source','No file open');txt('type','');txt('tri','')
  txt('factor','Choose the unit used when you exported the STL.')
  txt('unit','STL');txt('check','Waiting for an STL.')
  txt('detail','The preview fits the window. Use the numbers to check physical size.')
  for(const key of [...raw,...final])txt(key,'—')
  view='angle'
  for(const el of eyes){el.disabled=true;el.setAttribute('aria-pressed',String(view===el.dataset.view))}
  canvas.width=1;canvas.height=1;canvas.setAttribute('aria-label','No model')
  standby('Open your STL or load the spacer.')
  return build
}
function fail(message){
  clear();error(message);txt('check','Choose another STL or reload the example.')
  standby('No model loaded.')
}
function render(){
  if(!worker||!dims)return
  const box=stage.getBoundingClientRect()
  const scale=Math.min(2,window.devicePixelRatio||1,1500/box.width,880/box.height)
  if(box.width<12||box.height<12)return
  worker.postMessage({kind:'view',w:Math.round(box.width*scale),h:Math.round(box.height*scale),view,id:++viewId})
}
function recalc(){
  if(!dims)return
  const serial=++exportId
  clearTimeout(timer);pending=false;hideDownload();error('')
  want.removeAttribute('aria-invalid')
  const params={mode:mode.value,axis:+axis.value,value:want.value}
  const target=params.mode==='target'
  id('custom').hidden=!target
  txt('unit',{mm:'STL · mm',inch:'STL · in',cm:'STL · cm',target:'STL · raw'}[mode.value])
  try{
    const {mm,factor}=sizeFor(dims,params.mode,params.axis,params.value)
    final.forEach((key,i)=>txt(key,fmt(mm[i])))
    const note=demo&&params.mode==='inch'?'The spacer is 3 inches long. Multiply by 25.4 to get 76.2 mm.':
      params.mode==='mm'?'Scale 1:1. Confirm that these coordinates are already in millimeters.':
      'Multiply each STL dimension by '+fmt(factor)+' for millimeters.'
    txt('factor',note)
    txt('check','Reopening the 3MF to verify the coordinates…')
    pending={params,id:serial}
    if(target)timer=setTimeout(run,235)
    else run()
  }catch(e){
    for(const key of final)txt(key,'—')
    txt('factor',target?'Enter a dimension to update the scale.':'Check your original units.')
    txt('check','The download will be available after verification.')
    if(target&&!want.value)return
    if(target)want.setAttribute('aria-invalid','true')
    error(e.message)
  }
}
let converting=false
function run(){
  if(!pending||!worker||converting)return
  converting=true
  worker.postMessage({kind:'export',...pending})
  pending=false
}
function reply(msg){
  if(msg.kind==='opened'){
    dims=msg.dim;mode.disabled=false
    mode.value=demo?'inch':'mm'
    txt('type',msg.format)
    txt('tri',msg.faces.toLocaleString('en-US')+' triangles')
    if(msg.dropped)txt('detail','Omitted '+msg.dropped+' zero-area triangle'+(msg.dropped===1?'':'s')+'. Review the result before printing.')
    for(const [i,key] of raw.entries())txt(key,fmt(dims[i]))
    for(const b of eyes)b.disabled=false
    render();recalc()
  }else if(msg.kind==='render'&&msg.id===viewId){
    canvas.width=msg.w;canvas.height=msg.h
    canvas.getContext('2d').putImageData(new ImageData(msg.pix,msg.w,msg.h),0,0)
    canvas.setAttribute('aria-label',(demo?'Slotted spacer':'STL mesh')+' · '+({angle:'angled view',side:'front view',top:'top view'}[view]))
    standby('')
  }else if(msg.kind==='ready'||msg.stage==='export'){
    converting=false
    if(msg.id!==exportId){run();return}
    if(msg.kind==='problem'){
      error(msg.message);txt('check','The file could not be verified.');return
    }
    url=URL.createObjectURL(msg.blob);save.href=url
    save.download=demo?'spacer-mm.3mf':'model-mm.3mf'
    save.removeAttribute('aria-disabled')
    txt('bytes',msg.blob.size>=1048576?(msg.blob.size/1048576).toFixed(1)+' MiB':Math.ceil(msg.blob.size/1024)+' KiB')
    txt('check','Verified all coordinates. Open the 3MF at 100% scale.')
  }else if(msg.kind==='problem'&&msg.stage==='view'){
    if(msg.id===viewId){standby(msg.message);canvas.width=1;canvas.height=1;canvas.setAttribute('aria-label','Preview unavailable')}
  }else if(msg.kind==='problem')fail(msg.message)
}
async function openModel(files=null){
  const turn=clear()
  converting=false;demo=files===null
  const f=files?.[0]
  if(!demo){
    if(files.length!==1||!f||!f.name.toLowerCase().endsWith('.stl'))return fail('Choose one .stl file. Extract a ZIP first.')
    if(!f.size||f.size>16*1024*1024)return fail('Choose one non-empty STL up to 16 MiB.')
  }
  txt('source',demo?'Example · spacer.stl':f.name.replace(/[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/g,'').slice(0,96))
  txt('check','Reading the triangles…');standby('Reading the STL…');id('forget').hidden=false
  try{
    const data=demo?await fetch('./spacer.stl',{credentials:'omit'}):f
    if(turn!==position)return
    if(demo&&!data.ok)throw new Error('sample')
    const buffer=await data.arrayBuffer()
    if(turn!==position)return
    worker=new Worker('./work.js?v=da25a2d3d',{type:'module'})
    worker.onmessage=e=>{if(turn===position)reply(e.data)}
    worker.onerror=e=>{if(turn===position)fail('This browser could not start the converter. Reload the page in a current browser.')}
    worker.postMessage({kind:'read',buffer},[buffer])
  }catch{
    if(turn===position)fail(demo?'The example did not load. Try your own STL or reload the page.':'Could not read that file. Make a new STL export and try again.')
  }
}
id('choose').addEventListener('click',()=>file.click())
file.addEventListener('change',()=>{if(file.files.length)openModel(Array.from(file.files))})
id('reset').addEventListener('click',()=>openModel())
id('forget').addEventListener('click',()=>{clear();id('choose').focus()})
for(const b of eyes)b.addEventListener('click',()=>{
  view=b.dataset.view
  for(const other of eyes)other.setAttribute('aria-pressed',String(other===b))
  render()
})
mode.addEventListener('change',recalc)
axis.addEventListener('change',recalc)
want.addEventListener('input',recalc)
for(const type of ['dragover','drop'])window.addEventListener(type,e=>e.preventDefault())
bench.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))bench.classList.add('over')})
bench.addEventListener('dragleave',e=>{if(!bench.contains(e.relatedTarget))bench.classList.remove('over')})
bench.addEventListener('drop',e=>{bench.classList.remove('over');if(e.dataTransfer.files?.length)openModel(Array.from(e.dataTransfer.files))})
if('ResizeObserver' in window)new ResizeObserver(render).observe(stage)
else window.addEventListener('resize',render)
openModel()
