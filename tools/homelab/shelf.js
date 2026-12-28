'use strict'
const el = id => document.getElementById(id)
const choices = [...document.querySelectorAll('[data-copy]')]
const slips = {
  A: ['No loan slip', 'You have the usual place for item 05. Where did the last borrower take it?', 'The record is missing. The front page alone can only tell you where to put the reader back. Check B or C.'],
  B: ['Loan slip 41', 'Item 05 / spare card reader. Last seen in the red case. Return it to the top drawer after use.', 'That was the previous loan. B and C both have a 111-byte file with the same name. Open C and check the number and location inside.'],
  C: ['Loan slip 42', 'Item 05 / spare card reader. Last seen in the map room. Return it to the top drawer after use.', 'C matches both the slip number and the map room. A is missing the file. B has an older slip of exactly the same length. A working page and matching file sizes would have missed that.']
}
let active
function inspect(which) {
  active = which
  choices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.copy === which)))
  el('folder').textContent = 'Backup ' + which
  el('weight').textContent = which === 'A' ? 'Missing' : '111 bytes'
  el('record').classList.toggle('missing',which === 'A')
  el('slipno').textContent = slips[which][0]
  el('place').textContent = slips[which][1]
  el('choose').textContent = 'Check ' + which + ' against the desk slip'
  el('result').textContent = ''
}
choices.forEach(button => button.addEventListener('click', () => inspect(button.dataset.copy)))
el('choose').addEventListener('click', () => {
  el('result').textContent = slips[active][2]
  el('result').classList.toggle('match', active === 'C')
  if (el('result').getBoundingClientRect().bottom > innerHeight) el('result').scrollIntoView({block:'nearest'})
})
inspect('A')
el('bench').hidden=false;el('bench').removeAttribute('inert')
function route() {
  const server = el('server').checked, phone = el('data').checked, paper = el('paper').checked
  const message = !phone
    ? (server || paper ? 'You can find the address, but the phone cannot reach the online copy. The address alone cannot make photos available offline.' : 'Both steps fail. You need the address and a way to reach the online copy.')
    : paper ? 'You can reach the spare album. The printed address gets you past the first step even if the server is down.'
    : server ? 'You can reach the spare album, but the directions still depend on the server. Try taking it out of the plan.'
    : 'The spare album is online. Its only address is on the failed server. Try adding a paper copy of the address.'
  el('route').textContent = message
  el('route').classList.toggle('match', phone && (server || paper))
}
el('drill').hidden=false;el('drill').removeAttribute('inert')
el('drill').querySelector('fieldset').addEventListener('change',route)
route()
