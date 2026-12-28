(() => {
  'use strict';
  const get = name => document.getElementById(name);
  const number = n => n.toLocaleString('en-US');
  const count = (n,word,plural=word+'s') => number(n)+' '+(n===1?word:plural);
  const ordinal = i => String(i+1).padStart(2,'0');
  const limit = 4294967296;
  const pageLength = 30;
  let task = null, current = null, page = 0, tab = 'all', url = '';
  const format = value => {
    if (value < 1024) return value+' B';
    const unit = Math.min(3,Math.floor(Math.log2(value)/10));
    return number(Math.round(value/1024**unit*100)/100)+' '+['B','KiB','MiB','GiB'][unit];
  };
  const readableName = s => s.replace(/[\\\0-\x1f\x7f-\x9f\u061c\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g,
    ch => ch === '\\' ? '\\\\' : '\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));
  function el(kind,value) {
    const node = document.createElement(kind);
    node.textContent = value;
    return node;
  }
  function announce(text,visible=false) {
    get('notice').className = visible ? '' : 'sr';
    get('notice').textContent = text;
  }
  function forgetUrl() {
    if (url) URL.revokeObjectURL(url);
    url = '';
  }
  function reset() {
    if (task) task.terminate();
    task = null;
    current = null;
    page = 0;
    tab = 'all';
    forgetUrl();
    get('picker').value = '';
    get('output').hidden = true;
    get('busy').hidden = true;
    get('error').hidden = true;
    get('error').textContent = '';
    for (const id of ['rows','filters','resultTitle','brief','key','evidence','label','reportHint','coverage','progressText','range']) {
      get(id).replaceChildren();
    }
    announce('');
  }
  function fault(text) {
    reset();
    get('error').hidden = false;
    get('error').textContent = text;
  }
  function arrange(info, result, sample) {
    const all = [];
    const names = new Map();
    function mark(index,key,kind,label) {
      const entry = {index,...info[index],key,kind,label};
      all.push(entry);
      if(!names.has(entry.name)) names.set(entry.name,new Set());
      names.get(entry.name).add(key);
    }
    result.matches.forEach((ids,g)=>ids.forEach(i=>mark(i,'g'+g,'equal','Group '+(g+1))));
    result.single.forEach(i=>mark(i,'s'+i,'single','No match'));
    result.empty.forEach(i=>mark(i,'empty','empty','Empty'));
    for(const file of all) file.conflict = names.get(file.name).size>1;
    const conflicts = all.filter(f=>f.conflict);
    const groups = [
      ['all','All files',all],
      ['equal','Matches',all.filter(f=>f.kind==='equal')],
      ['conflict','Name conflicts',conflicts],
      ['single','No match',all.filter(f=>f.kind==='single')],
      ['empty','Empty',all.filter(f=>f.kind==='empty')]
    ];
    return {all,groups,names:Array.from(names.values()).filter(v=>v.size>1).length,
      sets:result.matches.length,total:result.total,read:result.read,sample};
  }
  get('reportToggle').addEventListener('click',event=>{
    event.preventDefault();
    get('hide').scrollIntoView({block:'center'});
    get('hide').focus({preventScroll:true});
  });
  const fieldName = file => get('hide').checked ? 'File '+ordinal(file.index) : readableName(file.name);
  function showRows(live=false) {
    const [,title,items] = current.groups.find(g=>g[0]===tab);
    const begin = page*pageLength;
    const end = Math.min(items.length,begin+pageLength);
    for (const b of get('filters').children) b.setAttribute('aria-pressed',String(b.dataset.view===tab));
    const body = get('rows');
    const part = document.createDocumentFragment();
    const privateView = get('hide').checked;
    get('nameColumn').textContent = privateView ? 'Reference' : 'File';
    let last = '';
    for (const file of items.slice(begin,end)) {
      const tr = document.createElement('tr');
      if (file.kind==='equal') tr.classList.add('match');
      if (file.conflict) tr.classList.add('conflict');
      if (last!==file.key) tr.classList.add('start');
      last = file.key;
      const name = document.createElement('td');
      name.append(el('bdi',fieldName(file)));
      if (file.conflict) name.append(el('strong',' *'));
      const size = el('td',format(file.size));
      size.title=count(file.size,'byte');
      tr.append(el('td',ordinal(file.index)),name,size,el('td',file.label));
      part.append(tr);
    }
    body.replaceChildren(part);
    get('pages').hidden = items.length<=pageLength;
    get('range').textContent = number(begin+1)+'–'+number(end)+' of '+number(items.length);
    get('prev').disabled = begin===0;
    get('next').disabled = end===items.length;
    get('reportHint').textContent = 'Text file with all '+current.all.length+' rows'+(privateView?' and no filenames.':' including filenames.');
    if (live) announce(title+', '+get('range').textContent+'. '+(privateView?'Filenames hidden.':'Filenames shown.'));
  }
  function present(data) {
    current = data;
    const [, ,matching] = data.groups[1];
    const singles = data.groups[3][2].length;
    const empty = data.groups[4][2].length;
    get('busy').hidden = true;
    get('label').textContent = data.sample ? 'Sample album' : 'Your selection';
    get('coverage').textContent = count(data.all.length,'file')+'  /  '+format(data.total);
    get('resultTitle').textContent = data.sets?count(data.sets,'group')+' of exact copies':(empty===data.all.length?'All selected files are empty':'No exact copies found');
    const summary = [];
    if (matching.length) summary.push(count(matching.length,'file')+' in matching groups.');
    if (singles) summary.push(count(singles,'file')+(singles===1?' has':' have')+' no match in this selection.');
    if (empty) summary.push(count(empty,'empty file')+(empty===1?' is':' are')+' set aside.');
    get('brief').textContent = summary.join(' ');
    if(data.names) {
      const key = get('key');
      key.append(el('strong','* Name conflict. '),'The same filename appears with different contents. A file can also belong to a matching group.');
    }
    get('key').hidden = !data.names;
    const filters = get('filters');
    for(const [value,label,rows] of data.groups) {
      if(!rows.length || (value!=='all'&&rows.length===data.all.length&&value!=='conflict')) continue;
      const b = el('button',label);
      b.type='button';
      b.append(el('span',number(rows.length)));
      b.dataset.view=value;
      b.addEventListener('click',()=>{tab=value;page=0;showRows(true)});
      filters.append(b);
    }
    filters.hidden = filters.children.length<2;
    const note = 'Read '+count(data.read,'byte')+' of '+count(data.total,'byte')+'. ';
    get('evidence').textContent = note+(data.read<data.total?'Different sizes or earlier differences ruled out the rest. ':'')+
      'Matching groups cover every byte. Empty files do not count as matches.';
    showRows();
    get('output').hidden = false;
    announce((data.sample?'Sample album. ':'')+get('resultTitle').textContent+'. '+summary.join(' '));
    get('resultTitle').focus({preventScroll:true});
    if (get('paper').getBoundingClientRect().top>innerHeight*.49 || get('paper').getBoundingClientRect().top<0) {
      get('paper').scrollIntoView({block:'start'});
    }
  }
  function start(files,sample=false) {
    reset();
    if(files.length<2) return fault('Choose at least two files together. Each selection starts a new check.');
    if(files.length>1000) return fault('Choose up to 1,000 files in one selection.');
    if(files.some(f=>!f || !Number.isSafeInteger(f.size) || f.size<0 || typeof f.name!=='string' || f.webkitRelativePath)) return fault('Choose individual files. A folder or unreadable item was present.');
    if(files.reduce((n,f)=>n+f.size,0)>limit) return fault('This set is over 4 GiB. Choose fewer or smaller files.');
    const info = files.map(f=>({name:f.name,size:f.size}));
    const unavailable = 'This browser couldn’t finish the comparison. Try a smaller selection in a current browser. No result was saved.';
    try {
      const worker = new Worker('groups.js?v=1');
      task = worker;
      get('progress').value = 0;
      get('progressText').textContent = 'Checking sizes…';
      get('busy').hidden = false;
      announce('Checking '+count(info.length,'file')+'.');
      worker.onerror = worker.onmessageerror = () => {if(task===worker) fault(unavailable)};
      worker.onmessage = ({data}) => {
        if(task!==worker) return;
        if(data.kind==='progress') {
          const percent = data.total?Math.floor(data.done*100/data.total):0;
          get('progress').value = percent/100;
          get('progressText').textContent = percent+'% checked · '+format(data.read)+' read';
          return;
        }
        worker.terminate();
        task = null;
        if (data.kind==='failed' && Number.isInteger(data.item)) {
          fault('Couldn’t read file '+ordinal(data.item)+'. Keep local copies available and unchanged, then try again. No result was saved.');
        } else if(data.kind==='result') {
          try {present(arrange(info,data,sample))} catch {fault(unavailable)}
        } else fault(unavailable);
      };
      worker.postMessage(files);
    } catch {fault(unavailable)}
  }
  function report() {
    if (!current) return;
    forgetUrl();
    const hidden = get('hide').checked;
    const lines = ['EXACT FILE COMPARISON',current.sample?'Fictional album example':'Selected files',
      get('resultTitle').textContent, get('brief').textContent,get('evidence').textContent,
      hidden?'Filenames omitted. Numbers refer to selection order.':'Numbers refer to selection order. Filenames are included. No folder paths are included.',
      'A number can refer to another selection of the same file. Confirm locations and uses independently.',''];
    for(const row of current.all) {
      lines.push('Item '+ordinal(row.index)+'  |  '+row.label+'  |  '+row.size+' bytes'+(row.conflict?'  |  Name conflict':'')+(hidden?'':'  |  '+readableName(row.name)));
    }
    if (current.names) lines.push('','Name conflict means equal filenames with different content. Capitalization counts.');
    lines.push('','This check cannot prove a backup will restore or that any file is safe to remove.','https://brianandtegan.com/tools/duplicate-file-finder/','');
    const a=document.createElement('a');
    url = URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    a.href=url;
    a.download='file-check'+(current.sample?'-sample':'')+(hidden?'-numbered':'')+'.txt';
    document.body.append(a);
    a.click();
    a.remove();
    const old = url;
    setTimeout(()=>{if (url===old) forgetUrl()},30000);
    announce('Report prepared'+(hidden?' without filenames.':' with filenames.'));
  }
  function flip(delta) {
    page+=delta;
    showRows(true);
    get('paper').scrollIntoView({block:'start'});
    const focusHere = get('filters').hidden ? get('resultTitle') : get('filters').querySelector('[aria-pressed=true]');
    focusHere.focus({preventScroll:true});
  }
  get('prev').addEventListener('click',()=>flip(-1));
  get('next').addEventListener('click',()=>flip(1));
  get('select').addEventListener('click',()=>get('picker').click());
  get('picker').addEventListener('change',e=>{
    const list = Array.from(e.target.files);
    if (list.length) start(list);
  });
  get('hide').addEventListener('change',()=>{
    forgetUrl();
    if(current)showRows(true);
  });
  get('sample').addEventListener('click',()=>{
    const label = name => 'file,person\r\n020.jpg,'+name+'\r\n';
    const note = 'Meet by the station at noon on Saturday.\r\n';
    start([new File([label('Nora')],'Labels.csv'),new File([label('Nora')],'June.csv'),
      new File([label('Cora')],'Labels.csv'),new File([note],'Family.txt'),new File([note],'Family copy.txt'),
      new File(['Nora remembers the train station. My old shop was across the street.\r\n'],'Interview 02.txt')],true);
  });
  get('save').addEventListener('click',report);
  for (const button of ['stop','clear']) get(button).addEventListener('click',()=>{
    reset();
    announce(button==='stop'?'Stopped. No result was saved.':'Cleared this selection. Downloaded reports are unchanged.',true);
    get('select').focus();
  });
  for(const name of ['dragenter','dragover','dragleave','drop']) window.addEventListener(name,event=>{
    const dt=event.dataTransfer;
    if(!dt || !Array.from(dt.types).includes('Files')) return;
    event.preventDefault();
    if(name==='dragover'||name==='dragenter') {
      get('drop').classList.add('hover');
      dt.dropEffect='copy';
    } else if(name==='drop') {
      get('drop').classList.remove('hover');
      const items=Array.from(dt.items||[]).filter(item=>item.kind==='file');
      try {
        if(items.some(item=>item.webkitGetAsEntry?.()?.isDirectory) || (items.length && items.length!==dt.files.length)) {
          fault('Choose individual files. Dropping folders is not supported.');
        } else start(Array.from(dt.files));
      } catch {fault('Couldn’t read this drop. Choose individual files instead.')}
    } else if(!event.relatedTarget) get('drop').classList.remove('hover');
  });
  window.addEventListener('pagehide',reset);
  get('controls').hidden = false;
})();
