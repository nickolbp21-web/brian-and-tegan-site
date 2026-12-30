(() => {
  const start = Date.parse('2026-12-30T00:00:00-05:00');
  const end = Date.parse('2027-01-01T00:00:00-05:00');
  let timer;
  function update() {
    const now = Date.now();
    const open = now >= start && now < end;
    const setVisible = (id, show) => {
      const el = document.getElementById(id);
      if (el) el.hidden = !show;
    };
    setVisible('sticker-invite', open);
    setVisible('enter', open);
    setVisible('ended', now >= end);
    setVisible('upcoming', now < start);
    clearTimeout(timer);
    if (now < end) timer = setTimeout(update, Math.min((now < start ? start : end) - now, 2147483647));
  }
  update();
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
})();
