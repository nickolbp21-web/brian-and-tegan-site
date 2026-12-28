(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const editors = () => Array.from($('cats').children);
  const pick = (box, key) => box.querySelector('[data-entry="'+key+'"]');
  const show = (id, message) => { $(id).textContent = message; };
  const localDay = () => {
    const d = new Date();
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const sightings = {
    here:'I saw {cat} during the visit.',
    brief:'I caught a quick glimpse of {cat}.',
    sound:'I heard {cat} but didn’t get a look.',
    out:'I didn’t see {cat} this visit.'
  };
  const meals = {
    ate:'I saw {cat} eat.',
    served:'I served food but didn’t see how much {cat} ate.',
    shared:'The bowl is shared, so I can’t tell how much {cat} ate.',
    none:'There was no meal scheduled.'
  };
  const fields = ['name','seen','meal','detail','next'];
  const sample = [
    {name:'Pip',seen:'here',meal:'ate',detail:'He brought the green mouse to the kitchen. Twice.'},
    {name:'Rue',seen:'out',meal:'shared',detail:'I heard a chirp behind the chair.',next:'I checked the spots we discussed. Is there another place I should look?'}
  ];
  let demo=false, dirty=false, ready='', revision=0;
  function append(record={}) {
    const box=$('one').content.firstElementChild.cloneNode(true);
    box.querySelector('legend').textContent='Cat '+(editors().length+1);
    if(editors().length)pick(box,'name').placeholder='Rue';
    for(const key of fields)pick(box,key).value=record[key]||'';
    $('cats').append(box);
    return box;
  }
  function sentence(text){
    return text&& !/[.!?…'”»’]$/.test(text) ? text+'.' : text;
  }
  function build() {
    const errors=[], paragraphs=[], names=new Set();
    const day=$('day').value;
    if(demo)paragraphs.push('Fictional example');
    if(!$('day').validity.valid||!day)errors.push('Select a date between 2000 and 2099.');
    else paragraphs.push([new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}),$('period').value].filter(Boolean).join(' · '));
    editors().forEach((box,index)=>{
      const c=Object.fromEntries(fields.map(k=>[k,pick(box,k).value.trim()]));
      const name=c.name||'Cat '+(index+1), id=name.toLowerCase().replace(/\s+/g,' ');
      const unclear=['sound','out'].includes(c.seen);
      box.querySelector('.next').hidden=!unclear;
      if(!c.name)errors.push('Give cat '+(index+1)+' a name.');
      else if(names.has(id))errors.push('Give each cat a distinct name.');
      if(c.name)names.add(id);
      if(!c.seen)errors.push('Choose a sighting for '+name+'.');
      if(unclear&&!c.next)errors.push('Add a follow-up for '+name+'.');
      if(unclear&&c.meal==='ate')errors.push('Seeing '+name+' eat conflicts with the sighting. Check both entries.');
      if(!c.name||!c.seen)return;
      const useName=s=>s.replace('{cat}',()=>name);
      const statements=c.seen==='here'&&c.meal==='ate'?[useName(meals.ate)]:[useName(sightings[c.seen]),c.meal?useName(meals[c.meal]):''];
      paragraphs.push([...statements,sentence(c.detail),unclear?sentence(c.next):''].filter(Boolean).join(' '));
    });
    if($('tasks').value.trim())paragraphs.push(sentence($('tasks').value.trim()));
    return {errors,text:paragraphs.join('\n\n')};
  }
  function refresh(){
    revision++;
    $('fallback').hidden=true;$('fallback').value='';show('status','');
    $('sampleNotice').hidden=$('fresh').hidden=!demo;
    show('toggle',editors().length===2?'Remove second cat':'Add a second cat');
    const {errors,text}=build();
    $('issues').replaceChildren(...errors.map(x=>{const li=document.createElement('li');li.textContent=x;return li;}));
    ready=errors.length?'':text;
    $('copy').disabled=$('print').disabled=!ready;
    show('note',text||'Your note will appear here.');
    show('state',!ready?'Draft':demo?'Example':'Review');
    show('paper',ready||'Complete the visit before printing.');
  }
  function reset(demonstrate=false) {
    if(dirty&&!window.confirm('Replace the current note? Copy it first if you want to keep it.'))return;
    $('cats').replaceChildren();demo=demonstrate;dirty=false;
    $('day').value=localDay();$('period').value=demo?'Evening':'';
    $('tasks').value=demo?'I refilled the water bowl and scooped the hall box.':'';
    if(demo)sample.forEach(append);else append();
    refresh();
  }
  $('editor').addEventListener('input',e=>{
    if(e.target===$('fallback'))return;
    if(e.target.matches('[data-entry="seen"]')&&!['out','sound'].includes(e.target.value))pick(e.target.closest('fieldset'),'next').value='';
    dirty=true;refresh();
  });
  $('toggle').addEventListener('click',()=>{
    const boxes=editors();
    if(boxes.length===1)pick(append(),'name').focus();
    else{
      if(fields.some(k=>pick(boxes[1],k).value.trim())&&!window.confirm('Remove the second cat and its observations?'))return;
      boxes[1].remove();
    }
    dirty=true;refresh();
  });
  $('sample').addEventListener('click',()=>{
    reset(true);
    if(demo)$(window.matchMedia('(max-width:54rem)').matches?'proof':'editor').scrollIntoView({block:'start'});
  });
  for(const k of ['real','clear','fresh'])$(k).addEventListener('click',()=>{
    reset();if(!demo&&!dirty){$('editor').scrollIntoView({block:'start'});pick(editors()[0],'name').focus({preventScroll:true});}
  });
  $('copy').addEventListener('click',async()=>{
    refresh();if(!ready)return;
    const version=revision;
    try{
      await navigator.clipboard.writeText(ready);
      if(version===revision)show('status','Copied. Review it before sending.');
    }catch{
      if(version!==revision)return;
      $('fallback').value=ready;$('fallback').hidden=false;$('fallback').select();
      show('status','Select and copy this message.');
    }
  });
  $('print').addEventListener('click',()=>{refresh();if(ready)window.print()});
  window.addEventListener('beforeprint',refresh);
  window.addEventListener('pageshow',refresh);
  reset();$('editor').hidden=false;$('editor').removeAttribute('inert');$('sample').hidden=false;$('sample').removeAttribute('inert');
})();
