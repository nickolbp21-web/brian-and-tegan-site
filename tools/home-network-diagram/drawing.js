'use strict'
/* Static, self-contained SVG with text nodes only. No links, fonts, HTML or active content. */
const DrawHomeMap=(()=>{
  const api=typeof module!=='undefined'?require('./model.js'):HomeMap
  const ink='#192f3d',green='#006349',rust='#9b3517',muted='#506371',line='#94a3ab'
  const escapeText=x=>String(x).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]))
  const wide=c=>/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]|[\u{10000}-\u{10ffff}]/u.test(c)
  function width(text){
    return [...text].reduce((n,c)=>n+(wide(c)?1.16:/[MW@#%&]/.test(c)?0.98:/[ .,'ijlI1!|]/.test(c)?.36:/[a-z0-9]/.test(c)?.61:.82),0)
  }
  function text(x,y,content,color=ink,size=15,bold=false,anchor='start',max=1000){
    const calc=size*width(content)
    const adjust=calc>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':''
    return '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" text-anchor="'+anchor+'" font-weight="'+(bold?700:400)+'"'+adjust+'>'+escapeText(content)+'</text>'
  }
  function draw(input,mode='wide',file=false){
    const s=api.validate(input)
    const model=api.assess(s)
    const nodes=[],items=[],coord=new Map()
    const greenPath=new Set(model.local)
    const trace=model.local
    const status=id=>id===s.down?'OFF':id===s.from?'START':id===s.to?'END':''
    const side=id=>id===s.down?rust:greenPath.has(id)?green:muted
    const edge=(id,p)=>id===s.down||p===s.down?rust:greenPath.has(id)&&greenPath.has(p)?green:line
    let leaf=0,maxLevel=0
    function visit(item,level){
      nodes.push(item)
      maxLevel=Math.max(level,maxLevel)
      const kids=api.kids(s,item.id)
      const centers=kids.map(c=>visit(c,level+1))
      const a=centers.length?(centers[0]+centers.at(-1))/2:leaf++
      coord.set(item.id,{a,level})
      return a
    }
    visit(api.at(s,'wan'),0)
    const paper=mode==='paper'
    const compact=mode==='small'||leaf>4||maxLevel>(paper?4:5)||nodes.some(n=>width(n.label)>15)
    const base=compact?(mode==='small'?354:file?950:660):Math.max(615,202*leaf+18)
    const header=file?103:0
    const traceText='Local path: '+trace.map(id=>api.at(s,id).label).join(' → ')
    const traceRows=[]
    if(file){
      let run=''
      for(const c of traceText){
        if(width(run+c)*13>base-46){traceRows.push(run);run=''}
        run+=c
      }
      if(run)traceRows.push(run)
    }
    const foot=file?78+19*(traceRows.length-1):0
    const step=paper?29:mode==='small'?57:49
    const content=compact?step*nodes.length+10:(maxLevel+1)*107-21
    const height=header+content+foot
    const stroke=(p,color,w=2,broken=false)=>'<path d="'+p+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linejoin="round"'+(broken?' stroke-dasharray="5 4"':'')+'/>'
    if(file){
      items.push(text(17,29,'Home network diagram',ink,22,true))
      items.push(text(17,54,api.at(s,s.from).label+' to '+api.at(s,s.to).label+'   /   Path '+(model.localOpen?'open':'blocked'),model.localOpen?green:rust,16,true,'start',base-37))
      items.push(text(17,77,'Outage: '+(s.down?api.at(s,s.down).label:'None')+'    ·    Internet path '+(model.externalOpen?'open':'blocked'),ink,14,false,'start',base-37))
      items.push(stroke('M16 93H'+(base-16),line,1))
    }
    if(!compact){
      const position=id=>{
        const c=coord.get(id)
        return {x:Math.round((base-(leaf-1)*202)/2+c.a*202),y:header+9+c.level*107}
      }
      for(const item of nodes){
        if(!item.parent)continue
        const me=position(item.id),p=position(item.parent)
        const d='M'+p.x+' '+(p.y+68)+' V'+(p.y+87)+' H'+me.x+' V'+me.y
        const color=edge(item.id,item.parent)
        const command=stroke(d,color,color===line?1.6:2.8,color===rust)
        if(color===line)items.unshift(command)
        else items.push(command)
      }
      for(const item of nodes){
        const {id,label,kind,via}=item
        const {x,y}=position(id),color=side(id),hot=greenPath.has(id)
        const kindText=kind==='net'?'Service':kind==='router'?'Router':kind==='end'?api.linkLabel[via]:api.types[kind]
        const small=[kindText,status(id)].filter(Boolean).join('   /   ')
        items.push('<rect x="'+(x-91)+'" y="'+y+'" width="182" height="68" rx="4" fill="'+(id===s.down?'#fff0e8':hot?'#eef6f1':'#ffffff')+'" stroke="'+(hot||id===s.down?color:line)+'" stroke-width="'+(hot||id===s.down?2:1.2)+'"/>')
        items.push(text(x,y+27,label,ink,16,true,'middle',162))
        items.push(text(x,y+49,small,color,13,false,'middle',163))
      }
    }else{
      const small=mode==='small'
      const start=small?12:18
      const indent=Math.min(small?22:35,Math.floor((small?95:paper?112:182)/Math.max(1,maxLevel)))
      const grid=(id)=>({x:start+indent*coord.get(id).level,y:header+6+nodes.findIndex(n=>n.id===id)*step+step/2})
      for(const n of nodes){
        if(!n.parent)continue
        const pos=grid(n.id),p=grid(n.parent),color=edge(n.id,n.parent)
        const route=stroke('M'+p.x+' '+p.y+' V'+pos.y+' H'+pos.x,color,color===line?1.35:2.3,color===rust)
        if(color===line)items.unshift(route)
        else items.push(route)
      }
      for(const n of nodes){
        const {x,y}=grid(n.id),color=side(n.id)
        const t=n.kind==='end'?api.linkLabel[n.via]:api.types[n.kind]
        const desc=[t,status(n.id),n.id===s.down?'':model.reached.has(n.id)?'In reach':'No path'].filter(Boolean).join('  ·  ')
        const labelWidth=base-x-(small?29:paper?226:266)
        items.push('<rect x="'+(x-4.5)+'" y="'+(y-4.5)+'" width="9" height="9" rx="1" fill="#fff" stroke="'+color+'" stroke-width="2"/>')
        items.push(text(x+14,y+(small?-2:5),n.label,ink,small?15:16,true,'start',labelWidth))
        items.push(text(small?x+14:base-12,y+(small?16:5),desc,color,small?12.4:13,false,small?'start':'end',small?base-x-18:paper?196:232))
      }
    }
    if(file){
      const y=height-foot+8
      items.push(stroke('M16 '+y+'H'+(base-16),line,1))
      traceRows.forEach((r,i)=>items.push(text(17,y+23+i*19,r,ink,13,true,'start',base-34)))
      items.push(text(17,y+46+(traceRows.length-1)*19,'Single LAN. Assumes power and usable addresses. Paths only. No device or service was tested.',muted,13,false,'start',base-34))
    }
    const description=trace.map(id=>api.at(s,id).label).join(' to ')+'. '+(model.localOpen?'Open':'Blocked')+' in this example.'
    const src='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="mapTitle mapDetail" width="'+base+'" height="'+height+'" viewBox="0 0 '+base+' '+height+'" font-family="Arial, Helvetica, sans-serif"><title id="mapTitle">Home network diagram</title><desc id="mapDetail">'+escapeText(description)+'</desc><rect width="100%" height="100%" fill="#fff"/>'+items.join('')+'</svg>'
    return {src,width:base,height,compact}
  }
  return Object.freeze({draw})
})()
if(typeof module!=='undefined')module.exports=DrawHomeMap
