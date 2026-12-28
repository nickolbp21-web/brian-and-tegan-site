// A bounded reader for local OPC/ZIP members. No entry is ever written to disk.
export class Notice extends Error {}
export function need(ok, message){ if(!ok) throw new Notice(message) }
const crcs=Uint32Array.from({length:256},(_,number)=>{
  for(let i=0;i<8;i++) number=number&1?0xedb88320^(number>>>1):number>>>1
  return number
})
export function crc(bytes){
  let c=-1
  for(let i=0;i<bytes.length;i++)c=(c>>>8)^crcs[(c^bytes[i])&255]
  return (c^-1)>>>0
}
const utf8=new TextDecoder('utf-8',{fatal:true})
const MB=1048576
export const limits={bytes:32*MB,expanded:80*MB,faces:400000,points:500000,items:512}
const damaged='The 3MF container is incomplete or damaged. Export a fresh copy of the project.'
const locked='This file contains protected data. Please use a regular, unprotected model you have permission to convert.'
export function pathKey(name){
  let p=name.startsWith('/')?name.slice(1):name
  need(p&&p.length<=512&&!/[\\:?#\u0000-\u001f]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'), 'A model path is invalid. Use a standard 3MF project with files inside the package.')
  return p.toLowerCase()
}
export function unzip(buf){
  const bytes=new Uint8Array(buf),view=new DataView(buf)
  const short=p=>view.getUint16(p,true),int=p=>view.getUint32(p,true)
  let end=bytes.length-22
  const stop=Math.max(0,end-65535)
  while(end>=stop&&(int(end)!==0x06054b50||end+22+short(end+20)!==bytes.length))end--
  need(end>=stop,damaged)
  const length=short(end+10),index=int(end+16)
  need(short(end+4)===0&&short(end+6)===0&&length===short(end+8)&&length&&length<=4096&&index+int(end+12)===end,
    'Use a single standard ZIP-based 3MF with up to 4,096 members. ZIP64 and split archives are not supported.')
  let files=new Map(),p=index
  for(let i=0;i<length;i++){
    need(p+46<=end&&int(p)===0x02014b50,damaged)
    const nameLen=short(p+28),next=p+46+nameLen+short(p+30)+short(p+32)
    need(next<=end&&nameLen&&nameLen<=512,damaged)
    const file=utf8.decode(bytes.subarray(p+46,p+46+nameLen))
    if(!file.endsWith('/')){
      const key=pathKey(file)
      need(!files.has(key),'Two archive members have the same path. Re-export a clean project.')
      const flags=short(p+8)
      need(!(flags&0x2041)&&!key.endsWith('.encrypted')&&!key.endsWith('/keystore.xml')&&!key.endsWith('.s3mf'),locked)
      files.set(key,{start:int(p+42),method:short(p+10),crc:int(p+16),size:int(p+24),compressed:int(p+20)})
    }
    p=next
  }
  need(p===end&&files.has('[content_types].xml')&&files.has('_rels/.rels'),'This ZIP is not a standard 3MF project. Open the .3mf file directly.')
  let expanded=0
  const has=path=>files.has(pathKey(path))
  async function read(path,cap=limits.expanded){
    const key=pathKey(path),f=files.get(key)
    need(f,'A referenced part is missing. Export the original unsliced 3MF project again.')
    let i=f.start
    need(i+30<=index&&int(i)===0x04034b50,damaged)
    need(!(short(i+6)&0x2041),locked)
    need(short(i+8)===f.method&&(f.method===0||f.method===8),'This 3MF needs ordinary stored or DEFLATE compression.')
    const nameLen=short(i+26),start=i+30+nameLen+short(i+28)
    need(start+f.compressed<=index&&pathKey(utf8.decode(bytes.subarray(i+30,i+30+nameLen)))===key,damaged)
    expanded+=f.size
    need(f.size<=cap&&expanded<=limits.expanded,'The model data exceeds the local reader limit. Save fewer objects per project or simplify a copy in your slicer.')
    const src=bytes.subarray(start,start+f.compressed)
    if(f.method===0){
      need(f.compressed===f.size&&crc(src)===f.crc,damaged)
      return src
    }
    let def
    try{def=new DecompressionStream('deflate-raw')}catch{throw new Notice('This browser cannot decompress 3MF. Try a current version of Brave, Chrome, Edge, Firefox or Safari.')}
    const dest=new Uint8Array(f.size)
    const stream=new Blob([src]).stream().pipeThrough(def).getReader()
    let n=0
    try{
      for(;;){
        const {done,value}=await stream.read()
        if(done)break
        need(value.length+n<=f.size,damaged)
        dest.set(value,n);n+=value.length
      }
    }catch(e){try{await stream.cancel()}catch{}throw new Notice(damaged)}
    need(n===f.size&&crc(dest)===f.crc,damaged)
    return dest
  }
  return {has,read}
}

// Package independent STLs under numbered names, with no embedded source metadata.
export function zipParts(parts){
  let data=[],central=[],offset=0,sz=0
  const write=(v,p,size,n)=>size===4?v.setUint32(p,n,true):v.setUint16(p,n,true)
  for(const part of parts){
    const name=new TextEncoder().encode(part.file),bytes=part.bytes
    const sum=crc(bytes)
    for(let dir of [false,true]){
      const block=new Uint8Array((dir?46:30)+name.length),v=new DataView(block.buffer)
      const n=dir?2:0
      write(v,0,4,dir?0x02014b50:0x04034b50)
      if(dir){write(v,4,2,20);write(v,42,4,offset)}
      write(v,n+4,2,20);write(v,n+6,2,0x800);write(v,n+12,2,33)
      write(v,n+14,4,sum);write(v,n+18,4,bytes.length);write(v,n+22,4,bytes.length);write(v,n+26,2,name.length)
      block.set(name,dir?46:30)
      if(dir){central.push(block);sz+=block.length}else data.push(block,bytes)
    }
    offset+=30+name.length+bytes.length
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer)
  write(v,0,4,0x06054b50);write(v,8,2,parts.length);write(v,10,2,parts.length);write(v,12,4,sz);write(v,16,4,offset)
  return new Blob([...data,...central,end],{type:'application/zip'})
}
