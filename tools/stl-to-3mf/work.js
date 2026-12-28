import {loadSTL,convert} from './pack.js'
import {draw} from '../3mf-to-stl/render.js'
import {Notice} from '../3mf-to-stl/archive.js'

let model
// Pitch is the tilt away from a view straight down the Z axis.
const views={angle:[-.34,.60],top:[0,0],side:[0,Math.PI/2]}
self.onmessage=async({data:m})=>{
  try{
    if(m.kind==='read'){
      model=await loadSTL(m.buffer)
      const {mesh,kind}=model
      self.postMessage({kind:'opened',format:kind,dim:mesh.size,faces:mesh.faces,dropped:mesh.dropped})
    }else if(model&&m.kind==='export'){
      const {blob}=await convert(model,m.params)
      self.postMessage({kind:'ready',id:m.id,blob})
    }else if(model&&m.kind==='view'){
      const image=draw([model.mesh],m.w,m.h,...views[m.view],1,false,0,false)
      if(!image.pix)throw new Notice('Preview too dense. Check the dimensions in your slicer.')
      self.postMessage({kind:'render',w:image.w,h:image.h,pix:image.pix,id:m.id},[image.pix.buffer])
    }
  }catch(e){
    const message=e instanceof Notice?e.message:'The browser could not finish the conversion. Try a smaller STL or export a new copy.'
    self.postMessage({kind:'problem',stage:m.kind,id:m.id,message})
  }
}
