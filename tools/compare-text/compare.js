'use strict';
(() => {
  const $=s=>document.getElementById(s);
  const num=n=>n.toLocaleString('en-US');
  const plural=(n,label)=>num(n)+' '+label+(n===1?'':'s');
  const make=(tag,cls,text)=>{
    const e=document.createElement(tag);
    if (cls) e.className=cls;
    if (text!==undefined) e.textContent=text;
    return e;
  };
  const ids=['A','B'], source={};
  const paste=raw=>({raw,name:'',label:''});
  const sample=(raw,name)=>({raw,name,label:'Example'});
  const original="Tray 04\nHinge, 2\nScrew, M3 × 12 mm, 8\n";
  const examples={
    parts:[sample(original.replace(/\n/g,'\r\n'),'parts-a.txt'),sample(original.replace('12 mm','16 mm'),'parts-b.txt'),'The revised list uses LF. Look for a different screw length on line 3.'],
    spaces:[sample('Bin 04\nSlate blue\n8 pieces','label-a.txt'),sample('Bin 04\nSlate\u00A0blue\n8 pieces','label-b.txt'),'Look at the gap between Slate and blue. A nonbreaking space can keep a search from matching.'],
    breaks:[sample(original.replace(/\n/g,'\r\n'),'windows.txt'),sample(original,'unix.txt'),'The parts are identical. Every CRLF pair became a single LF.']
  };
  const label={added:'Added',removed:'Removed',edited:'Edited',spacing:'Spacing',trailing:'Trailing space or tab',unicode:'Unicode spelling',ending:'Line ending',same:'Unchanged'};
  const pagesize=30;
  let report=null,page=0,backup=null;
  const pending={A:0,B:0}, reading={A:false,B:false};
  const status=(msg='',bad=false)=>{
    $('notice').textContent=msg;
    $('notice').classList.toggle('warn',bad);
  };
  function forget() {
    report=null;
    $('result').hidden=true;
    $('diff').replaceChildren();
    for (const id of ['verdict','details','range','byteMark','codepoint']) $(id).textContent='';
    $('clue').open=false;
    status();
  }
  function facts(s) {
    const parts=[plural(s.rows.length,'line'),plural(s.size,'byte')];
    const ends=Object.entries(s.ends).filter(([,v])=>v);
    if (ends.length) parts.push(ends.map(([k,v])=>ends.length>1?v+' '+k:k).join(' / '));
    if (s.bom) parts.push('BOM');
    return parts.join(' · ');
  }
  function ready() {
    $('run').disabled=reading.A||reading.B;
    $('swap').disabled=reading.A||reading.B;
  }
  function use(id,entry,fromTyping=false) {
    pending[id]++;
    reading[id]=false;
    source[id]=entry;
    if (!fromTyping) $('text'+id).value=entry.raw;
    const name=$('name'+id);
    name.textContent=entry.name?entry.label+' · '+entry.name:'';
    name.hidden=!entry.name;
    $('file'+id).value='';
    const f=$('facts'+id);
    try {
      const parsed=TextProof.read(entry.raw);
      f.textContent=entry.name||entry.raw?facts(parsed):'No text yet';
      f.classList.remove('warn');
      $('text'+id).removeAttribute('aria-invalid');
    } catch (e) {
      f.textContent=e.message;
      f.classList.add('warn');
      $('text'+id).setAttribute('aria-invalid','true');
    }
    ready();
  }
  function both(a,b) {
    forget();
    use('A',a);
    use('B',b);
    $('sampleNote').hidden=true;
    $('undo').hidden=!backup;
  }
  function clear() {
    backup=null;
    both(paste(''),paste(''));
    $('visible').checked=false;
    $('filter').value='changed';
    $('sampleNote').textContent='';
    $('textA').focus({preventScroll:true});
    status('Both sides cleared.');
  }
  function edited(id) {
    const prior=source[id];
    forget();
    $('sampleNote').hidden=true;
    use(id,paste($('text'+id).value),true);
    if (prior.name) status('Side '+id+' is now an edited copy. Its line breaks use LF.');
  }
  async function load(id,files) {
    const token=++pending[id];
    forget();
    reading[id]=true;
    ready();
    try {
      if (!files||files.length!==1) throw Error('Choose one plain text file per side.');
      const file=files[0];
      if (file.size>TextProof.bytes) throw Error('Choose a file of 256 KiB or less.');
      status('Reading side '+id+'…');
      let bytes;
      try {bytes=await file.arrayBuffer()} catch {throw Error('Could not read this file. Try a local copy.')}
      if (token!==pending[id]) return;
      const raw=TextProof.decode(bytes);
      TextProof.read(raw);
      $('sampleNote').hidden=true;
      use(id,{raw,name:file.name,label:'File'});
      status('Side '+id+' loaded.');
    } catch (e) {
      if (token!==pending[id]) return;
      $('file'+id).value='';
      status('Side '+id+' unchanged. '+e.message,true);
    } finally {
      if (token===pending[id]) {reading[id]=false;ready()}
    }
  }

  const codes={'\r':'CR','\n':'LF','\t':'Tab',' ':'Space','\u00A0':'NBSP','\u200B':'Zero-width space','\u200C':'ZWNJ','\u200D':'ZWJ','\u2060':'Word joiner','\uFEFF':'BOM','\u00AD':'Soft hyphen'};
  const code=c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
  function point(c) {
    if (c===null) return 'end of text';
    return (codes[c]?codes[c]+' ':'')+code(c);
  }
  const invisible=/[\p{Cf}\p{Cc}\p{Zs}\p{Zl}\p{Zp}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/gu;
  function display(s,show) {
    return s.replace(invisible,c=>{
      if (c===' ') return show?'·':' ';
      if (c==='\t') return show?'→':'\t';
      return '⟦'+(codes[c]||code(c))+'⟧';
    });
  }

  // Never insert text from a file into HTML, CSS, a URL or a download name.
  function line(side,r,parts,markAll,show) {
    const row=r[side],other=r[side==='a'?'b':'a'];
    const cell=make('div','line '+side);
    const badge=make('span','ln');
    badge.append(make('span','letter',side.toUpperCase()+' '),document.createTextNode(row?String(row.num):'–'));
    cell.append(badge);
    if (!row) {
      cell.append(make('span','absent','No line'));
      return cell;
    }
    const field=make('code');
    field.dir='auto';
    if (!parts) {
      if (row.value.length===0) field.append(make('span','absent','Blank line'));
      else field.append(make(markAll?'mark':'span','',display(row.value,show)));
    } else {
      const [start,middle,tail]=parts;
      field.append(document.createTextNode(display(start,show)));
      const mark=make('mark',middle?'':'gap',middle?display(middle,true):'–');
      if (!middle) mark.setAttribute('aria-label','Gap');
      field.append(mark,document.createTextNode(display(tail,show)));
    }
    const end=make('span','eol',row.end||'End');
    if (other&&other.end!==row.end) end.classList.add('changed');
    cell.append(field,end);
    return cell;
  }
  function draw() {
    if (!report) return;
    const kind=$('filter').value,show=$('visible').checked;
    const rows=report.pairs.filter(r=>kind==='all'||(r.kind!=='same'&&(kind!=='edits'||r.kind!=='ending')));
    const total=rows.length, start=page*pagesize, finish=Math.min(total,start+pagesize);
    const block=document.createDocumentFragment();
    for (const r of rows.slice(start,finish)) {
      const item=make('div','pair '+r.kind);
      const parts=r.a&&r.b&&r.a.value!==r.b.value ? TextProof.split(r.a.value,r.b.value) : null;
      item.append(make('span','kind',label[r.kind]),line('a',r,parts?.[0],!r.b,show),line('b',r,parts?.[1],!r.a,show));
      block.append(item);
    }
    $('headings').hidden=!total;
    $('legend').hidden=!total;
    if (!total) block.append(make('p','none',kind==='all'?'There are no text lines.':kind==='edits'?'No text edits to show. Check the verdict above for any formatting differences.':report.bom?'The leading mark is shown above. There are no other changes.':'There are no line differences.'));
    $('diff').replaceChildren(block);
    $('range').textContent=total?(total<=pagesize?plural(total,'row')+' shown':'Showing '+num(start+1)+'–'+num(finish)+' of '+plural(total,'row'))+(kind==='edits'&&report.tally.ending?' · '+num(report.tally.ending)+' hidden by the line ending filter':''):'';
    $('arrows').hidden=total<=pagesize;
    $('prev').disabled=page===0;
    $('next').disabled=finish===total;
    $('comparison').classList.toggle('with-marks',show);
  }

  function setFocus(el) {
    el.focus({preventScroll:true});
    if (el.getBoundingClientRect().top<0 || $('comparison').getBoundingClientRect().top>window.innerHeight-105)
      el.scrollIntoView({block:'start'});
  }
  function result() {
    if (reading.A||reading.B) return;
    forget();
    if (ids.every(id=>!source[id].raw&&!source[id].name)) {
      status('Paste text, open a file or try an example first.',true);
      $('textA').focus();return;
    }
    const data={};
    for (const id of ids) {
      try {data[id]=TextProof.read(source[id].raw)}
      catch(e) {
        status('Side '+id+'. '+e.message,true);
        $('text'+id).focus();return;
      }
    }
    report=TextProof.compare(data.A,data.B);
    const {a,b,tally,bom,title,identical,finalNewline}=report;
    const words=[];
    if (identical) words.push('Both sides contain '+plural(a.rows.length,'line')+' and '+plural(a.size,'UTF-8 byte')+'.');
    else {
      if (tally.ending) words.push(plural(tally.ending,'row')+(tally.ending===1?' differs':' differ')+' only at the line break.');
      if (finalNewline) words.push((a.rows.at(-1).end?'B':'A')+' has no final line break.');
      if (tally.added||tally.removed) words.push(num(tally.added)+' added · '+num(tally.removed)+' removed.');
      if (tally.spacing||tally.trailing) words.push('Check spaces and tabs before copying.');
      if (tally.unicode) words.push('Some characters are written with different Unicode sequences.');
      if (!words.length&&!bom) {
        const change=report.pairs.find(r=>r.kind!=='same');
        if (change) words.push('The first edit is on line '+(change.a||change.b).num+'.');
      }
    }
    $('verdict').textContent=title;
    $('details').textContent=words.join(' ');
    $('details').hidden=!words.length;
    $('byteMark').hidden=!bom;
    if (bom) $('byteMark').textContent='Only '+(a.bom?'A':'B')+' starts with a UTF-8 BOM (U+FEFF, three bytes).';
    const where=TextProof.first(a.text,b.text);
    $('clue').hidden=!where;
    if (where) $('codepoint').textContent='At position '+num(where.position)+', A has '+point(where.a)+' and B has '+point(where.b)+'. Counting starts at 1 and includes every Unicode code point, even an initial BOM or both characters in CRLF.';
    $('filter').value=identical?'all':'changed';
    page=0;
    $('result').hidden=false;
    draw();
    setFocus($('verdict'));
  }
  function save() {
    if (!report) return;
    const {a,b,bom,title,pairs}=report;
    const rows=['Text comparison','',title,'Original A   '+facts(a),'Revision B   '+facts(b)];
    if (bom) rows.push('BOM only in '+(a.bom?'A':'B')+'.');
    rows.push('','All changed rows, regardless of the selected view.','A line\tB line\tDifference\tA ending\tB ending');
    for (const r of pairs) if (r.kind!=='same') {
      const fields=[r.a?.num||'-',r.b?.num||'-',label[r.kind],r.a?(r.a.end||'End'):'-',r.b?(r.b.end||'End'):'-'];
      rows.push(fields.join('\t'));
    }
    rows.push('','End means there is no final line break. A dash means there is no paired line.','No file names or input text included.','');
    const blob=new Blob([rows.join('\r\n')],{type:'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=make('a');
    link.download='text-comparison.txt';link.href=url;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  for (const id of ids) {
    use(id,paste(''));
    const text=$('text'+id),file=$('file'+id),sheet=$('sheet'+id);
    text.addEventListener('input',()=>edited(id));
    text.addEventListener('keydown',e=>{
      if (e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing) {e.preventDefault();result()}
    });
    file.addEventListener('change',()=>{if(file.files.length)load(id,file.files)});
    sheet.addEventListener('dragover',e=>{
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();sheet.classList.add('drop');
    });
    sheet.addEventListener('dragleave',e=>{if(!sheet.contains(e.relatedTarget))sheet.classList.remove('drop')});
    sheet.addEventListener('drop',e=>{
      sheet.classList.remove('drop');
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();load(id,e.dataTransfer.files);
    });
  }
  for (const event of ['dragover','drop']) document.addEventListener(event,e=>{
    if(e.dataTransfer.types.includes('Files')) e.preventDefault();
  });
  for (const [id,[a,b,note]] of Object.entries(examples)) {
    $(id).addEventListener('click',()=>{
      if (!backup&&ids.some(i=>source[i].label!=='Example'&&(source[i].raw||source[i].name))) backup=[source.A,source.B];
      both(a,b);
      $('sampleNote').hidden=false;
      $('sampleNote').textContent=note;
      result();
    });
  }
  $('undo').addEventListener('click',()=>{
    if (!backup) return;
    const old=backup;
    backup=null;both(...old);status('Original inputs restored.');
  });
  $('run').addEventListener('click',result);
  $('clear').addEventListener('click',clear);
  $('swap').addEventListener('click',()=>{
    const existing=!!report;
    both(source.B,source.A);
    if (existing) result();
  });
  $('filter').addEventListener('change',()=>{page=0;draw()});
  $('visible').addEventListener('change',draw);
  for (const [id,step] of [['prev',-1],['next',1]]) {
    $(id).addEventListener('click',()=>{
      page+=step;draw();
      $('comparison').scrollIntoView({block:'start'});
      $('comparison').focus({preventScroll:true});
    });
  }
  $('save').addEventListener('click',save);
  $('comparison').tabIndex=-1;
  $('copies').removeAttribute('inert');
})();
