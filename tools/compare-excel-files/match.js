// All exact matches are one to one. The broader key only quarantines ambiguous IDs.
import {need} from './package.js'

const invisible=/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u
const raw=c=>c?.v??''
const loose=s=>{
  const cleaned=s.normalize('NFKC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,'').trim().toUpperCase()
  return /^\d+$/.test(cleaned)?cleaned.replace(/^0+(?=\d)/,''):cleaned
}
const pick=(row,side,pairs)=>pairs.map(pair=>row.cells[pair[side]])
export function keyHint(headings){
  for(const guess of ['id','sku','itemid','itemnumber','orderid','productid','partnumber','recordid','customerid','studentid','number','code']){
    const found=[]
    headings.forEach((s,i)=>{if(s.replace(/[\s_#-]+/g,'').toLowerCase()===guess)found.push(i)})
    if(found.length===1)return found[0]
  }
  return -1
}
function labels(row,side,keys){
  return pick(row,side,keys).map(raw)
}
function idProblem(cell){
  const v=raw(cell)
  if(cell?.hold)return cell.hold+' in ID'
  if(!v.trim())return 'Blank ID'
  if(cell?.risk)return cell.risk
  if(invisible.test(v)||v!==v.trim())return 'Space or hidden character in ID'
  if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+$/.test(v))return 'Possible scientific notation in ID'
  if(v.length>240)return 'ID over 240 characters'
}
function sortRows(a,b){
  const rank={changed:0,added:1,removed:2,review:3,same:4}
  return rank[a.status]-rank[b.status]
}
export function compare(tables,keys,fields){
  need(tables.length===2&&tables.every(t=>t?.rows?.length),'Choose both tables first.')
  need(keys.length>0&&keys.length<=2&&keys.every(p=>p.length===2),'Pick an ID column in both tables.')
  for(let side of [0,1]){
    const used=new Set()
    for(const pair of [...keys,...fields]){
      const c=pair[side]
      need(Number.isInteger(c)&&c>=0&&c<tables[side].head.names.length,'Choose both ID columns, or turn off the second ID.')
      need(!used.has(c),'Each column can be used once. Check the ID and field matches.')
      used.add(c)
    }
  }
  const groups=new Map(),items=[]
  const totals={changed:0,added:0,removed:0,review:0,left:0,right:0,same:0,edits:0}
  for(let side of [0,1]){
    const table=tables[side]
    for(const row of table.rows){
      const cells=pick(row,side,keys)
      const full=cells.map(raw),safe=JSON.stringify(full.map(loose))
      let group=groups.get(safe)
      if(!group){group={rows:[[],[]],exact:new Set(),warnings:new Set()};groups.set(safe,group)}
      group.exact.add(JSON.stringify(full))
      for(const c of cells){const msg=idProblem(c);if(msg)group.warnings.add(msg)}
      for(const [i,c] of pick(row,side,fields).entries()){
        if(c?.hold)group.warnings.add(c.hold+' in '+table.head.names[fields[i][side]])
        if(c?.date)group.warnings.add('Date in '+table.head.names[fields[i][side]]+' needs a common text format')
      }
      group.rows[side].push(row)
    }
  }
  function record(status,pair,deltas=[],why=''){
    const side=pair[0]?0:1
    const ids=labels(pair[side],side,keys)
    items.push({status,ids,pair,deltas,why})
    totals[status]++
    totals.edits+=deltas.length
    if(status==='review')totals[side?'right':'left']++
  }
  for(const g of groups.values()){
    const [a,b]=g.rows
    if(g.exact.size>1)g.warnings.add('Check case, spacing or leading zeros')
    if(a.length>1||b.length>1)g.warnings.add('Repeated ID group ('+a.length+' before, '+b.length+' after)')
    if(g.warnings.size){
      const reasons=[...g.warnings]
      const why=reasons.slice(0,4).join(' · ')+(reasons.length>4?' · '+(reasons.length-4)+' more reasons':'')
      for(const x of a)record('review',[x,null],[],why)
      for(const y of b)record('review',[null,y],[],why)
      continue
    }
    if(!a.length){record('added',[null,b[0]]);continue}
    if(!b.length){record('removed',[a[0],null]);continue}
    const deltas=fields.filter(([i,j])=>raw(a[0].cells[i])!==raw(b[0].cells[j]))
    record(deltas.length?'changed':'same',[a[0],b[0]],deltas)
  }
  need(totals.changed+totals.same+totals.removed+totals.left===tables[0].rows.length&&
    totals.changed+totals.same+totals.added+totals.right===tables[1].rows.length,
    'Row totals do not reconcile. Please check the input tables.')
  const omitted=tables.map((table,i)=>table.head.names.filter((name,index)=>![...keys,...fields].some(p=>p[i]===index)))
  return {items:items.sort(sortRows),totals,keys,fields,omitted,tables}
}
