import {letter} from './read.js'
import {need,zipParts} from './package.js'

// Export only the review log constructed on this device. No formulas, links or input ZIP members.
const xmlHead='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const bookNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const docNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packNS='http://schemas.openxmlformats.org/package/2006/relationships'
const tooBig='This report is too large. Try a row reference report or compare fewer fields.'
const text=v=>String(v)
  .replace(/_x(?=[0-9a-fA-F]{4}_)/g,'_x005F_x').replace(/\r/g,'_x000D_')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const style=xmlHead+'<styleSheet xmlns="'+bookNS+'">'+
'<numFmts count="2"><numFmt numFmtId="164" formatCode="0_)" /><numFmt numFmtId="165" formatCode="00;00;00;@" /></numFmts>'+
'<fonts count="3">'+['252833','FFFFFF','753718'].map((c,i)=>'<font>'+(i?'<b/>':'')+'<sz val="11"/><color rgb="FF'+c+'"/><name val="Arial"/></font>').join('')+'</fonts>'+
'<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
['303965','F4F5FA','FFF2E5'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills>'+
'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
'<cellXfs count="10">'+[[0,0],[1,2],[0,3],[2,4],[0,0],[0,3],[2,4],[0,0],[0,3],[2,4]].map(([font,fill],i)=>
 '<xf numFmtId="'+(i>=7?'165':i>=4?'164':'0')+'" fontId="'+font+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyNumberFormat="1"><alignment vertical="center" '+(i===1?'horizontal="center" ':'')+'wrapText="1"/></xf>').join('')+
'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

const status={changed:'Changed',review:'Review',added:'Only after',removed:'Only before'}
function logRows(result,refs,put){
  const {items,tables,keys,fields}=result
  const names=tables.map(t=>t.head.names)
  const idHeaders=refs?[]:keys.map((_,i)=>'ID '+(i+1))
  put(['Result',...idHeaders,'Before row','After row','Before cell','After cell',...(!refs?['Before field','After field','Before value','After value']:[]),'Check'])
  for(const x of items){
    if(x.status==='same')continue
    const [a,b]=x.pair
    const lead=[status[x.status],...(refs?[]:x.ids),a?.n,b?.n]
    if(x.status==='review'){
      put([...lead,null,null,...(refs?[]:[null,null,null,null]),refs?'Check this source row in the browser.':x.why],true)
      continue
    }
    const list=x.status==='changed'?x.deltas:fields
    if(!list.length){put([...lead,null,null,...(refs?[]:[null,null,null,null]),'ID comparison only']);continue}
    for(const [i,j] of list){
      const cells=[a?letter(i)+a.n:'',b?letter(j)+b.n:'']
      put([...lead,...cells,...(refs?[]:[names[0][i],names[1][j],a?.cells[i]?.v,b?.cells[j]?.v]),null])
    }
  }
}
function summary(result,refs,put){
  const {totals:t,tables,keys,fields,omitted}=result
  const col=(i,c)=>letter(c)+(refs?'':'   '+tables[i].head.names[c])
  put(['Comparison','Before','After','Reading the log'])
  put(['Data rows',...tables.map(t=>t.rows.length),'Find the sheet row or the first line of each CSV record.'])
  put(['Header row',...tables.map(t=>t.head.n),refs?'This copy omits IDs, headings, values and filenames.':'Values are text. Verify edits against the originals.'])
  put(['Changed IDs',t.changed,t.changed,t.edits+' changed fields. The log shows one line per changed field.'])
  put(['Only on one side',t.removed,t.added,'Each one-sided ID gets one line per selected field or a single line in an ID-only check.'])
  put(['Rows to review',t.left,t.right,'Check held rows before acting on any unmatched ID.'],!!t.review)
  put([fields.length?'Equal in selected fields':'Paired IDs',t.same,t.same,'These pairs are counted here and left out of the log.'])
  put(['Excluded columns',...omitted.map(l=>l.length),'Only the selected fields count. Check dates and formulas in the source.'])
  for(const [n,pair] of keys.entries())put(['ID '+(n+1),...pair.map((c,i)=>col(i,c)),n===0?'Each ID or combination must be unique.':'Both parts must match.'])
  for(const pair of fields)put(['Compared field',...pair.map((c,i)=>col(i,c))])
  for(const i of [0,1])for(const n of omitted[i]){
    const v=col(i,tables[i].head.names.indexOf(n))
    put(['Excluded',i?'':v,i?v:''])
  }
}

function sheetData(result,refs,details){
  const widths=details?[17,...(refs?[]:result.keys.map(()=>16)),15,15,15,15,...(refs?[]:[18,18,24,24]),32]:[28,23,23,60]
  const rows=[];let chars=0
  function put(values,review=false){
    const n=rows.length+1
    const s=n===1?1:review?3:n%2===0?0:2
    const columns=values.map((value,i)=>{
      const partial=s===3?2:s===2?1:0
      const xf=typeof value==='number'?4+partial:/^0\d$/.test(value)?7+partial:s
      const pos=' r="'+letter(i)+n+'" s="'+xf+'"'
      if(value==null||value==='')return '<c'+pos+' />'
      if(typeof value==='number')return '<c'+pos+'><v>'+value+'</v></c>'
      return '<c'+pos+' t="inlineStr"><is><t xml:space="preserve">'+text(value)+'</t></is></c>'
    }).join('')
    const row='<row r="'+n+'"'+(n===1?' ht="30" customHeight="1"':'')+'>'+columns+'</row>'
    chars+=row.length
    need(chars<=52*1048576,tooBig)
    rows.push(row)
  }
  ;(details?logRows:summary)(result,refs,put)
  return xmlHead+'<worksheet xmlns="'+bookNS+'">'+
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="20"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols>'+
    '<sheetData>'+rows.join('')+'</sheetData>'+
    (details&&rows.length>1?'<autoFilter ref="A1:'+letter(widths.length-1)+rows.length+'"/>':'')+
    '</worksheet>'
}

function paths(links){
  return xmlHead+'<Relationships xmlns="'+packNS+'">'+links.map(([key,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+docNS+'/'+key+'" Target="'+path+'"/>').join('')+'</Relationships>'
}
export function report(result,refs){
  const files=[],utf8=new TextEncoder()
  function put(file,s){files.push({file,bytes:utf8.encode(s)})}
  const entries=[['workbook.xml','sheet.main'],['styles.xml','styles'],['worksheets/sheet1.xml','worksheet'],['worksheets/sheet2.xml','worksheet']]
  put('[Content_Types].xml',xmlHead+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    entries.map(([part,kind])=>'<Override PartName="/xl/'+part+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+kind+'+xml"/>').join('')+'</Types>')
  put('_rels/.rels',paths([['officeDocument','xl/workbook.xml']]))
  put('xl/workbook.xml',xmlHead+'<workbook xmlns="'+bookNS+'" xmlns:r="'+docNS+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Changes" sheetId="2" r:id="rId2"/></sheets></workbook>')
  put('xl/_rels/workbook.xml.rels',paths([['worksheet','worksheets/sheet1.xml'],['worksheet','worksheets/sheet2.xml'],['styles','styles.xml']]))
  put('xl/styles.xml',style)
  put('xl/worksheets/sheet1.xml',sheetData(result,refs,false))
  put('xl/worksheets/sheet2.xml',sheetData(result,refs,true))
  const z=zipParts(files)
  return z.slice(0,z.size,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
