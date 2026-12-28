import {frame} from './bed.js'
import {settings,plan} from './footprint.js'

const $=s=>document.getElementById(s),say=(k,v)=>{$(k).textContent=v}
const select=(a,b,v)=>{$(a).setAttribute('aria-pressed',String(v));$(b).setAttribute('aria-pressed',String(!v))}
const cw=$('drawing'),step=()=>Number($('angle').value)
const controls=['w','d','h','m','units']
const values=()=>Object.fromEntries(controls.map(k=>[k,$(k).value]))
const digits=(x,n=2)=>Math.abs(x)<5*10**(-n-1)?'0':Number(x.toFixed(n)).toString()
const mm=x=>digits(x,3)
const distance=x=>x>0&&x<.005?'<0.005':digits(x)
const angle=i=>digits(i/10,1)+'°'
const presets={mini:[180,180,180],prusa:[250,210,210],large:[256,256,256]}
const saveHint='Geometry only. Check placement in your slicer.'
let seq=0,worker=null,revision=0,renderId=0,fileURL=null,meta=null,bed=null,shown=null
let view='bed',yaw=-.43,pitch=.9,zoom=1,timer,drawFrame,running=false,pending=false,holding=null,saveBusy=false
function discardDownload(){
  revision++;saveBusy=false
  if(fileURL)URL.revokeObjectURL(fileURL)
  fileURL=null
  $('save').disabled=true;say('saving',saveHint)
}
function resetCamera(){yaw=-.43;pitch=.9;zoom=1;holding=null}
function wait(message){say('waiting',message);$('waiting').hidden=!message}
function closeModel(){
  seq++
  worker?.terminate();worker=null
  clearTimeout(timer);cancelAnimationFrame(drawFrame)
  running=false;pending=false;resetCamera()
  renderId++;discardDownload()
  meta=null;bed=null;shown=null
  $('workspace').hidden=true;$('clear').disabled=true
  $('file').value=''
  for(const k of ['filename','dimensions','details','reason','verdict','problem','invalid','bedSize','load'])say(k,'')
  $('problem').hidden=true;$('invalid').hidden=true
  cw.getContext('2d').clearRect(0,0,cw.width,cw.height)
  cw.setAttribute('aria-label','No part loaded')
  $('round').setAttribute('aria-pressed','false')
  $('square').setAttribute('aria-pressed','false')
  wait('')
}
function fail(s){
  closeModel()
  $('load').hidden=true
  say('problem',s);$('problem').hidden=false
}
function measure(){
  if(!meta)return
  discardDownload()
  $('invalid').hidden=true
  const i=step()
  say('deg',angle(i));$('angle').setAttribute('aria-valuetext',angle(i))
  try{
    bed=settings(values())
    shown=plan(meta.spans,meta.size[2],bed,i)
  }catch(e){
    bed=null;shown=null;renderId++
    $('result').dataset.state='unknown'
    say('verdict','Check the bed size');say('reason','')
    say('invalid',e.message);$('invalid').hidden=false
    say('bedSize','');say('dimensions','');say('scaleNote','')
    $('best').disabled=true;say('best','Best angle')
    cw.getContext('2d').clearRect(0,0,cw.width,cw.height)
    cw.setAttribute('aria-label','Preview unavailable until the bed settings are valid')
    wait('Enter the usable bed dimensions in millimeters.');return
  }
  const {now,best}=shown
  $('best').disabled=false
  say('best','Best angle · '+angle(best.i))
  $('result').dataset.state=now.status
  const sides=now.sides
  const fit=now.status==='inside'
  let title,why
  if(fit){
    title='Fits at '+angle(i)
    why=distance(now.gap)+' mm to the nearest edge. '+distance(now.gap-bed.M)+' mm left after your margin.'
    if(now.head<5)why+=' Height clearance is '+distance(now.head)+' mm.'
  }else if(now.head<-.000001){
    title='Too tall by '+distance(-now.head)+' mm'
    why='Turning on the bed leaves the height unchanged. Check another orientation in your slicer.'
  }else if(now.status==='edge'){
    title='Right on the limit'
    why='Less than 0.01 mm of clearance on at least one limit.'+(best.status==='inside'?' Try '+angle(best.i)+'.':' Check a larger usable bed.')
  }else{
    title=now.gap<-.000001?'Over the edge':'Needs more margin'
    why='Short by '+distance(bed.M-now.gap)+' mm per side on '+(sides[0]<=sides[1]?'width':'depth')+'.'
    if(best.status==='inside')why+=' Try '+angle(best.i)+' for '+distance(best.gap)+' mm to the edge.'
    else if(best.status==='edge')why+=' Even at '+angle(best.i)+' the fit is too close.'
    else why+=' No tested turn clears the limits.'
  }
  say('verdict',title);say('reason',why)
  say('dimensions','Original · '+meta.size.map(n=>mm(n*bed.scale)).join(' × ')+' mm')
  say('bedSize','At '+angle(i)+' · '+[now.width,now.depth,now.height].map(digits2).join(' × ')+' mm')
  say('details',meta.faces.toLocaleString('en-US')+' triangles'+(meta.shells>1?' · '+meta.shells+' shells':''))
  $('save').disabled=!fit
  say('save','Save '+angle(i)+' as 3MF')
  if(!fit)say('saving','Choose a position with clearance to save a 3MF.')
  schedule()
}
function digits2(n){return n>0&&n<.005?'<0.005':digits(n)}
function schedule(){
  if(!shown||!worker)return
  renderId++
  cancelAnimationFrame(drawFrame)
  drawFrame=requestAnimationFrame(paint)
}
function paint(){
  if(!shown||!worker)return
  if(running){pending=true;return}
  const r=cw.getBoundingClientRect()
  if(!r.width||!r.height)return
  const factor=Math.min(2,Math.max(1,window.devicePixelRatio||1),1350/r.width,1050/r.height)
  let w=Math.max(2,Math.round(r.width*factor)),h=Math.max(2,Math.round(r.height*factor))
  if(view==='bed'){
    w=Math.min(1420,Math.round(w*1.25))
    h=Math.min(1080,Math.round(h*1.25))
  }
  running=true;pending=false
  worker.postMessage({op:'draw',id:renderId,w,h,view,step:step(),yaw,pitch,zoom,quick:!!holding})
}
function receive(data){
  if(data.op==='open'){
    clearTimeout(timer)
    if(data.problem)return fail(data.problem)
    meta=data
    $('load').hidden=true;$('workspace').hidden=false
    wait('Drawing the part…')
    switchView('bed');measure()
  }else if(data.op==='draw'){
    running=false
    if(data.id===renderId&&shown){
      const r=cw.getBoundingClientRect()
      const factor=Math.min(2,Math.max(1,window.devicePixelRatio||1),1350/r.width,1050/r.height)
      cw.width=Math.max(2,Math.round(r.width*factor));cw.height=Math.max(2,Math.round(r.height*factor))
      if(data.problem){
        wait(data.problem)
        cw.setAttribute('aria-label',data.problem);say('scaleNote','')
      }else{
        const inc=frame(cw,view,data,bed,shown.now)
        say('scaleNote',view==='bed'?'Grid · '+mm(inc)+' mm':'')
        cw.setAttribute('aria-label',view==='bed'?$('bedSize').innerText+'. '+$('verdict').innerText+'. '+$('reason').innerText:'3D view. Drag to inspect or use the camera buttons. This does not change the saved angle.')
        cw.dataset.render=String(data.id)
        wait('')
      }
    }
    if(pending){pending=false;schedule()}
  }else if(data.op==='save'&&data.id===revision){
    saveBusy=false
    $('save').disabled=shown?.now.status!=='inside'
    if(data.problem){say('saving',data.problem);return}
    if(fileURL)URL.revokeObjectURL(fileURL)
    fileURL=URL.createObjectURL(data.blob)
    const a=document.createElement('a')
    a.href=fileURL;a.download='part-'+digits(step()/10,1).replace('.','-')+'deg.3mf'
    document.body.append(a);a.click();a.remove()
    say('saving','Prepared '+a.download+'. Confirm its size and position in the slicer.')
  }
}

