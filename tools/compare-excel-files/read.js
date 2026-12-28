import {Notice,need,limits,unzip,pathKey} from './package.js'
import {parser} from '../3mf-to-stl/sax-2.0.1.js'

const MB=1048576, ROWS=10000, COLS=100, CELLS=100000, SIZE=8192
const bounds='Use a smaller table with up to 10,000 data rows, 100 columns and 100,000 populated cells.'
const wide='A cell is too long. Keep each value under 8,193 characters.'
const bad='Unexpected workbook structure. Save a clean copy as XLSX or export the table as a UTF-8 CSV.'
const control=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/
const utf8=new TextDecoder('utf-8',{fatal:true})
const val=c=>c?.v??''
export function letter(j){
  let col=''
  for(let x=j+1;x;x=Math.floor((x-1)/26))col=String.fromCharCode(65+(x-1)%26)+col
  return col
}
function decode(bytes){
  try{return utf8.decode(bytes)}catch{throw new Notice('Could not read this text as UTF-8. Save a UTF-8 CSV or XLSX copy.')}
}
function rowNum(v){
  need(/^[1-9]\d{0,6}$/.test(v)&&+v<=1048576,bad)
  return +v
}
function colRef(v){
  const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(v)
  need(m,bad)
  let x=0
  for(const c of m[1]) x=x*26+c.charCodeAt(0)-64
  need(x<=16384,bad)
  return [x-1,rowNum(m[2])]
}
function collector(wanted,mode){
  let head=null,count=0,chars=0,hidden=0
  const rows=[]
  function add(n,cells,hide=false){
    if(wanted&&n<wanted)return
    let end=cells.length
    while(end&&val(cells[end-1])===''&&!cells[end-1]?.hold)end--
    if(!end)return
    need(end<=COLS,bounds)
    cells.length=end
    for(const c of cells){
      if(!c)continue
      need(c.v.length<=SIZE,wide)
      need(!control.test(c.v),'The file contains unsupported control characters. Use a plain UTF-8 CSV or XLSX export.')
      count++; chars+=c.v.length
      need(count<=CELLS+COLS&&chars<=6*MB,bounds)
    }
    if(!head){
      need(!wanted||n===wanted,'No table header starts on row '+wanted+'. Check the sheet and row number.')
      let trimmed=0
      const names=Array.from({length:end},(_,i)=>val(cells[i]))
      need(names.length>1,'Row '+n+' has only one heading. Set the header row or check the separator.')
      const used=new Set()
      names.forEach((v,i)=>{
        const where=mode==='xlsx'?letter(i)+n:'column '+(i+1)
        need(v.trim()&&!cells[i].hold,'Give '+where+' a plain, nonblank heading on row '+n+'.')
        need(v.length<=120&&!/[\r\n\t]/.test(v),'Use a short, one-line heading at '+where+'.')
        const clean=v.trim()
        if(v!==clean){trimmed++;names[i]=clean}
        need(!used.has(clean),'Duplicate heading in '+where+'. Give each column a different name after removing outer spaces.')
        used.add(clean)
      })
      head={n,names,hidden:hide,trimmed}
      return
    }
    need(end<=head.names.length,'Row '+n+' has a value beyond the last heading. Check the columns or separator.')
    need(rows.length<ROWS,bounds)
    if(hide)hidden++
    rows.push({n,cells})
  }
  function finish(){
    need(head,'No header row found. Check the sheet and starting row.')
    need(rows.length,'No data rows found under the headings. Choose a table with at least one record.')
    return {head,rows,hidden,mode}
  }
  return {add,finish}
}

