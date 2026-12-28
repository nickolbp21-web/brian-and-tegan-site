'use strict'
;(()=>{
 const find=id=>document.getElementById(id)
 const toggle=find('found')
 const fields=['count','status','explain','found']
 const original=fields.map(k=>find(k).textContent)
 const fixed=['5 of 6','555000112','June 18 now has its own link. June 10 still counts once, so one Instagram Reel is still due.','Back to the original six rows']
 toggle.hidden=false;toggle.removeAttribute('inert')
 toggle.addEventListener('click',()=>{
   const seen=toggle.getAttribute('aria-pressed')!=='true'
   const next=seen?fixed:original
   fields.forEach((k,i)=>{find(k).textContent=next[i]})
   toggle.setAttribute('aria-pressed',String(seen))
   for(const a of document.querySelectorAll('a[data-record]'))a.href=seen?'revised-report.html':'sample-report.html'
   find('planned').classList.toggle('seen',seen)
 })
})()
