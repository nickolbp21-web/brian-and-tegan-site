(() => {
  'use strict';
  const providers = new Map([
    ['TikTok', /^https:\/\/www\.tiktok\.com\/player\/v1\/\d{15,22}$/],
    ['YouTube', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/]
  ]);
  let current = null;
  function open(button) {
    const shell = button.closest('.player-shell');
    if (!shell || button.hidden) return;
    const platform = shell.dataset.platform;
    const valid = providers.get(platform);
    let url;
    try { url = new URL(shell.dataset.player); } catch { return; }
    if (!valid?.test(url.origin + url.pathname) || url.username || url.password || url.port) return;
    if (current) {
      current.shell.querySelector('iframe')?.remove();
      current.button.hidden = false;
      current.shell.classList.remove('is-playing');
    }
    url.search = platform === 'TikTok'
      ? '?controls=1&autoplay=1&loop=0&rel=0'
      : '?playsinline=1&autoplay=1&rel=0';
    const frame = document.createElement('iframe');
    frame.title = platform + ' video: ' + shell.dataset.title;
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = url.href;
    button.hidden = true;
    shell.classList.add('is-playing');
    shell.append(frame);
    current = {shell, button};
    frame.focus();
  }
  document.addEventListener('click', e => {
    const trigger = e.target.closest('button[data-play]');
    if (trigger) open(trigger);
    const jump = e.target.closest('a[data-play-hero]');
    if (jump && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      const button = document.querySelector('.brand-cover button[data-play]');
      if (button) {
        e.preventDefault();
        button.closest('.player-shell').scrollIntoView({block: 'nearest'});
        open(button);
      }
    }
  });
})();
