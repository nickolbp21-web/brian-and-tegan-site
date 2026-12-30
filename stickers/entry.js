(() => {
  const username = document.getElementById('username');
  const compose = document.getElementById('compose');
  function refresh() {
    const value = username.value.trim().replace(/^@/, '');
    const valid = /^[a-z0-9._]+$/i.test(value) && !value.endsWith('.') && /[a-z0-9_]/i.test(value);
    compose.setAttribute('aria-disabled', String(!valid));
    if (!valid) {
      compose.removeAttribute('href');
      return;
    }
    const body = 'My TikTok username is @' + value + '.\r\nI follow @brianandtegan, meet the eligibility requirements and agree to the official rules.';
    compose.setAttribute('href','mailto:hello@brianandtegan.com?subject=Tegan%20Stickers%202026&body=' + encodeURIComponent(body));
  }
  username.addEventListener('input',refresh);
  window.addEventListener('pageshow',refresh);
  refresh();
})();
