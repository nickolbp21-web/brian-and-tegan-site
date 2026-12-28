'use strict'
;(()=>{
  const $=id=>document.getElementById(id)
  const raw=$('input'),result=$('output'),issues=$('issues')
  const limit=500
  const example=[
    'https://www.instagram.example/reel/windowR02/?igsh=practice',
    'https://instagram.example/p/windowR02/',
    'https://www.facebook.example/reel/555000111',
    'https://www.youtube.example/shorts/RESERVED001',
    'https://www.youtube.example/watch?v=RESERVED001&list=practice',
    'https://www.instagram.example/share/example'
  ].join('\n')
  const original=$('help').textContent
  const plural=(n,word,end='s')=>n+' '+word+(n===1?'':end)
  const ready=msg=>{
    result.value=''
    issues.replaceChildren()
    $('review').hidden=true
    $('copy').disabled=true
    $('count').textContent=msg
    $('msg').textContent=''
    $('help').textContent=original
  }
  function parse(text,sample){
    if(text.length>2400||!/^https:\/\/[a-z0-9.-]+\//i.test(text)||/[\s\\\x00-\x1F\x7F]|\/\.{1,2}(?:[?#/]|$)|%2e/i.test(text))return
    let addr
    try{addr=new URL(text)}catch{return}
    const path=addr.pathname.replace(/\/$/,'')
    let domain=addr.hostname.replace(/^(?:www\.|m\.)/,'')
    if(sample){
      if(!domain.endsWith('.example'))return
      domain=domain.slice(0,-8)+'.com'
    }
    const format=(net,post,suffix)=>({id:net+'/'+post,link:'https://www.'+net+(sample?'.example':'.com')+suffix})
    if(domain==='instagram.com'){
      const hit=path.match(/^\/(?:[a-zA-Z0-9._]{1,30}\/)?(p|reel|reels)\/([a-zA-Z0-9_-]{4,40})$/)
      if(hit)return format('instagram',hit[2],'/'+(hit[1]==='p'?'p':'reel')+'/'+hit[2]+'/')
    }else if(domain==='facebook.com'){
      const r=path.match(/^\/(?:[a-zA-Z0-9._-]{1,80}\/)?reel\/(\d{6,25})$/i)
      if(r)return format('facebook',r[1],'/reel/'+r[1])
      const p=path.match(/^\/[a-zA-Z0-9._-]{1,80}\/posts\/(\d{6,25}|pfbid[a-zA-Z0-9]{8,180})$/)
      if(p)return format('facebook',p[1],path)
    }else if(domain==='tiktok.com'){
      const tt=path.match(/^\/@[a-zA-Z0-9._]{1,32}\/(?:video|photo)\/(\d{8,25})$/)
      if(tt)return format('tiktok',tt[1],path)
    }else if(domain==='youtube.com'||domain==='youtu.be'){
      const short=domain==='youtube.com'&&path.startsWith('/shorts/')
      let post=''
      if(domain==='youtu.be')post=path.slice(1)
      else if(short)post=path.slice(8)
      else if(path==='/watch'&&addr.searchParams.getAll('v').length===1)post=addr.searchParams.get('v')
      if(/^[a-zA-Z0-9_-]{11}$/.test(post))return format('youtube',post,(short?'/shorts/':'/watch?v=')+post)
    }
  }
  function check(){
    ready('No links checked yet')
    const source=raw.value
    const sample=source.trim()===example
    if(source.length>1250000){$('count').textContent='The list is too large. Check a smaller batch.';return}
    const lines=source.split('\n')
    if(lines.length>2500){$('count').textContent='Use up to 500 links. Remove extra blank lines.';return}
    const flat=lines.map((v,i)=>({s:v.trim(),line:i+1})).filter(r=>r.s)
    if(!flat.length){$('count').textContent='Paste a link or try the example.';return}
    if(flat.length>limit){$('count').textContent='Split the list into batches of 500 links or fewer.';return}
    const distinct=new Map()
    const kept=[]
    let twice=0,missed=0
    const flag=(n,desc)=>{
      const row=document.createElement('li'),label=document.createElement('b')
      label.textContent='Line '+n+' '
      row.append(label,desc)
      issues.append(row)
    }
    for(const {s,line} of flat){
      const data=parse(s,sample)
      if(!data){
        missed++
        flag(line,'Skipped. Use a direct link in one of the supported formats.')
      }else if(distinct.has(data.id)){
        twice++
        flag(line,'Same post ID as line '+distinct.get(data.id)+'. Kept the earlier link.')
      }else{
        distinct.set(data.id,line)
        kept.push(data.link)
      }
    }
    $('review').hidden=!issues.children.length
    $('count').textContent=plural(kept.length,'unique ID')+' · '+plural(twice,'repeat')+' · '+missed+' skipped'
    $('help').textContent=sample?'Practice links are fictional. Replace the whole example with your list.':original
    result.value=kept.join('\n')
    $('copy').disabled=!kept.length
  }
  $('check').onclick=check
  $('try').onclick=()=>{
    if(raw.value.trim()&&raw.value.trim()!==example){
      $('msg').textContent='Clear your list before trying the example.'
      raw.focus()
      return
    }
    raw.value=example
    check()
  }
  $('reset').onclick=()=>{raw.value='';ready('No links checked yet');raw.focus()}
  raw.oninput=()=>ready(raw.value.trim()?'Choose Check links to compare.':'No links checked yet')
  $('copy').onclick=async()=>{
    const text=result.value
    if(!text)return
    try{
      await navigator.clipboard.writeText(text)
      if(result.value===text)$('msg').textContent='Copied the list.'
    }catch{
      if(result.value!==text)return
      result.focus();result.select()
      $('msg').textContent='Results selected. Use Copy on your device.'
    }
  }
  window.addEventListener('pageshow',e=>{if(e.persisted){raw.value='';ready('No links checked yet')}})
})()
