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
function setRow(key,plan){
  const tr=get(key);
  tr.replaceChildren();
  const values=[label(plan),fmt.format(plan.extra),clockTime(plan.min),cash(plan.cents)];
  values.forEach((v,i)=>{const el=document.createElement(i?'td':'th');if(!i)el.scope='row';el.textContent=v;tr.append(el)});
}
function refresh(){
  version++;resultText='';get('fallback').value='';get('fallback').hidden=true;show('status','');
  numeric.forEach(e=>e.setAttribute('aria-invalid',String(!e.validity.valid)));
  const bad=numeric.find(el=>!el.validity.valid);
  if(bad){
    let name=bad.getAttribute('aria-label')||bad.closest('label').textContent.trim();
    const precision=bad.step==='1'?'a whole number':(bad.step==='0.01'?'up to two decimal places':'up to three decimal places');
    show('error',name+' needs a value between '+bad.min+' and '+bad.max+'. Use '+precision+'.');
    get('error').hidden=false;get('out').hidden=true;return;
  }
  get('error').hidden=true;get('out').hidden=false;
  const val=id=>get(id).valueAsNumber;
  const plate=k=>({parts:val(k+'Parts'),mg:Math.round(val(k+'G')*1000),min:val(k+'Min')});
  const a=plate('a'),b=plate('b'),order=val('order'),price=Math.round(val('price')*100),goal=document.querySelector('[name="goal"]:checked').value;
  const {best,onlyA,onlyB}=comparePlates({a,b,order,price,goal});
  const {na,nb,extra,mg,min,cents}=best;
  const count=fmt.format(order)+' needed · '+fmt.format(order+extra)+' made · '+fmt.format(extra)+' extra';
  show('chosen',label(best));show('count',count);
  const aWeight=na*a.mg,bWeight=nb*b.mg;
  get('barA').style.flexGrow=String(aWeight/mg);get('barB').style.flexGrow=String(bWeight/mg);
  show('aa','A · '+mass(aWeight));show('bb','B · '+mass(bWeight));
  show('grams',mass(mg));show('time',clockTime(min));show('cost',cash(cents));
  const single=onlyA[goal]<=onlyB[goal]?onlyA:onlyB;
  const gain=single[goal]-best[goal];
  const difference=goal==='mg'?mass(gain):clockTime(gain);
  const name=single.na?'A':'B';
  const note=gain>0?'This mix saves '+difference+' compared with running '+(name==='A'?single.na:single.nb)+' copies of plate '+name+'.':
    (na&&nb?'A mix gives the same '+(goal==='mg'?'weight':'time')+' as the best single layout.':'A single layout fills the order. No plate mix improves on this '+(goal==='mg'?'weight.':'time.'));
  show('explain',note);setRow('onlyA',onlyA);setRow('onlyB',onlyB);
  resultText=[(goal==='mg'?'Least filament':'Shortest time')+' • '+label(best),count,
    'Plate A — '+a.parts+' pieces, '+mass(a.mg)+', '+clockTime(a.min),
    'Plate B — '+b.parts+' pieces, '+mass(b.mg)+', '+clockTime(b.min),
    mass(mg)+' at '+cash(price)+'/kg = '+cash(cents)+' material only. '+clockTime(min)+' print time on one machine.',note].join('\n');
}
for(const el of inputs)el.addEventListener('input',refresh);
get('example').addEventListener('click',()=>{for(const el of inputs){if(el.type==='radio')el.checked=el.defaultChecked;else el.value=el.defaultValue}refresh()});
get('copy').addEventListener('click',async()=>{
  if(!resultText)return;
  const rev=version;
  try{await navigator.clipboard.writeText(resultText);if(rev===version)show('status','Run plan copied.')}
  catch{if(rev!==version)return;get('fallback').hidden=false;get('fallback').value=resultText;get('fallback').select();show('status','Select the text below and copy it.')}
});
get('print').addEventListener('click',()=>{if(resultText)window.print()});
refresh();
