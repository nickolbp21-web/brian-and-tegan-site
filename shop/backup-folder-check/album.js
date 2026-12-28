'use strict'
{
  const group=document.querySelector('.switches')
  const buttons=Array.from(group.querySelectorAll('button'))
  const items=Array.from(document.querySelectorAll('.evidence .item'))
  const show=i=>{
    buttons.forEach((btn,n)=>{
      btn.setAttribute('aria-pressed',String(i===n))
      items[n].hidden=n!==i
    })
  }
  buttons.forEach((btn,i)=>btn.addEventListener('click',()=>show(i)))
  show(0)
  group.hidden=false;group.removeAttribute('inert')
}
