import {parse,exportSTL} from './geometry.js'
import {zipParts,Notice} from './archive.js'
import {draw,bounds} from './render.js'
let doc=null,demo=false
function visible(i){return i<0?doc.items:[doc.items[i]]}
const number=i=>String(i+1).padStart(2,'0')
function filename(i){
  const suffix=demo?'-'+doc.items[i].name.toLowerCase().replaceAll(' ','-'):''
  return 'item-'+number(i)+suffix+'.stl'
}
self.onmessage=async({data:m})=>{
  try{
    if(m.type==='open'){
      doc=null
      demo=m.example
      doc=await parse(m.buffer,m.ext)
      if(demo){
        const labels={T07_01:'Parker 00',T02_01:'Avery 12',T03_02:'Reed 21'}
        for(const i of doc.items)i.name=labels[i.name]||i.name
      }
      const parts=doc.items.map(({name,faces,size,meshes,dropped})=>({name,faces,size,meshes,dropped}))
      self.postMessage({type:'loaded',items:parts,kind:doc.kind,unit:doc.unit,hidden:doc.hidden,total:bounds(doc.items)})
    }else if(doc&&m.type==='view'){
      const r=draw(visible(m.selected),m.w,m.h,m.yaw,m.pitch,m.zoom,demo,m.selected,m.quick)
      self.postMessage({...r,type:'image',serial:m.serial},r.pix?[r.pix.buffer,r.hit.buffer]:[])
    }else if(doc&&m.type==='save'){
      const blob=m.zip?zipParts(doc.items.map((p,i)=>({file:filename(i),bytes:exportSTL([p])})))
        :new Blob([exportSTL(visible(m.selected))],{type:'model/stl'})
      const file=m.zip?'separate-parts.zip':m.selected<0?'full-layout.stl':filename(m.selected)
      self.postMessage({type:'ready',blob,file})
    }
  }catch(e){
    self.postMessage({type:'error',reason:e instanceof Notice?e.message:'Could not read this model. Try a smaller 3MF or STL export.',source:m.type})
  }
}
