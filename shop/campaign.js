// On public sales pages only. Carry a short, fixed campaign label to checkout.
// No storage, network calls, identifiers, visitor input or raw referrers.
(() => {
  'use strict'
  const pages = new Set(['/', '/shop/', '/shop/everything/', '/shop/roster-tags/',
    '/shop/3d-printing-costs/', '/shop/backup-folder-check/'])
  if (!pages.has(location.pathname) || document.querySelector('form, input, textarea, [contenteditable]')) return
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return

  const directories = new Map([
    ['once', 'once.tools'], ['nosub', 'no-subscription.com'],
    ['printboard', '3dprintboard.com'], ['printables', 'printables.com'],
    ['skip', 'skipthecad.com'], ['3dtools', '3dprintingtools.org'],
    ['listed', 'listedstartups.com'], ['checkshop', 'checkshop.io'],
    ['tech', 'techtools.cz'], ['open', 'openupvote.com'],
    ['central', '3dprintingcentral.com'], ['natives', '3dnatives.com']
  ])
  const tools = new Set(['duplicate', 'text', 'stl', 'finish', 'cost', 'library'])
  let via = new URLSearchParams(location.search).get('via')
  if (!directories.has(via) && !tools.has(via)) {
    if (!document.referrer) return
    const host = new URL(document.referrer).hostname.replace(/^www\./, '')
    via = [...directories].find(([, domain]) => domain === host)?.[0]
    if (!via) return
  }
  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.href)
    if (url.origin === location.origin && pages.has(url.pathname) && url.pathname !== location.pathname) {
      url.searchParams.set('via', via)
    } else if (url.origin === 'https://brianandtegan-shop.fourthwall.com' && url.pathname.startsWith('/products/') &&
               url.searchParams.has('utm_content')) {
      if (directories.has(via)) {
        url.searchParams.set('utm_source', directories.get(via))
        url.searchParams.set('utm_medium', 'referral')
      } else {
        url.searchParams.set('utm_content', via + '_' + url.searchParams.get('utm_content'))
      }
    } else continue
    link.href = url.href
  }
})()
