// A bed-fit check for a rigid body with its original Z orientation.
// Each X/Y extremum is on the convex hull. Interior vertices cannot change a fit.
import {need} from '../3mf-to-stl/archive.js'
export const count=1800
const rad=i=>i*Math.PI/count,turn=2*Math.PI
const norm=a=>a<0?a+turn:a
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
function hull(points){
  const xy=Array.from({length:points.length/3},(_,i)=>[points[3*i],points[3*i+1]])
  xy.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  const ordered=xy.filter((p,k)=>!k||p[0]!==xy[k-1][0]||p[1]!==xy[k-1][1])
  function half(list){
    const h=[]
    for(const p of list){
      while(h.length>1&&cross(h.at(-2),h.at(-1),p)<=0)h.pop()
      h.push(p)
    }
    h.pop()
    return h
  }
  const loop=half(ordered).concat(half(ordered.reverse()))
  need(loop.length>2,'This STL has no measurable top view. Export a closed, solid part.')
  return loop
}
export function scan(points){
  const ring=hull(points)
  // A vertex supports all directions between its incoming and outgoing
  // outward edge normals. Index outgoing angles to query the four extrema.
  const fan=ring.map((p,i)=>{
    const q=ring[(i+1)%ring.length]
    return [norm(Math.atan2(p[0]-q[0],q[1]-p[1])),p]
  }).sort((a,b)=>a[0]-b[0])
  function far(x,y){
    const a=norm(Math.atan2(y,x))
    let l=0,r=fan.length
    while(l<r){
      const m=(l+r)>>1
      if(fan[m][0]<a)l=m+1
      else r=m
    }
    const p=fan[l%fan.length][1]
    return p[0]*x+p[1]*y
  }
  // The opposite 180 degrees have the same extents on a rectangular bed.
  const spans=new Float64Array(2*count)
  for(let i=0;i<count;i++){
    const c=Math.cos(rad(i)),s=Math.sin(rad(i))
    spans[i*2]=far(c,-s)+far(-c,s)
    spans[i*2+1]=far(s,c)+far(-s,-c)
  }
  return spans
}
export function settings({w,d,h,m,units}){
  const fields=[w,d,h,m].map((s,i)=>{
    const val=String(s).trim()
    need(/^(?:\d{1,5}(?:\.\d{0,3})?|\.\d{1,3})$/.test(val)&&Number(val)<=(i===3?999:3000)&&Number(val)>=(i===3?0:1),
      i===3?'Enter an edge margin from 0 to 999 mm, with up to three decimal places.':'Enter width, depth and height from 1 to 3,000 mm. Use a decimal point and up to three decimal places.')
    return Number(val)
  })
  const [W,D,H,M]=fields
  need(2*M<Math.min(W,D),'Reduce the edge margin. It currently takes up the entire width or depth.')
  const scale=({mm:1,cm:10,inch:25.4})[units]
  need([1,10,25.4].includes(scale),'Select the unit used when the STL was made.')
  return {W,D,H,M,scale}
}
export function plan(spans,z,bed,step){
  need(spans.length===2*count&&Number.isInteger(step)&&step>=0&&step<count,'Select a turn between 0° and 179.9°.')
  const {W,D,H,M,scale}=bed
  const selected=i=>{
    const width=spans[i*2]*scale,depth=spans[i*2+1]*scale,height=z*scale
    const sides=[(W-width)/2,(D-depth)/2]
    const gap=Math.min(...sides)
    const head=H-height
    const room=Math.min(gap-M,head)
    // Never recommend a just-touching part. Report the narrow band around
    // the boundary separately from positive clearance and a definite miss.
    const status=room<-.000001?'outside':room<.01?'edge':'inside'
    return {i,width,depth,height,sides,gap,head,status}
  }
  let best=selected(0)
  for(let i=1;i<count;i++){
    const p=selected(i)
    if(p.gap>best.gap+1e-7)best=p
  }
  return {now:selected(step),straight:selected(0),best}
}
export function place(model,bed,step,spans){
  const p=plan(spans,model.mesh.size[2],bed,step).now
  need(p.status==='inside','Choose a position with clearance before saving a 3MF.')
  const {scale,W,D}=bed
  const c=Math.cos(rad(step))*scale,s=Math.sin(rad(step))*scale
  const out=new Float64Array(model.points.length)
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<out.length;i+=3){
    const x=model.points[i],y=model.points[i+1]
    out[i]=c*x-s*y
    out[i+1]=s*x+c*y
    out[i+2]=model.points[i+2]*scale
    for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],out[i+k])
      max[k]=Math.max(max[k],out[i+k])
    }
  }
  const size=max.map((n,k)=>n-min[k])
  need(size.every((v,k)=>Math.abs(v-[p.width,p.depth,p.height][k])<.00001),'The mesh and the footprint differ. Check the part in a slicer.')
  const base=[(W-size[0])/2,(D-size[1])/2,0]
  for(let i=0;i<out.length;i++)out[i]=out[i]-min[i%3]+base[i%3]
  const positions=new Float64Array(model.index.length*3)
  for(let i=0;i<model.index.length;i++){
    for(let k=0;k<3;k++)positions[3*i+k]=out[3*model.index[i]+k]
  }
  return {points:out,index:model.index,mesh:{size,positions,faces:model.mesh.faces}}
}
