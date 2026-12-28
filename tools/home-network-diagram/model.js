'use strict'
const HomeMap = (() => {
  const limit = 14
  const types = {net:'Internet',router:'Wi-Fi router',box:'Switch',ap:'Access point',end:'Device'}
  const linkLabel = {cable:'Ethernet',radio:'Wi-Fi',service:'Uplink',outside:'Service'}
  const node = (id,label,kind,parent,via) => ({id,label,kind,parent,via})
  function sample(kind='desk'){
    const first = [node('wan','Internet service','net',null,'outside'),node('r','Wi-Fi router','router','wan','service')]
    const item=(i,label,kind,parent,via='cable')=>node('n'+i,label,kind,parent,via)
    let nodes,from,to,down
    switch(kind){
    case 'desk':
      nodes=[...first,item(1,'Laptop','end','r','radio'),item(2,'Desk switch','box','r'),item(3,'Printer','end','n2'),item(4,'Backup drive','end','n2')]
      from='n1';to='n3';down='wan';break
    case 'flat':
      nodes=[...first,item(1,'Tablet','end','r','radio'),item(2,'Printer','end','r','radio'),item(3,'Desk PC','end','r')]
      from='n1';to='n2';down='r';break
    case 'lab':
      nodes=[...first,item(1,'Hall access point','ap','r'),item(2,'Phone','end','n1','radio'),item(3,'Shelf switch','box','r'),item(4,'Study PC','end','n3'),item(5,'File server','end','n3')]
      from='n4';to='n5';down='r';break
    default:throw Error('Choose a starting map.')
    }
    return validate({version:1,nodes,from,to,down})
  }
  function cleanLabel(input){
    if(typeof input!=='string'||/[\p{Cc}\p{Cs}\p{Co}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\u200b\uFEFF\uFFFE\uFFFF]/u.test(input))throw Error('Use a short, single-line device name.')
    const label=input.normalize('NFC').trim().replace(/\s+/g,' ')
    if(!label||!/[^\p{Cf}\p{Mn}\p{Z}]/u.test(label)||label.length>28)throw Error('Use 1 to 28 characters for each name.')
    return label
  }
  const at=(s,id)=>s.nodes.find(v=>v.id===id)
  const ends=s=>s.nodes.filter(v=>v.kind==='end')
  const kids=(s,id)=>s.nodes.filter(v=>v.parent===id)
  const pathsOf=(s,id)=>{
    const path=[]
    while(id!==null){
      const n=at(s,id)
      if(!n||path.includes(id))throw Error('Each device must have a single path back to the router without a loop.')
      path.push(id)
      id=n.parent
    }
    if(path.at(-1)!=='wan')throw Error('A device has no path to the service.')
    return path
  }
  function choices(s,id,kind){
    const out=[]
    for(const p of s.nodes){
      if(!['router','box','ap'].includes(p.kind))continue
      if(id&&pathsOf(s,p.id).includes(id))continue
      if(p.kind!=='ap')out.push({parent:p.id,via:'cable'})
      if(p.kind!=='box'&&kind==='end')out.push({parent:p.id,via:'radio'})
    }
    return out
  }
  function validate(data){
    function shape(v,keys){
      if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)))throw Error('Choose a version 1 JSON file saved by this tool.')
    }
    shape(data,['nodes','version','from','to','down'])
    if(data.version!==1||!Array.isArray(data.nodes)||data.nodes.length<4||data.nodes.length>limit)throw Error('A map needs 4 to 14 entries including the router and service.')
    const ids=new Set(),used=new Set(),nodes=[]
    for(const n of data.nodes){
      shape(n,['id','label','kind','parent','via'])
      if(typeof n.id!=='string'||!/^(?:r|wan|n[1-9][0-9]?)$/.test(n.id)||ids.has(n.id))throw Error('Unexpected or repeated equipment identifier.')
      ids.add(n.id)
      const label=cleanLabel(n.label)
      if(used.has(label.toLowerCase()))throw Error('Give each device a different name.')
      used.add(label.toLowerCase())
      if(n.id==='wan'){
        if(n.kind!=='net'||n.parent!==null||n.via!=='outside')throw Error('The internet service must be the first connection.')
      }else if(n.id==='r'){
        if(n.kind!=='router'||n.parent!=='wan'||n.via!=='service')throw Error('Connect the router to internet service.')
      }else if(!['end','ap','box'].includes(n.kind)||typeof n.parent!=='string'||!['cable','radio'].includes(n.via))throw Error('Choose a valid device and connection.')
      nodes.push(node(n.id,label,n.kind,n.parent,n.via))
    }
    const {from,to,down}=data, s={version:1,nodes,from,to,down}
    if(!at(s,'wan')||!at(s,'r')||ends(s).length<2)throw Error('Keep the internet service, one router and two end devices.')
    for(const n of nodes){
      pathsOf(s,n.id)
      if(n.kind==='router'||n.kind==='net')continue
      if(!choices(s,n.id,n.kind).some(c=>c.parent===n.parent&&c.via===n.via))throw Error('Choose a valid Ethernet or Wi-Fi link for each device.')
    }
    if(at(s,from)?.kind!=='end'||at(s,to)?.kind!=='end'||from===to)throw Error('Choose two different end devices.')
    if(down!==null&&!at(s,down))throw Error('Choose an existing device for the outage.')
    return s
  }
  function path(s,x,y){
    const left=pathsOf(s,x),right=pathsOf(s,y)
    const same=left.find(id=>right.includes(id))
    return [...left.slice(0,left.indexOf(same)+1),...right.slice(0,right.indexOf(same)).reverse()]
  }
  function assess(s){
    const local=path(s,s.from,s.to),external=path(s,s.from,'wan')
    const ok=route=>s.down===null||!route.includes(s.down)
    return {local,external,localOpen:ok(local),externalOpen:ok(external),
      reached:new Set(s.nodes.filter(d=>ok(path(s,s.from,d.id))).map(x=>x.id))}
  }
  function append(s,label,kind,parent,via){
    if(s.nodes.length===limit)throw Error('This map is full. Remove a leaf device to make space.')
    let n=1
    while(at(s,'n'+n))n++
    return validate({...s,nodes:[...s.nodes,node('n'+n,label,kind,parent,via)]})
  }
  function change(s,id,label,parent,via){
    const next=s.nodes.map(n=>n.id===id?{...n,label,parent,via}:n)
    if(!at(s,id))throw Error('This item was removed.')
    return validate({...s,nodes:next})
  }
  function removable(s,id){
    const d=at(s,id)
    if(!d||id==='wan'||id==='r')return 'The router and service stay on the map.'
    if(kids(s,id).length)return 'Move its attached devices to another connection first.'
    if(d.kind==='end'&&ends(s).length<=2)return 'Keep at least two end devices for the route.'
    return ''
  }
  function remove(s,id){
    const why=removable(s,id)
    if(why)throw Error(why)
    const nodes=s.nodes.filter(x=>x.id!==id)
    let {from,to,down}=s
    const pick=()=>ends({nodes}).find(n=>n.id!==from&&n.id!==to).id
    if(from===id)from=pick()
    if(to===id)to=pick()
    if(down===id)down=null
    return validate({version:1,nodes,from,to,down})
  }
  return Object.freeze({cleanLabel,validate,sample,at,pathsOf,ends,kids,choices,assess,path,append,change,remove,removable,limit,types,linkLabel})
})()
if(typeof module!=='undefined')module.exports=HomeMap