// Parse text as records, keeping the physical start line even across quoted newlines.
const separators={comma:',',tab:'\t',semicolon:';'}
function detect(text,wanted,ext){
  if(ext==='tsv')return 'tab'
  let quote=false,line=1,from=1,counts=[0,0,0],content=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(c==='"'){
      if(quote&&text[i+1]==='"'){i++;continue}
      quote=!quote
    }
    if(c==='\r'||c==='\n'){
      if(c==='\r'&&text[i+1]==='\n')i++
      line++
      if(!quote){
        if(content&&(!wanted||from===wanted)&&counts.some(Boolean))break
        from=line;counts=[0,0,0];content=false
      }
      continue
    }
    if(!quote){
      const k=',\t;'.indexOf(c)
      if(k>=0)counts[k]++
      if(c.trim())content=true
    }
  }
  const m=Math.max(...counts)
  need(m&&counts.filter(x=>x===m).length===1,'Choose the file separator and header row. The first record is ambiguous.')
  return Object.keys(separators)[counts.indexOf(m)]
}
export function readText(text,ext,header,separator){
  need(!control.test(text),'This looks like binary data. Choose a UTF-8 CSV or TSV file.')
  const hint=/^sep=([,;\t])(?:\r\n|\r|\n)/i.exec(text)
  if(hint)text=text.slice(hint[0].length)
  const kind=separator==='auto'?(hint?Object.keys(separators).find(k=>separators[k]===hint[1]):detect(text,header-(hint?1:0),ext)):separator
  const sep=separators[kind]
  need(typeof sep==='string','Choose comma, semicolon or tab.')
  const table=collector(header,'text')
  let cells=[],s='',quote=false,closed=false,n=hint?2:1,from=n,records=0
  const broken=()=>new Notice('Check quoting or the separator near line '+n+'. Use two quotes inside a quoted field.')
  function field(){
    if(cells.length>=COLS)throw new Notice(bounds)
    cells.push(s!==''?{v:s}:null)
    s='';closed=false
  }
  function end(){
    field();table.add(from,cells);cells=[]
    need(++records<=ROWS+2000,bounds)
  }
  for(let i=0;i<text.length;i++){
    let c=text[i]
    if(c==='"'){
      if(quote&&text[i+1]==='"'){s+='"';i++}
      else if(quote){quote=false;closed=true}
      else{if(closed||s)throw broken();quote=true}
    }else if(c==='\r'||c==='\n'){
      if(c==='\r'&&text[i+1]==='\n'){i++;c+='\n'}
      if(quote)s+=c
      else{end();from=n+1}
      n++
    }else if(!quote&&c===sep)field()
    else if(closed)throw broken()
    else s+=c
    need(s.length<=SIZE,wide)
  }
  if(quote)throw broken()
  if(s!==''||closed||cells.length)end()
  return {...table.finish(),separator:kind}
}

