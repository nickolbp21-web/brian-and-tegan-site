'use strict'
;(() => {
  const node = id => document.getElementById(id)
  const options = {
    offer: [2400, 'That leaves 19% of the sale. One failed plate would cost another $9.36.',
      'The extra $9.36 uses up the $4.55 you had left and puts the order $4.81 below cost.'],
    quote: [2808, 'The $4.68 unit price leaves just over 30% after paying for 22 minutes of work.',
      'Your original quote covers most of the second run. You’re still 93¢ short.'],
    even: [2906, 'You have just enough left to print the whole set again.',
      'The order breaks even. Charge one cent less and you lose one cent.'],
    margin: [4248, 'At $7.08 each, you keep $22.11 when the first plate succeeds.',
      'At $7.08 each, you keep 30% of the sale even after printing twice.']
  }
  const money = cents => (cents<0?'−':'')+'$'+(Math.abs(cents)/100).toFixed(2)
  let price = 'offer', failed = false
  function show(){
    for(const id of Object.keys(options)) node(id).setAttribute('aria-pressed', String(price===id))
    node('rerun').setAttribute('aria-pressed', String(failed))
    const [sale, first, second]=options[price]
    // Whole cents, with a half-cent fee rounded up.
    const fee=30+Math.floor((sale*5+50)/100)
    const repeat=failed?936:0
    const balance=sale-fee-1795-repeat
    node('amount').textContent=money(sale)
    node('fee').textContent=money(-fee)
    node('repeat').textContent=money(-repeat)
    node('type').textContent=balance<0?'Loss before tax':balance===0?'Break-even':'Left before tax'
    node('total').textContent=money(balance)
    node('take').textContent=failed?second:first
    node('example').classList.toggle('loss',balance<0)
  }
  for (const id of Object.keys(options)) node(id).onclick=()=>{price=id;show()}
  node('rerun').onclick=()=>{failed=!failed;show()}
  show()
  node('controls').hidden=false
  node('controls').removeAttribute('inert')
})()