function switchView(mode){
  holding=null;view=mode
  const top=mode==='bed'
  $('key').hidden=!top;$('cam').hidden=top
  cw.classList.toggle('examine',!top)
  cw.tabIndex=top?-1:0
  select('plate','orbit',top)
  schedule()
}
function cam(dx,dy,dz=1){
  yaw+=dx
  pitch=Math.min(Math.PI/2,Math.max(-Math.PI/2,pitch+dy))
  zoom=Math.min(4,Math.max(.4,zoom*dz));schedule()
}
function preset(){
  const v=presets[$('sampleBed').value]
  if(v)for(const [i,k] of ['w','d','h'].entries())$(k).value=v[i]
  measure()
}
function turn(i){
  if(!shown)return
  $('angle').value=i.toString()
  if(view!=='bed')switchView('bed')
  measure()
}
async function open(files,example){
  closeModel()
  const id=seq,file=files?.[0],demo=!!example
  if(!demo){
    if(files?.length!==1||!file.name.toLowerCase().endsWith('.stl'))return fail('Choose one .stl file. For a 3MF, save the part as an STL first.')
    if(!file.size||file.size>16*1024*1024)return fail('Use a nonempty STL up to 16 MiB and 180,000 triangles.')
  }
  if(demo){
    select('round','square',example==='rail')
    $('sampleBed').value='mini';$('m').value='4';preset()
  }
  $('units').value='mm';$('angle').value=demo?'450':'0'
  say('filename',demo?(example==='rail'?'Example · round ends':'Example · square ends'):file.name.replace(/[\u0000-\u001f\u202A-\u202E\u2066-\u2069]/g,'').slice(0,92))
  $('clear').disabled=false;say('load','Measuring '+$('filename').textContent+'…');$('load').hidden=false
  try{
    const f=demo?await fetch('./'+example+'.stl',{credentials:'omit'}):file
    if(id!==seq)return
    if(demo&&!f.ok)throw new Error('example')
    const buffer=await f.arrayBuffer()
    if(id!==seq)return
    worker=new Worker('./read.js',{type:'module'})
    worker.onmessage=e=>{if(seq===id)receive(e.data)}
    worker.onerror=e=>{if(seq===id)fail('Unable to finish reading this model. Try a smaller file or a current browser.')}
    timer=setTimeout(()=>{if(seq===id&&!meta)fail('The file took too long to check. Try a simpler mesh.')},30000)
    worker.postMessage({op:'open',buffer},[buffer])
  }catch{if(seq===id)fail('Could not open the STL. Use a current browser or try a smaller file.')}
}
$('choose').onclick=()=>$('file').click()
$('file').onchange=()=>{if($('file').files.length)open([...$('file').files])}
$('round').onclick=()=>open(null,'rail')
$('square').onclick=()=>open(null,'square-end')
$('clear').onclick=()=>{
  closeModel();say('load','Open an STL or choose a rail. The examples reset the bed size and margin.')
  $('load').hidden=false;$('choose').focus()
}
for(const k of ['dragover','drop'])window.addEventListener(k,e=>e.preventDefault())
$('work').ondragover=e=>{if(e.dataTransfer.types.includes('Files'))$('work').classList.add('over')}
$('work').ondragleave=e=>{if(!$('work').contains(e.relatedTarget))$('work').classList.remove('over')}
$('work').ondrop=e=>{
  $('work').classList.remove('over')
  if(e.dataTransfer.files.length)open([...e.dataTransfer.files])
}
for(const [key,val] of [['plate','bed'],['orbit','orbit']])$(key).onclick=()=>switchView(val)
for(const [key,values] of Object.entries({left:[-.22,0],right:[.22,0],up:[0,.22],down:[0,-.22],in:[0,0,1.19],out:[0,0,1/1.19]}))$(key).onclick=()=>cam(...values)
$('restore').onclick=()=>{resetCamera();schedule()}
cw.onpointerdown=e=>{
  if(view==='orbit'&&e.button===0&&holding===null){
    holding={id:e.pointerId,x:e.clientX,y:e.clientY}
    cw.setPointerCapture(e.pointerId)
  }
}
cw.onpointermove=e=>{
  if(holding?.id!==e.pointerId)return
  cam((e.clientX-holding.x)*.012,(e.clientY-holding.y)*.012)
  holding.x=e.clientX;holding.y=e.clientY
}
cw.onpointerup=cw.onpointercancel=cw.onlostpointercapture=e=>{
  if(holding?.id===e.pointerId){holding=null;schedule()}
}
cw.onkeydown=e=>{
  const k={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','-':'out',Home:'restore'}[e.key]
  if(view==='orbit'&&k){$(k).click();e.preventDefault()}
}
$('straight').onclick=()=>turn(0)
$('best').onclick=()=>{if(shown)turn(shown.best.i)}
$('angle').oninput=()=>{if(view!=='bed')switchView('bed');measure()}
$('sampleBed').onchange=preset
$('units').onchange=measure
for(const k of ['w','d','h','m'])$(k).oninput=()=>{if(k!=='m')$('sampleBed').value='custom';measure()}
$('save').onclick=()=>{
  if(!worker||!shown||shown.now.status!=='inside'||saveBusy)return
  saveBusy=true;$('save').disabled=true
  say('saving','Reopening the 3MF to check dimensions…')
  worker.postMessage({op:'save',id:++revision,step:step(),bed:values()})
}
if(window.ResizeObserver)new ResizeObserver(schedule).observe($('stage'))
else window.addEventListener('resize',schedule)
$('idle').hidden=true;$('app').hidden=false
open(null,'rail')
