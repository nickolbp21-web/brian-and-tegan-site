// Paper template only. Compare the three length limits in one lettering style.
'use strict'
const paperFit = (({letters,openings})=>{
  const lengths = [90,115,130]
  const mm = x=>Math.round(x*1e5)/1e5
  const w = key=>letters[key][0]
  const advance = text=>Array.from(text).reduce((n,c)=>n+w(c),0)
  const label = s=>{
    const raw=s.normalize('NFC').replace(/[’‘]/g,"'").trim()
    if (!raw) throw Error('Enter a name or label to see its sizes.')
    if (raw.length>120) throw Error('Use one short label, up to 24 characters.')
    for (const c of raw) {
      const key=c.toUpperCase()
      if (key.length!==1 || !Object.hasOwn(letters,key) || (key!==c && key.toLowerCase()!==c)) {
        throw Error('The typeface has no “'+c+'”. Choose a different spelling before you print.')
      }
    }
    const clean = raw.toUpperCase().replace(/ {2,}/g,' ')
    if (!/^[\p{L}0-9]/u.test(clean)) throw Error('Start with a letter or digit.')
    if (clean.length>24) throw Error('Use 24 characters or fewer. A shorter name may fit better.')
    return clean
  }
  const layout=(text,number,opening)=>{
    const name=label(text)
    const digits=number.trim()
    if(!/^[0-9]{0,3}$/.test(digits))throw Error('Leave the number blank or use one to three digits, including leading zeros.')
    if(!['loop','slot'].includes(opening))throw Error('Choose the round hole or the strap slot.')
    const front='@'+opening
    const fixed=w(front)+w('@end')+(digits?w('@bar')+advance(digits)*1.38:0)
    const stretch=advance(name)
    const rows=lengths.map(limit=>{
      const factor=Math.min(1.11,Math.floor((limit-fixed-.0002)*10000/stretch)/10000)
      if(factor<.72)return {limit,fits:false}
      const ink=[]
      let length=0
      const inkAt=(key,scale=1)=>{
        const [space,loops]=letters[key]
        for(const loop of loops){
          ink.push(loop.map(([x,y])=>[mm(length+x*scale),mm(22-mm(11+(y-11)*scale))]))
        }
        length=mm(length+space*scale)
      }
      inkAt(front)
      for(const ch of name)inkAt(ch,factor)
      if(digits){
        inkAt('@bar')
        for (const digit of digits)inkAt(digit,1.38)
      }
      inkAt('@end')
      const tip=opening==='loop'?4:3, bevel=mm(length-3)
      const outer=[[0,tip],[tip,0],[bevel,0],[length,3],[length,19],[bevel,22],[tip,22],[0,22-tip]]
      const cut=openings[front].map(([x,y])=>[x,mm(22-y)])
      return {limit,fits:true,percent:Math.round(100*factor/1.11),full:factor===1.11,length,ink,outer,cut}
    })
    return {name,digits,opening,rows}
  }
  return {layout}
})(paperOutlines)