const sheetNS=new Set(['http://schemas.openxmlformats.org/spreadsheetml/2006/main','http://purl.oclc.org/ooxml/spreadsheetml/main'])
const relNS=new Set(['http://schemas.openxmlformats.org/package/2006/relationships','http://purl.oclc.org/ooxml/package/relationships'])
const links=['http://schemas.openxmlformats.org/officeDocument/2006/relationships','http://purl.oclc.org/ooxml/officeDocument/relationships']
const attr=(tag,n)=>Object.hasOwn(tag.attributes,n)?tag.attributes[n].value:null
const flag=(t,n)=>/^(1|true)$/i.test(attr(t,n)||'')
function xml(bytes,root,onOpen,onText=()=>{},onClose=()=>{}){
  const doc=decode(bytes)
  need(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(doc)&&!control.test(doc),bad)
  const ns=root==='Relationships'?relNS:sheetNS
  const r=parser(true,{xmlns:true,strictEntities:true,maxTagDepth:64,maxBufferLength:192*1024,maxEntityCount:350000,maxEntityDepth:1})
  const path=[]
  let roots=0,nodes=0
  r.onopentag=t=>{
    if(!path.length)need(++roots===1&&t.local===root&&ns.has(t.uri),bad)
    need(path.length<64&&++nodes<=600000,bounds)
    const name=ns.has(t.uri)?t.local:''
    onOpen(t,name,path)
    path.push(name)
  }
  r.onclosetag=()=>{need(path.length,bad);onClose(path.pop(),path)}
  r.ontext=r.oncdata=v=>onText(v,path)
  r.ondoctype=r.onerror=()=>{throw new Notice(bad)}
  for(let i=0;i<doc.length;){
    let k=Math.min(i+32768,doc.length)
    if(k<doc.length&&/[\ud800-\udbff]/.test(doc[k-1]))k--
    r.write(doc.slice(i,k));i=k
  }
  r.close();need(!path.length&&roots===1,bad)
}
function rels(bytes,prefix=''){
  const paths=new Map()
  xml(bytes,'Relationships',(t,name,path)=>{
    if(name!=='Relationship'||path.length!==1)return
    const kind=attr(t,'Type'),id=attr(t,'Id')
    need(id&&kind&&!paths.has(id),bad)
    const type=links.map(l=>kind.startsWith(l+'/')?kind.slice(l.length+1):'').find(Boolean)
    if(!['officeDocument','worksheet','sharedStrings','styles'].includes(type))return
    const target=attr(t,'Target'),mode=attr(t,'TargetMode')
    need(target&&(!mode||mode==='Internal')&&!/^(\/\/|[a-z][\w.+-]*:)/i.test(target),bad)
    let dest
    try{dest=decodeURIComponent(target)}catch{throw new Notice(bad)}
    paths.set(id,{type,path:pathKey(dest.startsWith('/')?dest:prefix+dest)})
  })
  return paths
}
function unique(map,type,required=false){
  const record=[...map.values()].filter(x=>x.type===type)
  need(record.length===(required?1:0)||record.length===1,bad)
  return record[0]?.path
}
function textValue(s){
  const v=s.replace(/_x([\dA-Fa-f]{4})_/g,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  need(!control.test(v)&&!/[\ud800-\udfff]/u.test(v),'A cell has unsupported text characters. Save the table as UTF-8 CSV.')
  return v
}
function content(path,name){
  return path.at(-1)==='t'&&(path.at(-2)===name||(path.at(-2)==='r'&&path.at(-3)===name))
}
function strings(bytes){
  let s=null,items=[]
  xml(bytes,'sst',(_,name,path)=>{
    if(name==='si'&&path.length===1){need(items.length<180000,bounds);s=''}
  },(v,path)=>{
    if(s!==null&&content(path,'si')){s+=v;need(s.length<=SIZE,wide)}
  },(name,path)=>{
    if(name==='si'&&path.length===1){items.push(textValue(s));s=null}
  })
  return items
}

function styles(bytes){
  const codes=new Map(),formats=[]
  xml(bytes,'styleSheet',(t,name,path)=>{
    if(name==='numFmt'&&path.at(-1)==='numFmts')codes.set(+attr(t,'numFmtId'),attr(t,'formatCode')||'')
    if(name==='xf'&&path.at(-1)==='cellXfs'){
      need(formats.length<65000,bounds)
      formats.push(Number(attr(t,'numFmtId')||0))
    }
  })
  return formats.map(id=>{
    const code=codes.get(id)?.replace(/"[^"]*"|\\.|_.|\*./g,'').replace(/\[(?!h+\]|m+\]|s+\])[^\]]+\]/gi,'')||''
    return {styled:![0,1,49].includes(id),date:(id>=14&&id<=22)||(id>=27&&id<=36)||(id>=45&&id<=47)||(id>=50&&id<=58)||/[ydhms]/i.test(code)}
  })
}
function numeric(v){
  const m=/^([+-]?)(\d*)(?:\.(\d*))?(?:[Ee]([+-]?\d{1,4}))?$/.exec(v)
  need(m&&(m[2]||m[3])&&v.length<=60&&Math.abs(+(m[4]||0))<=324,bad)
  let [,sign,whole,frac='',exponent='0']=m
  const digits=whole+frac, point=whole.length+(+exponent)
  let i=point<1?'0':digits.slice(0,point).padEnd(point,'0')
  let f=point<0?'0'.repeat(-point)+digits:digits.slice(point)
  i=i.replace(/^0+(?=\d)/,'');f=f.replace(/0+$/,'')
  return (sign==='-'&&(i!=='0'||f)?'-':'')+i+(f?'.'+f:'')
}
function readCell(t,strings,format){
  const {kind,value,formula,inline}=t
  let c={v:''}
  if(formula)c.hold='Formula'
  if(kind==='s'){
    need(/^\d+$/.test(value)&&+value<strings.length,bad)
    c.v=strings[+value]
  }else if(kind==='inlineStr')c.v=textValue(inline)
  else if(kind==='str')c.v=textValue(value)
  else if(kind==='e'){c.v=value;c.hold='Excel error'}
  else if(kind==='b'){need(value==='1'||value==='0'||(value===''&&formula),bad);c.v=value==='1'?'TRUE':value==='0'?'FALSE':'';c.risk='Boolean ID'}
  else if(kind==='d'){c.v=value;c.risk='Date ID';c.date=true}
  else if(!kind||kind==='n'){
    if(value!==''){
      c.v=numeric(value)
      c.num=true
      if(!/^-?\d{1,15}$/.test(c.v)||/[Ee]/.test(value)||/^0\d/.test(value))c.risk='Check numeric ID precision'
      else if(format?.styled)c.risk='Formatted numeric ID'
      if(format?.date)c.date=true
    }
  }else throw new Notice('Unsupported cell type. Export the selected table to a UTF-8 CSV.')
  return c
}

function sheet(bytes,strings,styles,header){
  let row=null,cell=null,last=0,previous=-1,read=false,seen=0,dates=0,formulas=0,errors=0,hiddenCols=false
  const table=collector(header,'xlsx'),merges=[]
  xml(bytes,'worksheet',(t,name,path)=>{
    const parent=path.at(-1)
    if(name==='sheetData'){
      need(!read&&parent==='worksheet',bad)
      read=true
    }else if(name==='row'){
      need(parent==='sheetData'&&!row,bad)
      const n=rowNum(attr(t,'r')||String(last+1))
      need(n>last,bad)
      last=n;previous=-1;row={n,cells:[],hidden:flag(t,'hidden')}
    }else if(name==='c'){
      need(row&&parent==='row'&&!cell&&++seen<=175000,bounds)
      const ref=attr(t,'r')
      const [col,n]=ref?colRef(ref):[previous+1,row.n]
      need(n===row.n&&col>previous,bad)
      previous=col
      const style=+(attr(t,'s')||0)
      need(!style||styles[style],bad)
      cell={col,style,kind:attr(t,'t'),formula:false,value:'',inline:'',found:false}
    }else if(name==='v'&&parent==='c'){
      need(cell&&!cell.found,bad);cell.found=true
    }else if(name==='f'&&parent==='c'){
      need(cell,bad);cell.formula=true
    }else if(name==='mergeCell'&&parent==='mergeCells'){
      const range=attr(t,'ref')?.split(':')
      need(range?.length===2&&merges.length<2000,bad)
      merges.push(colRef(range[1])[1])
    }else if(name==='col'&&flag(t,'hidden'))hiddenCols=true
    else if(parent==='sheetData'||parent==='row'&&name!=='extLst')throw new Notice(bad)
  },(v,path)=>{
    if(!cell)return
    if(path.at(-1)==='v'&&path.at(-2)==='c')cell.value+=v
    if(content(path,'is'))cell.inline+=v
    need(cell.value.length<=SIZE&&cell.inline.length<=SIZE,wide)
  },(name,path)=>{
    if(name==='c'){
      const c=readCell(cell,strings,styles[cell.style])
      if(c.v!==''||c.hold){
        need(cell.col<COLS,bounds)
        row.cells[cell.col]=c
        if(c.date)dates++
        if(c.hold==='Formula')formulas++
        if(c.hold==='Excel error')errors++
      }
      cell=null
    }
    if(name==='row'){table.add(row.n,row.cells,row.hidden);row=null}
  })
  const res=table.finish()
  need(merges.every(end=>end<res.head.n),'Unmerge cells in the table or choose a header row below the merged title.')
  return {...res,dates,formulas,errors,hiddenCols}
}
async function workbook(buf,selection,header,notify){
  const zip=unzip(buf)
  need(!zip.has('xl/vbaproject.bin'),'Use an XLSX workbook without macros.')
  const root=rels(await zip.read('_rels/.rels',96*1024))
  const main=unique(root,'officeDocument',true)
  const prefix=main.slice(0,main.lastIndexOf('/')+1)
  const relations=rels(await zip.read(prefix+'_rels/'+main.slice(prefix.length)+'.rels',1024*1024),prefix)
  const shared=unique(relations,'sharedStrings'),style=unique(relations,'styles')
  const choices=[]
  let date1904=false,omitted=0
  xml(await zip.read(main,1024*1024),'workbook',(t,name,path)=>{
    if(name==='workbookPr')date1904=flag(t,'date1904')
    if(name!=='sheet'||path.at(-1)!=='sheets')return
    const hidden=attr(t,'state')
    const id=Object.values(t.attributes).find(a=>a.local==='id'&&links.includes(a.uri))?.value
    const record=relations.get(id)
    if((hidden&&hidden!=='visible')||record?.type!=='worksheet'){omitted++;return}
    const title=attr(t,'name')
    need(title&&title.length<=80&&!choices.some(x=>x.title===title||x.path===record.path)&&choices.length<160,bad)
    choices.push({title,path:record.path})
  })
  need(choices.length,'No visible worksheets found. Choose a standard XLSX file with a visible table.')
  const names=choices.map(x=>x.title)
  notify({names,omitted})
  const selected=choices[selection]
  need(selected,'Choose a worksheet.')
  const words=shared?strings(await zip.read(shared,12*MB)):[]
  const fmt=style?styles(await zip.read(style,3*MB)):[]
  return {...sheet(await zip.read(selected.path,18*MB),words,fmt,header),date1904}
}
export async function parseFile({file,selection=0,header=0,separator='auto'},notify=()=>{}){
  const ext=file.name.toLowerCase().split('.').pop()
  need(['xlsx','csv','tsv'].includes(ext),'Choose .xlsx, .csv or .tsv. Save older or macro-enabled workbooks as XLSX without macros first.')
  need(file.size&&file.size<=limits.bytes,'Choose a nonempty file up to 6 MiB. Try exporting just the table you need.')
  need(Number.isInteger(header)&&header>=0&&header<=1048576,'Give a valid header row number.')
  const buf=await file.arrayBuffer()
  if(ext==='xlsx')return workbook(buf,selection,header,notify)
  return readText(decode(buf),ext,header,separator)
}
