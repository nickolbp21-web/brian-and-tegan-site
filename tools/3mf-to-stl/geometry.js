import {parser} from './sax-2.0.1.js'
import {unzip,need,limits,Notice,pathKey} from './archive.js'

const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
const prod='http://schemas.microsoft.com/3dmanufacturing/production/2015/06'
const materials='http://schemas.microsoft.com/3dmanufacturing/material/2015/02'
const rels='http://schemas.openxmlformats.org/package/2006/relationships'
const modelRel='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'
const factors=new Map([['micron',.001],['millimeter',1],['centimeter',10],['inch',25.4],['foot',304.8],['meter',1000]])
const plain=new TextDecoder('utf-8',{fatal:true})
const number=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
const bad='The model has incomplete or invalid geometry. Save the unsliced project as a new 3MF or STL.'
const big='This file exceeds 400,000 triangles, 500,000 source vertices or 512 build items. Try one plate at a time.'
const absent='No printable mesh was found. Sliced print instructions alone are not a model. Save an unsliced project or STL.'
const policy='This project requires a 3MF extension the reader cannot apply. Export the mesh from the original slicer instead.'
const id=[1,0,0,0,1,0,0,0,1,0,0,0]
const attr=(t,n)=>Object.hasOwn(t.attributes,n)?t.attributes[n].value:undefined
const positive=v=>{need(typeof v==='string'&&/^[1-9]\d{0,9}$/.test(v)&&+v<=2147483647,bad);return +v}
const decimal=v=>{need(typeof v==='string'&&v.length<48&&number.test(v)&&Math.abs(+v)<1e10,bad);return +v}
const index=(v,n)=>{need(typeof v==='string'&&/^\d{1,10}$/.test(v)&&+v<n,bad);return +v}
const yesNo=v=>{need(v==null||['true','false','1','0'].includes(v),bad);return v!=='0'&&v!=='false'}
const label=v=>(v||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,76)
const det=m=>m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6])
function matrix(raw){
  if(raw===undefined)return id
  let m=raw.trim().split(/\s+/)
  need(m.length===12,bad);m=m.map(decimal)
  need(Math.abs(det(m))>1e-20,'One part has a singular transform. Use the original design to restore its size.')
  return m
}
// Row vectors, in 3MF order. Apply the inner placement before the outer one.
function combine(a,b){
  const c=[]
  for(let i=0;i<12;i++) {
    const r=i-i%3,k=i%3
    c[i]=a[r]*b[k]+a[r+1]*b[k+3]+a[r+2]*b[k+6]+(r===9?b[i]:0)
    need(Number.isFinite(c[i]),bad)
  }
  return c
}
function xml(bytes,open,close=()=>{}){
  let doc
  try{doc=plain.decode(bytes)}catch{throw new Notice('This reader needs UTF-8 XML in the 3MF package.')}
  need(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(doc),'This 3MF contains unsupported XML declarations. Use a standard project export.')
  const r=parser(true,{xmlns:true,strictEntities:true,maxTagDepth:64,maxBufferLength:256*1024,maxEntityCount:50000,maxEntityDepth:1})
  let path=[],roots=0
  r.onopentag=t=>{
    if(!path.length)need(++roots===1,bad)
    need(path.length<64,bad)
    open(t,path.at(-1),path.length)
    path.push(t)
  }
  r.onclosetag=()=>{const top=path.pop();need(top,bad);close(top,path.at(-1))}
  r.ondoctype=()=>{throw new Notice(bad)}
  r.onerror=()=>{throw new Notice('The 3MF contains unreadable XML. Export it again from the original app.')}
  for(let i=0;i<doc.length;){
    let k=Math.min(i+32768,doc.length)
    if(k<doc.length&&/[\ud800-\udbff]/.test(doc[k-1]))k--
    r.write(doc.slice(i,k));i=k
  }
  r.close();need(!path.length&&roots===1,bad)
}
function internal(value,base){
  need(value&&value.length<512&&!/^[\w+.-]+:|^\/\/|\\|[?#]/.test(value),'A model reference points outside the archive. Only files inside the project are supported.')
  let decoded
  try{decoded=decodeURIComponent(value)}catch{throw new Notice(bad)}
  return pathKey(decoded.startsWith('/')?decoded:base+decoded)
}
async function relationships(zip,path,base){
  let list=new Set()
  xml(await zip.read(path,512*1024),(t,parent,depth)=>{
    if(!depth)need(t.local==='Relationships'&&t.uri===rels,bad)
    if(depth===1&&t.local==='Relationship'&&t.uri===rels&&attr(t,'Type')===modelRel){
      need((attr(t,'TargetMode')||'Internal')==='Internal','The 3MF needs an external model. Only self-contained files are supported.')
      list.add(internal(attr(t,'Target'),base))
    }
  })
  return list
}
function readRef(t,model,allowed){
  let path=model.key
  const address=Object.values(t.attributes).find(v=>v.local==='path'&&v.uri===prod)
  if(address){
    path=internal(address.value,'')
    need(model.root&&allowed.has(path),'The project references an undeclared model file. Re-export it from the original app.')
  }
  const enabled=yesNo(attr(t,'printable'))
  return {path,ref:positive(attr(t,'objectid')),mx:matrix(attr(t,'transform')),enabled}
}

function parseModel(bytes,key,root,allowed,count){
  const model={key,root,objects:new Map(),build:[],unit:'millimeter'}
  let obj=null,build=false,res=false,mesh=false,vertices=false,triangles=false
  let components=false,skip=null
  const named=(t,n)=>t?.uri===core&&t?.local===n
  xml(bytes,(t,parent,depth)=>{
    if(!depth){
      need(named(t,'model'),'This file does not use the 3MF Core 2015/02 model format.')
      model.unit=attr(t,'unit')??'millimeter'
      need(factors.has(model.unit),'The project uses an unknown measurement unit. Check the source scale.')
      const required=(attr(t,'requiredextensions')||'').trim().split(/\s+/).filter(Boolean)
      for(const n of required)need([prod,materials,core].includes(t.ns[n]),policy)
      return
    }
    if(skip!==null)return
    if(t.uri!==core){skip=t;return}
    switch(t.local){
      case 'resources':need(!res&&depth===1,bad);res=true;break
      case 'build':need(!build&&depth===1,bad);build=true;break
      case 'object':{
        need(named(parent,'resources')&&!obj,bad)
        const idx=positive(attr(t,'id'))
        need(!model.objects.has(idx)&&++count.objects<=4096,bad)
        obj={id:idx,name:label(attr(t,'name')),kind:attr(t,'type')||'model',pts:null,tri:null,refs:null}
        model.objects.set(idx,obj);break
      }
      case 'mesh':
        need(obj&&named(parent,'object')&&!obj.pts&&!obj.refs,bad)
        obj.pts=[];obj.tri=[];mesh=true;vertices=false;triangles=false;break
      case 'vertices':
        need(mesh&&!vertices&&named(parent,'mesh'),bad);vertices=true;break
      case 'triangles':
        need(mesh&&vertices&&obj.pts.length&&!triangles&&named(parent,'mesh'),bad);triangles=true;break
      case 'vertex':
        need(mesh&&named(parent,'vertices'),bad);need(++count.points<=limits.points,big)
        obj.pts.push(decimal(attr(t,'x')),decimal(attr(t,'y')),decimal(attr(t,'z')));break
      case 'triangle':{
        need(mesh&&named(parent,'triangles'),bad);need(++count.faces<=limits.faces,big)
        const n=obj.pts.length/3
        obj.tri.push(index(attr(t,'v1'),n),index(attr(t,'v2'),n),index(attr(t,'v3'),n));break
      }
      case 'components':
        need(obj&&!obj.refs&&!obj.pts&&named(parent,'object'),bad)
        components=true;obj.refs=[];break
      case 'component':
        need(components&&named(parent,'components')&&++count.refs<=8192,bad)
        obj.refs.push(readRef(t,model,allowed));break
      case 'item':
        need(named(parent,'build'),bad)
        need(model.build.length<limits.items,big)
        model.build.push(readRef(t,model,allowed));break
      default:
        skip=t
    }
  },(t,parent)=>{
    if(skip!==null){if(t===skip)skip=null;return}
    if(named(t,'mesh')){
      need(mesh&&obj.pts.length>=9&&obj.tri.length>=3,bad)
      obj.pts=new Float64Array(obj.pts);obj.tri=new Uint32Array(obj.tri);mesh=false
    }else if(named(t,'components')){need(obj.refs.length,bad);components=false}
    else if(named(t,'object')){obj=null}
  })
  need(!root||model.build.length,absent)
  return model
}

const precision='The coordinates are out of range or lose detail in STL. Try moving the part closer to the origin in your slicer.'
const degenerate='A triangle collapsed to a line or point. Check the object in your slicer, repair a copy and try again.'
function finish(positions,name){
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  need(positions.length>=9&&positions.length%9===0,absent)
  for(let i=0;i<positions.length;i++){
    let n=positions[i];need(Math.abs(n)<=1e7,precision)
    const k=i%3
    if(n<low[k])low[k]=n
    if(n>high[k])high[k]=n
  }
  const size=high.map((v,k)=>v-low[k])
  let area=0,dropped=0,write=0
  for(let i=0;i<positions.length;i+=9){
    const x=positions[i],y=positions[i+1],z=positions[i+2]
    const u=positions[i+3]-x,v=positions[i+4]-y,w=positions[i+5]-z,a=positions[i+6]-x,b=positions[i+7]-y,c=positions[i+8]-z
    const d=Math.hypot(v*c-w*b,w*a-u*c,u*b-v*a)
    if(d===0){dropped++;continue}
    area+=d*.5
    if(write!==i)positions.copyWithin(write,i,i+9)
    write+=9
  }
  need(write,degenerate)
  if(dropped) {
    const valid=finish(positions.slice(0,write),name)
    valid.dropped=dropped
    return valid
  }
  return {name,positions,low,high,size,area,faces:write/9,dropped}
}
async function threeMF(buffer){
  const zip=unzip(buffer)
  const roots=await relationships(zip,'_rels/.rels','')
  need(roots.size===1,'This package must have one 3D start model. A print job without model geometry cannot be converted.')
  const key=roots.values().next().value
  const split=key.lastIndexOf('/')+1,base=key.slice(0,split),path=base+'_rels/'+key.slice(split)+'.rels'
  const allowed=zip.has(path)?await relationships(zip,path,base):new Set()
  const count={refs:0,faces:0,points:0,objects:0},models=new Map()
  const root=parseModel(await zip.read(key),key,true,allowed,count)
  models.set(key,root)
  const factor=factors.get(root.unit)
  const needed=new Set([...root.build,...Array.from(root.objects.values()).flatMap(v=>v.refs||[])].map(r=>r.path))
  need(needed.size<=512,big)
  for(const path of needed)if(!models.has(path)){
    const sub=parseModel(await zip.read(path),path,false,allowed,count)
    need(sub.unit===root.unit,'Submodels use different units. Export the whole project in one unit first.')
    models.set(path,sub)
  }
  const names=new Map()
  const settings=['metadata/model_settings.config','metadata/slic3r_pe_model.config']
  for(const meta of settings)if(zip.has(meta)){
    let current=null
    xml(await zip.read(meta,4*1048576),(t,parent)=>{
      if(t.local==='object')current=attr(t,'id')
      if(t.local==='part') need(!attr(t,'subtype')||attr(t,'subtype')==='normal_part','This model uses slicer modifiers, supports or cuts. Export the final solid from the slicer to keep its shape.')
      if(t.local==='metadata'){
        const key=attr(t,'key'),v=attr(t,'value')
        if(current&&key==='name'&&parent?.local==='object')names.set(+current,label(v))
        if(key==='modifier'&&v==='1'||key==='volume_type'&&v&&v!=='ModelPart'&&v!=='0'){
          throw new Notice('This file uses slicer modifiers. Export a finished solid from the original slicer.')
        }
      }
    },t=>{if(t.local==='object')current=null})
  }
  let total=0,paths=0,hidden=0
  const items=[]
  for(const r of root.build){
    if(!r.enabled){hidden++;continue}
    let num=0,chunks=[]
    const resolve=(ref,parent,chain)=>{
      need(chain.size<48&&++paths<=16384,big)
      const obj=models.get(ref.path)?.objects.get(ref.ref)
      need(obj,'An item refers to missing model geometry. Use the original project with all its objects.')
      need(obj.kind==='model'||obj.kind==='surface','This file includes support or non-model objects. Export a model-only 3MF before converting.')
      need(!chain.has(obj),'The project contains a circular assembly. Save a new copy from your design app.')
      const m=combine(ref.mx,parent)
      if(obj.refs){
        chain.add(obj)
        for(const child of obj.refs)resolve(child,m,chain)
        chain.delete(obj)
      }else{
        need(obj.pts&&obj.tri,absent)
        total+=obj.tri.length/3;need(total<=limits.faces,big)
        chunks.push([obj,m]);num+=obj.tri.length*3
      }
    }
    resolve(r,id,new Set())
    const target=new Float32Array(num)
    let current=0
    for(const [obj,m] of chunks){
      const flip=det(m)<0
      const a=obj.pts,faces=obj.tri
      for(let i=0;i<faces.length;i++){
        let ix=flip&&i%3?i+(i%3===1?1:-1):i
        const j=faces[ix]*3,x=a[j],y=a[j+1],z=a[j+2]
        for(let k=0;k<3;k++){
          const val=(x*m[k]+y*m[k+3]+z*m[k+6]+m[k+9])*factor
          target[current]=val
          need(Math.abs(target[current]-val)<.003,precision)
          current++
        }
      }
    }
    const obj=models.get(r.path).objects.get(r.ref)
    const name=obj.name||(r.path===key&&names.get(r.ref))||'Item '+String(items.length+1).padStart(2,'0')
    items.push({...finish(target,name),meshes:chunks.length})
  }
  need(items.length,absent)
  return {items,hidden,unit:root.unit,kind:'3MF',models:models.size}
}

function openSTL(buffer){
  const view=new DataView(buffer)
  const n=buffer.byteLength>=84?view.getUint32(80,true):0
  let positions,encoding
  if(n>0&&84+n*50===buffer.byteLength){
    need(n<=limits.faces,big)
    encoding='Binary STL';positions=new Float32Array(n*9)
    for(let i=0;i<n;i++)for(let k=0;k<9;k++)positions[i*9+k]=view.getFloat32(96+50*i+k*4,true)
  }else{
    const err='This is not a complete binary or ASCII STL. Check the file size or export it again.'
    let text
    try{text=plain.decode(buffer)}catch{throw new Notice(err)}
    need(!text.includes('\0')&&/^\s*solid\b/i.test(text),err)
    encoding='ASCII STL'
    const values=[]
    let state=0
    // Accept consecutive solids. A standalone STL has no standard object table.
    const lines=/[^\r\n]+/g
    for(const row of text.matchAll(lines)){
      const l=row[0].trim().toLowerCase()
      if(!l)continue
      need(l.length<=4096,err)
      let a=l.split(/\s+/)
      switch(state){
        case 0:need(a[0]==='solid',err);state=1;break
        case 1:
          if(a[0]==='endsolid'){state=0;break}
          need(a.length===5&&a[0]==='facet'&&a[1]==='normal',err)
          for(let k=2;k<5;k++)decimal(a[k])
          state=2;break
        case 2:need(a.length===2&&a[0]==='outer'&&a[1]==='loop',err);state=3;break
        case 3:case 4:case 5:
          need(a.length===4&&a[0]==='vertex',err)
          values.push(decimal(a[1]),decimal(a[2]),decimal(a[3]));need(values.length<=limits.faces*9,big);state++;break
        case 6:need(l==='endloop',err);state=7;break
        case 7:need(l==='endfacet',err);state=1;break
      }
    }
    need(state===0&&values.length,err)
    positions=Float32Array.from(values)
  }
  return {items:[{...finish(positions,'STL mesh'),meshes:1}],unit:null,kind:encoding,hidden:0,models:1}
}
export async function parse(buffer,ext){
  need(buffer instanceof ArrayBuffer&&buffer.byteLength&&buffer.byteLength<=limits.bytes,'Choose one non-empty .3mf or .stl up to 32 MiB.')
  need(ext==='3mf'||ext==='stl','Choose a 3MF or STL file. If your download is a ZIP, extract the model first.')
  try{return ext==='3mf'?await threeMF(buffer):openSTL(buffer)}
  catch(e){if(e instanceof Notice)throw e;throw new Notice(bad)}
}

export function exportSTL(items){
  const n=items.reduce((a,b)=>a+b.faces,0)
  need(n>0&&n<=limits.faces,big)
  const buf=new ArrayBuffer(84+50*n),out=new DataView(buf)
  const bytes=new Uint8Array(buf)
  bytes.set(new TextEncoder().encode('Geometry in mm. Check orientation and size before slicing.'))
  out.setUint32(80,n,true)
  let p=84
  for(const item of items){
    const v=item.positions
    for(let i=0;i<v.length;i+=9){
      let ux=v[i+3]-v[i],uy=v[i+4]-v[i+1],uz=v[i+5]-v[i+2]
      let vx=v[i+6]-v[i],vy=v[i+7]-v[i+1],vz=v[i+8]-v[i+2]
      let a=uy*vz-uz*vy,b=uz*vx-ux*vz,c=ux*vy-uy*vx,len=Math.hypot(a,b,c)
      need(len,degenerate)
      out.setFloat32(p,a/len,true);out.setFloat32(p+4,b/len,true);out.setFloat32(p+8,c/len,true);p+=12
      for(let k=0;k<9;k++){out.setFloat32(p,v[i+k],true);p+=4}
      p+=2
    }
  }
  return bytes
}
