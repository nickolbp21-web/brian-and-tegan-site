'use strict';
const get=id=>document.getElementById(id);
const show=(id,text)=>get(id).textContent=text;
const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const mass=n=>fmt.format(n/1000)+' g', cash=n=>usd.format(n/100);
const clockTime=n=>n<60?n+'m':fmt.format(Math.floor(n/60))+'h '+(n%60)+'m';
function label(p){return [p.na?fmt.format(p.na)+' × A':'',p.nb?fmt.format(p.nb)+' × B':''].filter(Boolean).join(' + ')}
const inputs=[...document.querySelectorAll('input')], numeric=inputs.filter(e=>e.type==='number');
let resultText='',version=0;
function setRow(key,plan,pricing=false){
  const tr=get(key);
  tr.replaceChildren();
  const values=[label(plan),fmt.format(plan.extra),clockTime(plan.min),cash(pricing?plan.run:plan.cents)];
  values.forEach((v,i)=>{const el=document.createElement(i?'td':'th');if(!i)el.scope='row';el.textContent=v;tr.append(el)});
}
function paintRun(all,order,machine,setup,labor){
  const {best,onlyA,onlyB,fastest,lightest}=all;
  const {na,nb,mg,min,extra,work,workCost,machineCost,cents,run}=best;
  const plates=na+nb;
  const per=run&&run*2<order?'Under $0.01':cash(Math.floor((2*run+order)/(2*order)));
  const rateText=cash(machine)+'/printer hour · '+cash(labor)+'/labor hour';
  show('wear',cash(machineCost));
  show('minutesDue','Setup · '+fmt.format(plates)+' × '+fmt.format(setup)+' min');
  show('workCost',cash(workCost));show('runCost',cash(run));
  const partsText=per+' per ordered piece on average. '+(extra?'Includes the cost of '+fmt.format(extra)+' spare'+(extra===1?'':'s')+'. ':'')+'Before fees, packing and profit.';
  show('perPart',partsText);
  const others=[];
  for(const [id,p] of [['onlyA',onlyA],['onlyB',onlyB],['altFast',fastest],['altLight',lightest]]){
    if((p.na===na&&p.nb===nb)||others.some(q=>q.na===p.na&&q.nb===p.nb)){get(id).hidden=true;continue}
    get(id).hidden=false;setRow(id,p,true);others.push(p);
  }
  const cheap=[lightest,fastest,...others].find(p=>p.na!==na||p.nb!==nb);
  const saved=cheap.run-run;
  const note=saved===0?'Same cost as '+label(cheap)+'. The tie rules below pick this plan.':
    'Saves '+cash(saved)+' compared with '+label(cheap)+'. '+(cheap.min>min?'Uses '+clockTime(cheap.min-min)+' less printer time.':cheap.min<min?'Allow '+clockTime(min-cheap.min)+' more printer time.':'Printer time stays the same.');
  show('explain',note);
  show('quoteHead','Quoting '+fmt.format(order)+(order===1?' piece?':' pieces?'));
  const valid=mg<=1000000000&&Math.floor(min/60)<=100000&&work<=1000000;
  show('handoff',valid?
    'Use '+fmt.format(order)+' for the quantity, '+mass(mg)+' for the whole job, '+clockTime(min)+' for the printer and '+fmt.format(work)+' min for setup. Add any finishing and packing time. Include power only once.' :
    'These totals exceed a single quote’s input limits. Split the order into smaller jobs first.');
  get('priceOffer').hidden=false;get('sampleOffer').hidden=true;
  return [rateText,'Material '+cash(cents)+' · Printer '+cash(machineCost)+' · Setup '+fmt.format(plates)+' × '+fmt.format(setup)+' min = '+cash(workCost),
    'Run cost '+cash(run)+' · '+partsText,note,'Internal estimate in USD. Excludes other work, fees, tax and profit.'].join('\n');
}
const jobRates=[get('setup'),get('labor'),get('machine')];
function refresh(){
  const goal=document.querySelector('[name="goal"]:checked').value,pricing=goal==='run';
  get('rates').hidden=!pricing;get('invoice').hidden=!pricing;
  get('priceOffer').hidden=true;get('sampleOffer').hidden=false;
  for(const el of jobRates)el.disabled=!pricing;
  for(const b of document.querySelectorAll('[data-setup]'))b.setAttribute('aria-pressed',String(get('setup').valueAsNumber===Number(b.dataset.setup)));
  for(const id of ['onlyA','onlyB','altFast','altLight'])get(id).hidden=id.startsWith('alt');
  show('resultCost',pricing?'Run cost':'Material');
  version++;resultText='';get('fallback').value='';get('fallback').hidden=true;show('status','');
  numeric.forEach(e=>e.setAttribute('aria-invalid',String(!e.disabled&&!e.validity.valid)));
  const bad=numeric.find(el=>!el.disabled&&!el.validity.valid);
  if(bad){
    let name=bad.getAttribute('aria-label')||bad.closest('label').textContent.trim();
    const precision=bad.step==='1'?'a whole number':(bad.step==='0.01'?'up to two decimal places':'up to three decimal places');
    show('error',name+' needs a value between '+bad.min+' and '+bad.max+'. Use '+precision+'.');
    get('error').hidden=false;get('out').hidden=true;
    show('resultTitle','Run plan');
    return;
  }
  get('error').hidden=true;get('out').hidden=false;
  const val=id=>get(id).valueAsNumber;
  const plate=k=>({parts:val(k+'Parts'),mg:Math.round(val(k+'G')*1000),min:val(k+'Min')});
  const a=plate('a'),b=plate('b'),order=val('order'),price=Math.round(val('price')*100);
  const machine=Math.round(val('machine')*100),labor=Math.round(val('labor')*100),setup=val('setup');
  const all=comparePlates({a,b,order,price,goal,machine,labor,setup});
  const {best,onlyA,onlyB}=all;
  const {na,nb,extra,mg,min,cents}=best;
  const count=fmt.format(order)+' needed · '+fmt.format(order+extra)+' made · '+fmt.format(extra)+' extra';
  show('chosen',label(best));show('count',count);
  const aWeight=na*a.mg,bWeight=nb*b.mg;
  get('barA').style.flexGrow=String(aWeight/mg);get('barB').style.flexGrow=String(bWeight/mg);
  show('aa','A · '+mass(aWeight));show('bb','B · '+mass(bWeight));
  show('grams',mass(mg));show('time',clockTime(min));show('cost',cash(cents));
  let message;
  if(pricing){
    message=paintRun(all,order,machine,setup,labor);
    show('resultTitle','Run plan · Lowest cost');
  }else{
    const single=onlyA[goal]<=onlyB[goal]?onlyA:onlyB;
    const gain=single[goal]-best[goal];
    const difference=goal==='mg'?mass(gain):clockTime(gain);
    const name=single.na?'A':'B';
    message=gain>0?'This mix saves '+difference+' compared with running '+(name==='A'?single.na:single.nb)+' copies of plate '+name+'.':
      (na&&nb?'A mix gives the same '+(goal==='mg'?'weight':'time')+' as the best single layout.':'A single layout fills the order. No plate mix improves on this '+(goal==='mg'?'weight.':'time.'));
    show('resultTitle','Run plan');
    show('explain',message);setRow('onlyA',onlyA);setRow('onlyB',onlyB);
  }
  resultText=[(pricing?'Lowest cost':goal==='mg'?'Least filament':'Shortest time')+' • '+label(best),count,
    'Plate A — '+a.parts+' pieces, '+mass(a.mg)+', '+clockTime(a.min),
    'Plate B — '+b.parts+' pieces, '+mass(b.mg)+', '+clockTime(b.min),
    mass(mg)+' at '+cash(price)+'/kg = '+cash(cents)+' material only. '+clockTime(min)+' print time on one machine.',message].join('\n');
}
for(const el of inputs)el.addEventListener('input',refresh);
function reset(nine=false){
  for(const el of inputs){
    if(el.type==='radio')el.checked=nine?el.value==='run':el.defaultChecked;
    else el.value=el.defaultValue;
  }
  if(nine)get('order').value='9';
  refresh();
}
function goTo(el){
  el.focus({preventScroll:true});
  el.scrollIntoView({block:'start'});
}
for(const id of ['seePlan','backToJob','loadNine','againNine'])get(id).hidden=false;
get('example').addEventListener('click',()=>reset());
for(const id of ['loadNine','againNine'])get(id).addEventListener('click',()=>{
  reset(true);
  const rates=get('rates');
  rates.focus({preventScroll:true});
  (window.matchMedia('(max-width: 880px)').matches?rates:get('job')).scrollIntoView({block:'start'});
});
for(const b of document.querySelectorAll('[data-setup]'))b.addEventListener('click',()=>{
  get('setup').value=b.dataset.setup;refresh();
});
get('seePlan').addEventListener('click',()=>goTo(get('plan')));
get('backToJob').addEventListener('click',()=>{
  const el=numeric.find(e=>!e.disabled&&!e.validity.valid);
  if(el)goTo(el);
  else goTo(get('job'));
});
get('copy').addEventListener('click',async()=>{
  if(!resultText)return;
  const rev=version;
  try{await navigator.clipboard.writeText(resultText);if(rev===version)show('status','Run plan copied.')}
  catch{if(rev!==version)return;get('fallback').hidden=false;get('fallback').value=resultText;get('fallback').select();show('status','Select the text below and copy it.')}
});
get('print').addEventListener('click',()=>{if(resultText)window.print()});
refresh();
