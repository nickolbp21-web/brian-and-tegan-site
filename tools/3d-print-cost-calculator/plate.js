'use strict';
(() => {
  // Inputs are integers scaled by 10,000. Currency outputs are integer cents.
  const get = id => document.getElementById(id);
  const fields = [...document.querySelectorAll('#inputs input')];
  const limit = {quantity:100000,weight:1000000,price:10000,waste:100,hours:10000,minutes:59,wear:10000,
    power:100000,electric:100,work:100000,labor:10000,other:1000000,again:100000,sale:10000000,percent:99,fixed:10000};
  const factor = 10000n;
  const rate = 100n * factor;
  const nearest = (a, b) => (2n * a + b) / (2n * b);
  const dollars = n => {
    const abs = n < 0n ? -n : n;
    return (n < 0n ? '−$' : '$') + (abs / 100n).toLocaleString('en-US') + '.' + String(abs % 100n).padStart(2,'0');
  };
  const cents = n => nearest(n * 100n, factor);
  const put = (id, value) => { get(id).textContent = value; };
  function parseField(el) {
    const v = el.value.trim().replace(/^\.(?=\d)/,'0.');
    const places = Number(el.dataset.places);
    const min = el.id === 'quantity' ? 1 : 0;
    const max = limit[el.id];
    let message = '';
    let value;
    if (!/^\d{1,12}(?:\.\d{0,10})?$/.test(v)) {
      message = v === '' ? 'Enter a value.' : 'Use digits and a decimal point only.';
    } else {
      const [base, rest = ''] = v.split('.');
      if (rest.replace(/0+$/,'').length > places) {
        message = places ? 'Use up to ' + places + ' decimal places.' : 'Use a whole number.';
      } else {
        value = BigInt(base) * factor + BigInt(rest.slice(0,4).padEnd(4,'0'));
        if (value < BigInt(min) * factor || value > BigInt(max) * factor) {
          message = 'Enter ' + min + ' to ' + max + '.';
        }
      }
    }
    const help = get('er-' + el.id);
    help.hidden = !message;
    help.textContent = message;
    el.setAttribute('aria-invalid', String(!!message));
    return message ? null : value;
  }

  // A rounded percentage fee below 100% can never rise by more than a cent
  // per penny of sale price. This lets us find the lowest price that pays all costs.
  function breakEven(expense, fee) {
    if (expense === 0n && fee(0n) === 0n) return 0n;
    let floor = 0n;
    let ceiling = (expense + fee(0n) + 1n) * 100n;
    while (floor < ceiling) {
      const mid = (floor + ceiling) / 2n;
      if (mid - fee(mid) >= expense) ceiling = mid;
      else floor = mid + 1n;
    }
    return floor;
  }

  function recalculate() {
    const d = {};
    let issue;
    fields.forEach(el => {
      d[el.id] = parseField(el);
      if (d[el.id] === null && !issue) issue = el;
    });
    get('numbers').hidden = !!issue;
    get('problem').hidden = !issue;
    if (issue) {
      const text = issue.closest('label').firstChild.textContent + ' — ' + get('er-' + issue.id).textContent;
      put('reason', text);
      put('spoken', 'Calculation paused. ' + text);
      put('summary', 'Check the highlighted fields ↓');
      get('summary').href = '#' + issue.id;
      get('correction').href = '#' + issue.id;
      return;
    }
    const qty = d.quantity / factor;
    const minutes = (d.hours * 60n + d.minutes) / factor;
    const filament = nearest(d.weight * d.price * (rate + d.waste) * 100n, 1000n * factor * factor * rate);
    const machine = nearest(minutes * d.wear * 100n, 60n * factor);
    const electricity = nearest(minutes * d.power * d.electric * 100n, 60000n * factor * factor);
    const laborFor = duration => nearest(duration * d.labor * 100n, 60n * factor * factor);
    const jobLabor = laborFor(d.work);
    const other = cents(d.other);
    const making = filament + machine + electricity + jobLabor + other;
    const repeat = filament + machine + electricity + laborFor(d.again);
    const each = nearest(making,qty);
    const offer = cents(d.sale);
    const fee = payment => cents(d.fixed) + nearest(payment * d.percent, rate);
    const commission = fee(offer);
    const left = offer - commission - making;
    const after = offer ? left - repeat : making + repeat;
    const values = {filament,machine,powerCost:electricity,timeCost:jobLabor,otherCost:other,made:making,unit:each,offer,commission,balance:left,after};
    for (const [id, amount] of Object.entries(values)) put(id,dollars(amount));
    put('basis', qty.toLocaleString('en-US') + (qty === 1n ? ' part' : ' parts') + '  ·  ' +
      (minutes / 60n).toLocaleString('en-US') + ' h ' + (minutes % 60n) + ' min  ·  ' + (Number(d.weight) / 10000).toLocaleString('en-US') + ' g sliced');
    get('selling').hidden = !offer;
    get('balance').classList.toggle('negative',left < 0n);
    get('after').classList.toggle('negative',after < 0n);
    put('repeatLine','Another ' + dollars(repeat) + ' for material, printer, power and ' +
      (Number(d.again) / 10000).toLocaleString('en-US') + ' min of extra work.');
    put('afterLabel',offer ? 'Left after reprint' : 'Cost with reprint');
    put('floor', offer ? 'Break-even for the order is ' + dollars(breakEven(making,fee)) + ' on the first run or ' +
      dollars(breakEven(making + repeat,fee)) + ' with a full reprint.' : 'No sale entered. Selling fees are excluded.');
    const caution = !making ? 'No cost entered above the rounding threshold. Check your rates.' :
      !d.weight || !minutes ? 'One or more plate totals are zero. Check your slicer values.' : '';
    get('zeroWarn').hidden = !caution;
    put('zeroWarn',caution);
    const preview = dollars(making) + ' to make' + (offer ? ' · ' + dollars(left) + ' left' : ' · ' + dollars(each) + ' per part');
    get('summary').href = '#bill';
    put('summary',preview + ' ↓');
    put('spoken',preview + '. ' + get('afterLabel').textContent + ' ' + dollars(after) + '. ' + caution);
  }

  function changed() {
    put('state','Using your entries. Check the rates for this job.');
    recalculate();
  }
  for (const el of fields) {
    el.addEventListener('input',changed);
    el.addEventListener('change',changed);
  }
  get('blank').addEventListener('click', () => {
    for (const el of fields) el.value = el.id === 'quantity' ? '1' : '0';
    put('state','One part, all costs at zero. Enter your plate totals and rates.');
    recalculate();
  });
  get('example').addEventListener('click', () => {
    for (const el of fields) el.value = el.defaultValue;
    put('state','Example rates. Replace them with your own.');
    recalculate();
  });
  function loadSpacer(ten = false) {
    // Use fixed public examples. Do not load rates or user data from a URL.
    const part = {quantity:'1',weight:'5.70',hours:'0',minutes:'17',waste:'0',work:'4',again:'2',
      other:'0',sale:'0',percent:'0',fixed:'0'};
    if (ten) Object.assign(part,{quantity:'10',weight:'56.38',hours:'1',minutes:'43'});
    for (const el of fields) el.value = part[el.id] ?? el.defaultValue;
    put('state',ten ? 'Ten spacers on one A1 mini plate. Slicer time of 1 h 42 min 25 s rounded up to 103 minutes. Four minutes of work for the batch.' : 'One spacer. Slicer estimate of 16 min 26 s rounded up to 17 minutes. Example rates, including four minutes of work.');
    recalculate();
  }
  function loadRail() {
    const rail={quantity:'1',weight:'11.70',hours:'0',minutes:'27',waste:'0',work:'4',again:'2',
      other:'0',sale:'0',percent:'0',fixed:'0'};
    for (const el of fields) el.value = rail[el.id] ?? el.defaultValue;
    put('state','Round rail at 45°. The A1 mini slice took an estimated 26 min 12 s, rounded up to 27 minutes. Example rates include four minutes of work.');
    recalculate();
  }
  get('rail').addEventListener('click',loadRail);
  get('spacer').addEventListener('click',()=>loadSpacer());
  get('ten-spacers').addEventListener('click',()=>loadSpacer(true));
  if (fields.some(el => el.value !== el.defaultValue)) changed();
  else if (location.hash==='#spacer') loadSpacer();
  else if (location.hash==='#rail') loadRail();
  else if (location.hash==='#ten-spacers') loadSpacer(true);
  else {
    put('state','Example rates. Replace them with your own.');
    recalculate();
  }
  document.querySelector('.calc').hidden=false;document.querySelector('.calc').removeAttribute('inert');
})();
