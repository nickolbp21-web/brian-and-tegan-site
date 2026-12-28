'use strict'
;(() => {
  // Display only the four fixed outcomes from the cable guide example.
  const node = id => document.getElementById(id)
  let quote = false, failed = false
  const outcomes = [
    ['$4.55','A 19% margin. At $25 an hour, you have room for 15 minutes of work to hit 30%. You allowed 22.'],
    ['$8.43','Just over 30% after 22 minutes of paid work. A full repeat would cost more than you have left.'],
    ['−$4.81','The extra $9.36 wipes out the $4.55 you had left. That puts this order $4.81 below cost.'],
    ['−$0.93','Even at $4.68 a piece, repeating the plate puts you 93¢ below cost.']
  ]
  function show(){
    node('quote').setAttribute('aria-pressed', String(quote))
    node('offer').setAttribute('aria-pressed', String(!quote))
    node('rerun').setAttribute('aria-pressed', String(failed))
    node('amount').textContent = quote ? '$28.08' : '$24.00'
    node('fee').textContent = quote ? '−$1.70' : '−$1.50'
    node('repeat').textContent = failed ? '−$9.36' : '$0.00'
    const [balance, explain] = outcomes[Number(quote) + 2*Number(failed)]
    node('type').textContent = failed ? 'Loss before tax' : 'Left before tax'
    node('total').textContent = balance
    node('take').textContent = explain
    node('example').classList.toggle('loss',failed)
  }
  node('quote').onclick = () => {quote = true;show()}
  node('offer').onclick = () => {quote = false;show()}
  node('rerun').onclick = () => {failed = !failed;show()}
  node('controls').hidden=false;node('controls').removeAttribute('inert')
})()
