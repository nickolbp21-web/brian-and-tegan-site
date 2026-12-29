// Aggregate page visits on public, read-only pages. Keep all input tools independent.
(() => {
  'use strict'
  if (location.protocol !== 'https:' || location.hostname !== 'brianandtegan.com') return
  const pages = new Set(["/","/shop/","/shop/everything/","/shop/3d-printing-costs/","/shop/homelab-disaster-recovery/","/shop/cat-sitter-templates/","/shop/cat-gifts/","/shop/roster-tags/","/shop/backup-folder-check/","/shop/social-media-deliverables/"])
  if (!pages.has(location.pathname) || document.querySelector('form, input, textarea, [contenteditable]')) return
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1') return
  if (navigator.webdriver || document.querySelector('script[data-cf-beacon]')) return
  const beacon = document.createElement('script')
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  beacon.setAttribute('data-cf-beacon', JSON.stringify({token:'f6de46fb4c0b42c58886fe4d79ddda05',spa:false}))
  beacon.referrerPolicy = 'no-referrer'
  beacon.crossOrigin = 'anonymous'
  beacon.defer = true
  document.head.appendChild(beacon)
})()
