'use strict'
{
  const box = document.querySelector('#follow')
  const status = box.querySelector('[role="status"]')
  // A plain anchor stays usable in script-free readers and when clipboard access is denied.
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    let latest = 0
    for (const link of box.querySelectorAll('.channels a')) {
      const button = document.createElement('button')
      const name = link.textContent.trim()
      button.type = 'button'
      button.textContent = 'Copy RSS'
      button.setAttribute('aria-label', 'Copy RSS address for ' + name)
      button.addEventListener('click', async () => {
        const turn = ++latest
        const address = link.href
        try {
          await navigator.clipboard.writeText(address)
          if (turn === latest) status.textContent = 'Copied ' + name + '. Paste the address into your reader.'
        } catch {
          if (turn === latest) status.textContent = address
        }
      })
      link.after(button)
    }
  }
}
