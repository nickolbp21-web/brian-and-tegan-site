import {parser} from '../3mf-to-stl/sax-2.0.1.js'
import {unzip,Notice,need,limits} from '../3mf-to-stl/archive.js'

// Only numeric estimates leave this reader. No instruction is interpreted or sent.
const unreadable='No usable Bambu Studio time. Enter the total from the sliced plate.'
const invalid='The slice information is incomplete or inconsistent. Enter the plate time manually.'
const unsliced='No sliced plates found. Save the sliced file from Bambu Studio or enter the total time.'
const maxSeconds=999*3600+3599
export function seconds(text){
  const m=/^(?:(\d{1,2})d\s*)?(?:(\d{1,3})h\s*)?(?:(\d{1,2})m\s*)?(?:(\d{1,2})s)?$/.exec(text.trim())
  need(m&&m[0].length&&(!m[1]||Number(m[2]||0)<24)&&Number(m[3]||0)<60&&Number(m[4]||0)<60,unreadable)
  const n=m.slice(1).reduce((t,v,i)=>t+(Number(v)||0)*[86400,3600,60,1][i],0)
  need(n>=1&&n<=maxSeconds,unreadable)
  return n
}
export function plainHeader(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/)
  need(/^;\s*HEADER_BLOCK_START\s*$/i.test(lines[0]),unreadable)
  const end=lines.findIndex(l=>/^;\s*HEADER_BLOCK_END\s*$/i.test(l))
  need(end>1,unreadable)
  const head=lines.slice(1,end)
  need(head.every(line=>line.length<=8192&&/^\s*(?:;.*)?$/.test(line))&&head.some(line=>/^;\s*BambuStudio\s+[\d.]+/i.test(line)),unreadable)
  const times=head.filter(l=>/total estimated time\s*:/i.test(l))
  need(times.length===1,unreadable)
  const row=/^;\s*(?:model printing time:\s*([^;]+);\s*)?total estimated time:\s*([^;]+)\s*$/i.exec(times[0])
  need(row,unreadable)
  const total=seconds(row[2]),model=row[1]?seconds(row[1]):null
  need(model===null||model<=total,invalid)
  return [{index:null,total,model}]
}
export function metadata(s,has){
  need(!/<!|\0/.test(s),invalid)
  const xml=parser(true,{strictEntities:true,maxTagDepth:36,maxBufferLength:65536,maxEntityCount:6000,maxEntityDepth:1})
  let depth=[],plate=null,root=false,items=[],ids=new Set(),count=0
  xml.onopentag=t=>{
    const parent=depth.at(-1),tag=t.name
    need(++count<=24000&&tag.length<=90,invalid)
    if(!depth.length){need(!root&&tag==='config',invalid);root=true}
    if(tag==='plate'){
      need(parent==='config'&&depth.length===1&&!plate,invalid)
      plate=Object.create(null)
    }
    if(plate&&parent==='plate'&&tag==='metadata'){
      const k=t.attributes.key
      if(k==='index'||k==='prediction'){
        need(!Object.hasOwn(plate,k),invalid)
        plate[k]=t.attributes.value
      }
    }
    depth.push(tag)
  }
  xml.onclosetag=()=>{
    const tag=depth.pop()
    if(tag!=='plate')return
    need(plate&&/^[1-9]\d{0,2}$/.test(plate.index)&&/^[1-9]\d{0,6}$/.test(plate.prediction),invalid)
    const index=Number(plate.index),total=Number(plate.prediction)
    need(!ids.has(index)&&total<=maxSeconds&&items.length<64,invalid)
    need(has('Metadata/plate_'+index+'.gcode'),unsliced)
    ids.add(index)
    items.push({index,total,model:null})
    plate=null
  }
  xml.onerror=xml.ondoctype=()=>{throw new Notice(invalid)}
  xml.write(s).close()
  need(root&&!depth.length&&items.length,unsliced)
  return items.sort((a,b)=>a.index-b.index)
}
export async function readFile(file){
  const lower=file.name.toLowerCase()
  need(file.size>0,'The file is empty. Open a sliced Bambu Studio export.')
  if(lower.endsWith('.gcode')){
    const prefix=await file.slice(0,32768).text()
    return plainHeader(prefix)
  }
  need(lower.endsWith('.3mf'),'Open a sliced Bambu .3mf or .gcode file. You can also enter hours, minutes and seconds.')
  need(file.size<=limits.bytes,'This 3MF exceeds 32 MiB. Export one plate, use plain G-code or type the time.')
  const zip=unzip(await file.arrayBuffer())
  const key='Metadata/slice_info.config'
  need(zip.has(key),unsliced)
  let bytes
  try{bytes=await zip.read(key,524288)}
  catch{throw new Notice('Could not read the slice information. Try a smaller file or type the time.')}
  return metadata(new TextDecoder('utf-8',{fatal:true}).decode(bytes),zip.has)
}
export const reason=e=>e instanceof Notice?e.message:invalid
