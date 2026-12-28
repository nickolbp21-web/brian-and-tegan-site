(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const controls = document.querySelector('.experiment');
  const fields = [get('profile'), get('delay'), get('redo')];
  const pad = n => String(n).padStart(2,'0');
  const clock = seconds => Math.floor(seconds/3600)+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
  const parse = s => s.split(':').reduce((x, n) => 60*x + Number(n),0);
  const grams = c => (c/100).toFixed(2);
  const names = new Map(Array.from(fields[0].options,o=>[o.value,o.textContent]));
  const waits = new Set(Array.from(fields[1].options,o=>o.value));
  const root = 'https://brianandtegan.com/tools/3d-print-batch-times/';
  const el = (type,text,style='') => {
    const dom = document.createElement(type);
    if (text) dom.textContent = text;
    if (style) dom.className = style;
    return dom;
  };
  function splits(n,limit=n) {
    if (!n) return [[]];
    const cases = [];
    for (let m=Math.min(n,limit);m>0;m--) {
      for (const tail of splits(n-m,m)) cases.push([m,...tail]);
    }
    return cases;
  }
  const choices = splits(10);
  const measures = new Map();
  function read(name) {
    const data = [];
    for (const row of get('obs-'+name).tBodies[0].rows) {
      const cell = [...row.cells].map(c=>c.textContent.trim());
      const n = Number(cell[0]);
      const time = parse(cell[2]);
      const cg = Number(cell[3].replace('.',''));
      if (n !== data.length+1 || !(time > (data.at(-1)?.time || 0)) || !(cg > 0)) throw Error('Check data');
      data.push({time,cg});
    }
    if (data.length!==10 || choices.length!==42) throw Error('Missing data');
    return data;
  }
  function plan(parts,table,repeat,wait) {
    const plates = parts.map(n=>table[n-1]);
    const loss = repeat ? plates[0] : {time:0,cg:0};
    const normal = plates.reduce((t,p)=>t+p.time,0);
    const gramsUsed = plates.reduce((g,p)=>g+p.cg,loss.cg);
    const gap = (parts.length-1+Number(repeat))*wait;
    const duration = normal+loss.time+gap;
    return {parts,normal,loss:loss.time,gap,duration,gramsUsed,risk:plates[0].time};
  }
  function label(row) {
    const n=row.parts.length, m=row.parts[0];
    if (n===1) return '1 plate of 10';
    if (n===10) return '10 singles';
    return row.parts.every(p=>p===m) ? n+' plates of '+m : row.parts.join(' + ');
  }
  function addRow(row,max,fastest) {
    const card = el('div','',fastest?'bar best':'bar');
    const title = el('span',label(row),'bar-name');
    if (fastest) title.append(el('span','Fastest','winner'));
    const scale = el('div','','track');
    scale.setAttribute('aria-hidden','true');
    const breakdown = [];
    for (const [sec,style,part] of [[row.normal,'good','for good plates'],[row.loss,'lost','for a lost plate'],[row.gap,'gap','waiting']]) {
      if (!sec) continue;
      const span = el('span','',style);
      span.style.width = (100*sec/max)+'%';
      scale.append(span);
      breakdown.push(clock(sec)+' '+part);
    }
    card.append(title,scale,el('b',clock(row.duration)),el('span',grams(row.gramsUsed)+' g','g'),el('span',breakdown.join(', '),'sr'));
    get('graph').append(card);
  }
  function recalc() {
    const [p,w,r] = fields, key = p.value;
    const wait = Number(w.value)*60;
    const rows = choices.map(c=>plan(c,measures.get(key),r.checked,wait))
      .sort((a,b)=>a.duration-b.duration || a.gramsUsed-b.gramsUsed || a.parts.length-b.parts.length);
    const best = rows[0];
    const summary = el('strong',label(best));
    const lossText = r.checked ? 'one full repeat' : 'no losses';
    get('total').replaceChildren(summary,document.createTextNode(' · '+clock(best.duration)+' on the '+names.get(key)+' with '+lossText+'.'));
    const shown = rows.filter(row=>row===best||row.parts.every(n=>n===row.parts[0]));
    const max = Math.max(...shown.map(row=>row.duration));
    get('graph').replaceChildren();
    for (const row of shown) addRow(row,max,row===best);
    get('detail').textContent = 'Fastest of 42 splits. '+clock(best.normal)+' for ten good parts'+
      (best.loss?', '+clock(best.loss)+' for the lost plate':'')+
      ' and '+clock(best.gap)+' waiting. All times in hours:minutes:seconds. Times a few seconds apart may be a practical tie.';
    const ranking = document.createDocumentFragment();
    for (const row of rows) {
      const tr = el('tr'), th = el('th',row.parts.join(' + '));
      th.scope = 'row';
      tr.append(th,el('td',clock(row.risk)),el('td',clock(row.duration)),el('td',grams(row.gramsUsed)));
      ranking.append(tr);
    }
    get('ranking').replaceChildren(ranking);
    get('link').href='#compare-'+key+'-'+w.value+'-'+Number(r.checked);
    get('copied').textContent='';
    get('copy').textContent='Copy link';
    get('location-note').textContent=names.get(key)+' · '+(wait ? w.value+' min between plates':'no wait')+' · '+lossText;
  }
  function restore() {
    const hit = /^#compare-(A1M|A1|X1C)-(\d{1,3})-([01])$/.exec(location.hash);
    if (!hit || !names.has(hit[1]) || !waits.has(hit[2])) return false;
    fields[0].value=hit[1];
    fields[1].value=hit[2];
    fields[2].checked=hit[3]==='1';
    return true;
  }
  function load() {
    const linked=restore();
    recalc();
    if(linked)get('compare').scrollIntoView({block:'start'});
  }
  try {
    for(const key of names.keys()) measures.set(key,read(key));
    controls.hidden=false;
    load();
  } catch {
    controls.hidden=true;
    get('fallback').hidden=false;
    return;
  }
  for (const input of fields) input.addEventListener('change',recalc);
  get('reset').addEventListener('click',()=>{
    fields[0].value='A1M';
    fields[1].value='0';
    fields[2].checked=false;
    recalc();
  });
  get('copy').addEventListener('click',async()=>{
    const fragment=get('link').hash;
    try {
      await navigator.clipboard.writeText(root+fragment);
      if(get('link').hash===fragment) get('copied').textContent='Link copied.';
    } catch {
      if(get('link').hash===fragment) get('copied').textContent='Use the link beside this button to copy the address.';
    }
  });
  get('link').addEventListener('click',()=>{
    if(get('link').hash===location.hash) get('compare').scrollIntoView({block:'start'});
  });
  window.addEventListener('hashchange',load);
  window.addEventListener('pageshow',e=>{if(e.persisted)recalc()});
})();
