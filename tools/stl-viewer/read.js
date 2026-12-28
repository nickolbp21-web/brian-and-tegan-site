import {loadSTL,convert} from '../stl-to-3mf/pack.js'
import {draw} from '../3mf-to-stl/render.js'
import {Notice,need} from '../3mf-to-stl/archive.js'
import {scan,settings,place} from './footprint.js'

let model,spans
self.onmessage=async({data:a})=>{
  const {op,id}=a
  try{
    if(op==='open'){
      model=await loadSTL(a.buffer)
      need(!model.mesh.dropped,'The file contains zero-area triangles. Repair a copy before checking its fit.')
      spans=scan(model.points)
      const {size,faces}=model.mesh
      self.postMessage({op,size,faces,spans,kind:model.kind,shells:model.shells})
    }
    if(op==='draw'&&model){
      const yaw=a.view==='bed'?a.step*Math.PI/1800:a.yaw
      const pitch=a.view==='bed'?0:a.pitch
      const f=draw([model.mesh],a.w,a.h,yaw,pitch,a.view==='bed'?1:a.zoom,false,1,a.quick)
      need(f.pix,'The triangles are too dense for this view. The size check still works.')
      self.postMessage({op,id,w:f.w,h:f.h,pix:f.pix},[f.pix.buffer])
    }
    if(op==='save'&&model){
      const result=place(model,settings(a.bed),a.step,spans)
      const {blob}=await convert(result,{mode:'mm'})
      self.postMessage({op,id,blob})
    }
  }catch(e){
    const message=e instanceof Notice?e.message:'This browser could not complete the check. Try a smaller STL or a fresh export.'
    self.postMessage({op,id,problem:message})
  }
}
