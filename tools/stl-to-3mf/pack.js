// A 3MF model stores indexed mesh coordinates and an explicit length unit.
// Source model names and arbitrary STL headers never enter the package.
import {parse} from '../3mf-to-stl/geometry.js'
import {sizeFor} from './size-rule.js'
export {sizeFor}
import {need,zipParts} from '../3mf-to-stl/archive.js'

const maxFaces=180000
const tooBig='Choose an STL up to 16 MiB and 180,000 triangles. For a larger part, export a lighter mesh in CAD.'
const precision='One or more points would lose detail at this size. Move the part closer to its origin or change the units in CAD.'
const encoder=new TextEncoder()
const hdr='<?xml version="1.0" encoding="UTF-8"?>'
const types=hdr+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'
const rels=hdr+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'

function makeIndex(mesh){
  const pts=[],edges=new Map(),table=new Map()
  const p=mesh.positions,index=new Uint32Array(p.length/3)
  // Each edge must appear twice, in opposite directions. No rounding or stitching.
  for(let i=0;i<p.length;i+=3){
    const key=p[i]+','+p[i+1]+','+p[i+2]
    let no=table.get(key)
    if(no===undefined){
      no=pts.length/3
      table.set(key,no)
      pts.push(p[i],p[i+1],p[i+2])
    }
    index[i/3]=no
  }
  table.clear()
  const count=pts.length/3
  const adjacent=new Int32Array(index.length).fill(-1)
  let open=0
  for(let i=0;i<index.length;i++){
    const a=index[i],b=index[i%3===2?i-2:i+1]
    const key=a<b?a*count+b:b*count+a
    const ref=edges.get(key)
    if(ref===undefined){edges.set(key,a<b?i+1:-(i+1));open++;continue}
    need(ref!==0,'An edge belongs to more than two triangles. Repair a copy of the mesh before converting.')
    need((ref>0)!==(a<b),'Two neighboring triangles face inconsistent directions. Check the face normals in CAD.')
    const j=Math.abs(ref)-1
    adjacent[j]=Math.floor(i/3);adjacent[i]=Math.floor(j/3)
    edges.set(key,0)
    open--
  }
  need(!open,open.toLocaleString('en-US')+' open edge'+(open===1?'':'s')+'. This tool needs a closed mesh. Repair a copy in CAD and try again.')
  edges.clear()
  const shells=[],stack=[],seen=new Uint8Array(mesh.faces)
  for(let f=0;f<mesh.faces;f++){
    if(seen[f])continue
    need(shells.length<1024,'More than 1,024 separate shells. Split the model in CAD first.')
    let vol=0
    const off=f*9
    const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
    seen[f]=1;stack.push(f)
    while(stack.length){
      const ix=stack.pop(),i=ix*9
      for(let k=0;k<3;k++){
        const next=adjacent[ix*3+k]
        if(!seen[next]){seen[next]=1;stack.push(next)}
        low[k]=Math.min(low[k],p[i+k],p[i+3+k],p[i+6+k])
        high[k]=Math.max(high[k],p[i+k],p[i+3+k],p[i+6+k])
      }
      const x=p[i]-p[off],y=p[i+1]-p[off+1],z=p[i+2]-p[off+2]
      const a=p[i+3]-p[off],b=p[i+4]-p[off+1],c=p[i+5]-p[off+2]
      const d=p[i+6]-p[off],e=p[i+7]-p[off+1],g=p[i+8]-p[off+2]
      vol+=x*(b*g-c*e)+y*(c*d-a*g)+z*(a*e-b*d)
    }
    need(Number.isFinite(vol)&&vol!==0,'A closed section has zero net volume. Export a solid from CAD.')
    shells.push({vol,low,high})
  }
  // A cavity can have negative winding. A standalone inside-out shell cannot.
  for(const s of shells)if(s.vol<0)need(shells.some(b=>b.vol>0&&s.low.every((x,k)=>x>b.low[k]&&s.high[k]<b.high[k])),
    'An outer shell points inward. Recalculate the face normals in CAD before converting.')
  need(shells.reduce((v,s)=>v+s.vol,0)>0,'The mesh has no positive volume. Check its walls and normals.')
  return {points:Float32Array.from(pts),index,shells:shells.length}
}

export async function loadSTL(buffer){
  need(buffer instanceof ArrayBuffer&&buffer.byteLength&&buffer.byteLength<=16*1024*1024,tooBig)
  if(buffer.byteLength>=84){
    const n=new DataView(buffer).getUint32(80,true)
    if(buffer.byteLength===84+50*n)need(n<=maxFaces,tooBig)
  }
  const data=await parse(buffer,'stl')
  const mesh=data.items[0]
  need(mesh.faces+mesh.dropped<=maxFaces,tooBig)
  return {mesh,kind:data.kind,...makeIndex(mesh)}
}

const keyfile=(file,xml)=>({file,bytes:encoder.encode(xml)})
function geometry(model,factor){
  const {points:p,index:v}=model
  const rows=[hdr,'<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>']
  const seen=new Set()
  const scaled=x=>{
    const n=x*factor
    need(Number.isFinite(n)&&Math.abs(n)<100000&&Math.abs(Math.fround(n)-n)<=.0005,precision)
    return n
  }
  for(let j=0;j<p.length;j+=3){
    const x=scaled(p[j]),y=scaled(p[j+1]),z=scaled(p[j+2])
    const k=Math.fround(x)+','+Math.fround(y)+','+Math.fround(z)
    need(!seen.has(k),precision);seen.add(k)
    rows.push('<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>')
  }
  rows.push('</vertices><triangles>')
  for(let i=0;i<v.length;i+=3)rows.push('<triangle v1="'+v[i]+'" v2="'+v[i+1]+'" v3="'+v[i+2]+'"/>')
  rows.push('</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
  return rows.join('')
}

export async function convert(model,settings){
  const {mode,axis,value}=settings
  const {factor,mm}=sizeFor(model.mesh.size,mode,axis,value)
  const zip=zipParts([keyfile('[Content_Types].xml',types),keyfile('_rels/.rels',rels),keyfile('3D/3dmodel.model',geometry(model,factor))])
  need(zip.size<=32*1024*1024,'This 3MF would exceed the 32 MiB verification limit. Use a smaller source.')
  const blob=zip.slice(0,zip.size,'model/3mf')
  // Read the finished archive, then compare the actual coordinates with the source.
  const reopened=await parse(await blob.arrayBuffer(),'3mf')
  const a=reopened.items[0],b=model.mesh,err='The saved coordinates did not match the preview. No download was prepared.'
  need(reopened.unit==='millimeter'&&reopened.items.length===1&&a.faces===b.faces&&!a.dropped,err)
  for(let i=0;i<a.positions.length;i++)need(Math.abs(a.positions[i]-b.positions[i]*factor)<=.0005,err)
  need(a.size.every((n,k)=>Math.abs(n-mm[k])<=Math.min(.001,mm[k]*.0001)),precision)
  return {blob,mm,factor}
}
