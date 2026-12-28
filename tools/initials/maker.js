'use strict'
;(()=>{
 const get=id=>document.getElementById(id)
 const who=get('initials'),num=get('jersey'),problem=get('problem'),save=get('get'),out=get('feedback')
 const canvas=get('view'),init=out.textContent
 let model=null,color=0,angle=0,request=0
 const preview=()=>{
   cancelAnimationFrame(request)
   request=requestAnimationFrame(()=>{
     if(model){
       try{paintTag(canvas,model,color,angle)}
       catch{canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);get('empty').textContent='Preview unavailable in this browser.';get('empty').hidden=false}
     }else{canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height)}
   })
 }
 function update(){
   model=null;save.disabled=true;out.textContent=init
   who.removeAttribute('aria-invalid');num.removeAttribute('aria-invalid')
   try{
     model=initialTag(who.value,num.value)
     problem.hidden=true;problem.textContent=''
     get('empty').hidden=true
     canvas.setAttribute('aria-label','Preview of '+model.label+', '+model.width.toFixed(1)+' millimetres wide')
     get('mm').textContent=model.width.toFixed(1)+' × 22 × 3.4 mm'
     save.disabled=false
   }catch(e){
     problem.hidden=false;problem.textContent=e.message
     if(!/^[A-Za-z]{1,3}$/.test(who.value))who.setAttribute('aria-invalid','true')
     if(!/^\d{0,2}$/.test(num.value))num.setAttribute('aria-invalid','true')
     get('empty').textContent='Check the lettering to see your tag.'
     get('empty').hidden=false
     get('mm').textContent=''
     canvas.setAttribute('aria-label','No valid preview')
   }
   preview()
 }
 function group(id,fn){
   const buttons=Array.from(get(id).getElementsByTagName('button'))
   buttons.forEach((b,i)=>b.onclick=()=>{
     buttons.forEach(t=>t.setAttribute('aria-pressed',String(t===b)))
     fn(i);preview()
   })
 }
 group('angle',i=>angle=i)
 group('color',i=>color=i)
 for(let input of [who,num]){
   input.addEventListener('input',update)
   input.addEventListener('change',()=>{
     if(input===who&&/^[a-zA-Z]{1,3}$/.test(who.value))who.value=who.value.toUpperCase()
     update()
   })
   input.addEventListener('click',()=>{if(input.value===input.defaultValue)input.select()},{once:true})
 }
 save.onclick=()=>{
   update()
   if(!model)return
   try{
     const url=URL.createObjectURL(new Blob([model.file],{type:'model/stl'}))
     let link=document.createElement('a')
     link.href=url;link.download=model.filename;link.hidden=true
     document.body.append(link);link.click();link.remove()
     setTimeout(()=>URL.revokeObjectURL(url),60000)
     out.textContent=model.filename+' is ready. Look in Downloads and open it in your slicer.'
   }catch{out.textContent='This browser blocked the download. Try a current desktop browser.'}
 }
 window.addEventListener('pageshow',update)
 window.addEventListener('resize',preview)
 update()
 get('studio').hidden=false;get('studio').removeAttribute('inert')
})()
