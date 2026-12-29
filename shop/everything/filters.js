(() => {
  const bar = document.querySelector('#tegan .filter-bar');
  const counter = document.getElementById('merch-count');
  const items = Array.from(document.querySelectorAll('#tegan .products > li'), card => {
    const slug = card.querySelector('a.item').pathname.split('/').pop();
    const categories = ['all'];
    if (/^(storybook-)?princess-womens-/.test(slug)) categories.push('princess');
    if (/(tee|tank|hat|cap|beanie|crewneck)$/.test(slug)) categories.push('apparel');
    else if (/(mouse-pad|desk-mat)$/.test(slug)) categories.push('gaming');
    else if (/(poster|art-print)$/.test(slug)) categories.push('art');
    else categories.push('gifts');
    return { card, categories };
  });
  const buttons = bar.querySelectorAll('button');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const filter = button.dataset.show;
      let count = 0;
      for (const item of items) {
        item.card.hidden = !item.categories.includes(filter);
        if (!item.card.hidden) count++;
      }
      for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button));
      counter.textContent = count + (count === 1 ? ' product' : ' products') + ' · Made to order';
    });
  }
  bar.hidden = false;
})();
