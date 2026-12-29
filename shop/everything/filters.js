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
    // Store amounts as cents so “Under $20” excludes a $20 item exactly.
    const cents = text => {
      const amount = text.trim().match(/^\$(\d+)(?:\.(\d{2}))?$/);
      return amount ? Number(amount[1]) * 100 + Number(amount[2] || 0) : NaN;
    };
    const price = cents(card.querySelector('.line b').textContent.split('–')[0]);
    const tiers = Array.from(card.querySelectorAll('dl div'), line => ({
      size: line.querySelector('dt').textContent.trim(),
      cost: cents(line.querySelector('dd').textContent)
    }));
    const hint = document.createElement('span');
    hint.className = 'in-budget';
    hint.hidden = true;
    if (tiers.length) card.querySelector('details').before(hint);
    return { card, categories, price, tiers, hint };
  });
  const buttons = bar.querySelectorAll('button');
  const grid = document.getElementById('tegan-list');
  const budget = document.getElementById('budget');
  const order = document.getElementById('order');
  const none = document.getElementById('no-results');
  const clear = document.getElementById('clear-budget');
  const readable = items.every(x => Number.isFinite(x.price) && x.tiers.every(t => Number.isFinite(t.cost)));
  let selected = bar.querySelector('[aria-pressed="true"]');
  let sorted = 'featured';
  // Keep just the three catalog choices on this tab's current history entry.
  // Native form restoration does not keep the selected category button.
  const saved = history.state?.catalog;
  if (readable && saved) {
    const choice = Array.from(buttons).find(b => b.dataset.show === saved.category);
    if (choice && Array.from(budget.options).some(o => o.value === saved.budget)
        && Array.from(order.options).some(o => o.value === saved.order)) {
      selected = choice;
      budget.value = saved.budget;
      order.value = saved.order;
    }
  }
  function update() {
    const max = !readable || budget.value === 'all' ? Infinity : Number(budget.value);
    const next = readable ? order.value : 'featured';
    if (next !== sorted) {
      const arranged = items.slice();
      if (next !== 'featured') {
        const direction = next === 'low' ? 1 : -1;
        arranged.sort((a, b) => direction * (a.price - b.price));
      }
      grid.append(...arranged.map(item => item.card));
      sorted = next;
    }
    let count = 0;
    let from = Infinity;
    for (const item of items) {
      const matches = item.categories.includes(selected.dataset.show);
      if (matches) from = Math.min(from, item.price);
      item.card.hidden = !matches || item.price > max;
      item.hint.hidden = true;
      if (item.card.hidden) continue;
      count++;
      const sizes = item.tiers.filter(t => t.cost <= max);
      if (sizes.length && sizes.length < item.tiers.length) {
        item.hint.textContent = sizes.map(t => t.size).join(', ') + ' within budget';
        item.hint.hidden = false;
      }
    }
    for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === selected));
    none.hidden = count !== 0;
    if (!count) {
      const price = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',minimumFractionDigits:0}).format(from / 100);
      none.querySelector('span').textContent = 'The lowest price here is ' + price + '.';
    }
    counter.textContent = count ? count + (count === 1 ? ' product' : ' products') + ' · Made to order' : '0 matches for this budget';
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      selected = button;
      update();
    });
  }
  if (readable) {
    for (const input of [order, budget]) input.addEventListener('change', update);
    clear.addEventListener('click', () => {
      budget.value = 'all';
      update();
      budget.focus();
    });
    document.getElementById('budget-guide').hidden = true;
    document.getElementById('price-options').hidden = false;
    grid.addEventListener('click', event => {
      if (!event.target.closest('a.item') || event.defaultPrevented) return;
      const catalog = { category: selected.dataset.show, budget: budget.value, order: order.value };
      try {
        history.replaceState({ ...history.state, catalog }, '');
      } catch { /* Product links still work where writes to history are disabled. */ }
    });
    window.addEventListener('pageshow', update);
  }
  bar.hidden = false;
  update();
})();
