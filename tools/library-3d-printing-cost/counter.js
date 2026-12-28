'use strict';
(()=>{
  const {rules,examples,amount,decimal,quote,threshold,address,decode}=FeeSheet;
  const $=id=>document.getElementById(id);
  const page=document.querySelector('link[rel=canonical]').href;
  const names={burton:'Burton',greene:'Spark Place · PLA or PETG',greeneFlex:'Spark Place · TPU',tusc:'Tuscarawas County',ofallon:'O’Fallon',tameside:'Tameside'};
  const ref=[...document.querySelectorAll('.sources a')].map(e=>e.href);
  const source={greene:ref[0],greeneFlex:ref[0],burton:ref[1],tusc:ref[2],ofallon:ref[3],tameside:ref[4]};
  const policies={
    burton:'The example assumes one minimum per bill. Ask staff which pieces count as separate jobs.',
    greene:'PLA or PETG. The posted price gives a rate per gram. This estimate uses the weight as entered.',
    greeneFlex:'TPU only. This example uses 25¢ per gram and the weight as entered.',
    tusc:'The price sheet gives an hourly rate and a minimum. This estimate prorates by the minute. Check partial hours with staff.',
    ofallon:'The fixed charge applies to each print. Confirm how the library counts parts on a shared plate.',
    tameside:'Use metres of PLA, not grams. The next hour is charged as soon as it begins.',
    custom:'Check these settings against the posted rates. Tax, free allowances and extra work are excluded.'
  };
  const out=(id,s)=>{$(id).textContent=s};
  const show=(id,yes)=>{$(id).hidden=!yes};
  const cc=()=> $('cc').value;
  const write=(id,s)=>{$(id).value=s};
  const symbols={USD:'$',CAD:'CA$',EUR:'€',GBP:'£',AUD:'A$',NZD:'NZ$',INR:'₹',ZAR:'R',SGD:'S$',PHP:'₱',MXN:'MX$'};
  const money=n=>symbols[cc()]+decimal(n,2,false);
  const showRate=p=>p%100===0?money(p/100):symbols[cc()]+decimal(p,4);
  const duration=m=>m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'');
  const number=s=>Number(s);
  const jobIds=['measure','count','hours','mins'];
  let mode='burton',example='burton',frame=false,shared=null;
  const errorList=[];
  function read(id,d,max,msg){
    const node=$(id);
    const value=amount(node.value,d,max);
    if(value===null)warn(id,msg);
    return value;
  }
  function warn(id,text){
    const el=$(id);
    el.setAttribute('aria-invalid','true');
    el.setAttribute('aria-describedby','err');
    errorList.push([id,text]);
  }
  function getRate(){
    return [cc(),$('unit').value,read('per',4,1000000,'Enter a material price from 0 to 100 with up to four decimal places.'),number($('whole').value),
      read('hourly',2,999999,'Enter an hourly price from 0 to 9999.99.'),number($('step').value),
      read('base',2,999999,'Enter a flat fee from 0 to 9999.99.'),read('floor',2,999999,'Enter a minimum from 0 to 9999.99.')];
  }
  function description([,unit,per,whole,hour,step,base,floor]){
    const parts=[];
    if(per)parts.push(showRate(per)+' per '+unit+(whole?' rounded up to a whole '+(unit==='m'?'metre':'gram'):''));
    if(hour)parts.push(money(hour)+' per hour'+(step?' rounded up to '+step+' min':' by the minute'));
    if(base)parts.push(money(base)+' per job');
    if(floor)parts.push(money(floor)+' minimum');
    return parts.length?parts.join(' · '):'No charge entered';
  }
  function exportsFor(r){
    if(frame){
      $('open').href=page+address(r);
      return;
    }
    out('copyStatus','');
    const link=r?page+address(r):'';
    const embed=r?'<div style="container-type:inline-size"><iframe src="'+page+address(r,true).replace('&','&amp;')+'" title="3D printing fee estimate" width="100%" height="940" style="border:0;height:clamp(540px,calc(1320px - 87cqw),940px)" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe></div>':'';
    write('frameOut',embed); write('linkOut',link);
    $('copyLink').disabled=$('copyFrame').disabled=!r;
    if(!r)out('copyStatus','Correct the rates before copying.');
  }
  function invalid(){
    out('sum','—');out('jump','See estimate ↓');out('under','Enter one job to see the estimate.');
    show('calc',false);$('print').disabled=true;
    const [id,text]=errorList[0];
    const cleared=errorList.every(([key])=>key!=='count'&&jobIds.includes(key)&& !$(key).value.trim());
    if(cleared){
      for(const [key] of errorList)clearWarning($(key));
    }
    show('err',!cleared);out('err',cleared?'':text+(id==='per'||id==='measure'||id==='hourly'||id==='base'||id==='floor'?' Use a decimal point, without commas.':''));
  }
  function clearWarning(el){
    el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
  }
  function draw(){
    errorList.length=0;
    document.querySelectorAll('[aria-invalid]').forEach(clearWarning);
    const rate=getRate();
    const [currency,unit,per,whole,hour,step,base,floor]=rate;
    show('source',mode!=='custom');
    if(source[mode])$('source').href=source[mode];else $('source').removeAttribute('href');
    document.querySelectorAll('.unit').forEach(el=>el.textContent=unit);
    out('stamp',currency);
    out('policyNote',policies[mode]);
    const label=errorList.length?'Check the rates below.':description(rate);
    out('postedRate',currency+' · '+label);
    out('rateLine',label);
    exportsFor(errorList.length?null:rate);
    if(errorList.length){invalid();return}
    show('matLabel',per!==0);
    show('timing',hour!==0);
    const q=per?read('measure',2,1000000,'Use 0 to 10000 '+unit+' with up to two decimal places.'):0;
    const n=read('count',0,99,'Enter 1 to 99 identical jobs.');
    if(n===0)warn('count','Enter at least one job.');
    const noTime=hour&&!$('hours').value.trim()&&!$('mins').value.trim();
    const h=hour&&$('hours').value.trim()?read('hours',0,999,'Use 0 to 999 whole hours.'):0;
    const remaining=hour&&$('mins').value.trim()?read('mins',0,59,'Use 0 to 59 whole minutes.'):0;
    if(noTime)warn('hours','Enter the hours or minutes.');
    const time=h*60+remaining;
    if(errorList.length){invalid();return}
    if((per||hour)&&q===0&&time===0){
      warn(per?'measure':'mins','Enter a positive job size.');
      invalid();return;
    }
    show('err',false);out('err','');show('calc',true);$('print').disabled=false;
    const {single:s,total,diff,allInOne}=quote(rate,q,time,n);
    out('sum',money(total));out('jump','Total '+money(total)+' ↓');$('sum').classList.toggle('long',money(total).length>9);
    out('under',n===1?'One bill':n+' identical bills at '+money(s.cost)+' each');
    show('line-weight',per>0);show('line-time',hour>0);show('line-flat',base>0);show('line-min',s.floor>0);
    const weight=x=>decimal(x)+' '+unit;
    out('weight-label',(q!==s.material?decimal(q)+' → ':'')+weight(s.material)+' × '+showRate(per));
    out('weight-value',money(s.stock));
    out('time-label',(time!==s.time?duration(time)+' → ':'')+duration(s.time)+' at '+money(hour)+'/h');
    out('time-value',money(s.runtime));
    out('flat-value',money(base));
    out('min-label','To reach '+money(floor)+' minimum');
    out('min-value',money(s.floor));
    out('each-value',money(s.cost));
    show('split',n>1);
    const totals=[per?weight(q*n):'',hour?duration(time*n):''].filter(Boolean).join(' and ');
    let compare='One bill'+(totals?' for '+totals:'')+' would cost '+money(allInOne.cost)+'. ';
    if(diff>0)compare+='That’s '+money(diff)+' less, if staff allow it.';
    else if(diff<0)compare+='That’s '+money(-diff)+' more after rounding.';
    else compare+='Same price either way.';
    out('split',compare);
    const nextW=per?threshold(rate,q,time,'material'):null;
    const nextT=hour?threshold(rate,q,time,'time'):null;
    show('jumps',!!(nextW||nextT));show('weight-up',!!nextW);show('time-up',!!nextT);
    if(nextW)out('weight-up',weight(nextW[0])+' raises one bill to '+money(nextW[1])+'.');
    if(nextT)out('time-up',duration(nextT[0])+' raises one bill to '+money(nextT[1])+'.');
    out('printRate',(names[mode]||'Custom rates')+' · '+label+'. Estimate before tax. Verify current fees and billing rules with staff.'+(source[mode]?'\nPosted rates checked December 28, 2026.\n'+source[mode]:''));
  }

  function loadJob(job){
    write('measure',job?decimal(job[0]):'');
    write('hours',job?Math.floor(job[1]/60):'');
    write('mins',job?job[1]%60:'');
    write('count',job?job[2]:1);
  }
  function prepare(name,rate,job){
    mode=name;example=name;
    write('preset',name);
    const [currency,unit,per,whole,hour,step,base,floor]=rate;
    write('cc',currency);write('unit',unit);write('whole',whole);write('step',step);
    write('per',decimal(per,4));write('hourly',decimal(hour,2,false));
    write('base',decimal(base,2,false));write('floor',decimal(floor,2,false));
    loadJob(job);$('settings').open=false;
    out('reset',name==='custom'?'Restore shared rates':'Restore example');
    draw();
  }
  function init(){
    let s=location.hash;
    show('badLink',false);
    if(s.startsWith('#rates')){
      shared=decode(s);
      if(!shared){show('badLink',true);show('estimate',false);return}
      frame=shared.frame;
    }else{
      shared=null;
      frame=false;
    }
    document.body.classList.toggle('embed',frame);
    show('estimate',true);
    if(shared)prepare('custom',shared.rate,null);
    else prepare('burton',rules.burton,examples.burton);
    if(s==='#share')openShare();
  }
  function openShare(){
    const box=$('share');box.open=true;
    box.scrollIntoView({block:'start'});box.querySelector('summary').focus({preventScroll:true});
  }
  function makeCustom(){mode='custom';write('preset',mode)}
  $('preset').addEventListener('change',()=>{
    const id=$('preset').value;
    if(id==='custom'){makeCustom();$('settings').open=true;draw()}
    else prepare(id,rules[id],examples[id]);
  });
  $('settings').addEventListener('input',event=>{
    if(event.target.id==='unit'){
      write('measure','');write('per','');
    }
    makeCustom();draw();
  });
  $('settings').addEventListener('toggle',()=>{
    if(!$('settings').open&&errorList.some(([key])=>!jobIds.includes(key))) {
      $('settings').open=true;
      $(errorList[0][0]).focus();
    }
  });
  for(const id of jobIds)$(id).addEventListener('input',draw);
  $('reset').addEventListener('click',()=>{
    if(example==='custom')prepare('custom',shared.rate,null);
    else prepare(example,rules[example],examples[example]);
  });
  $('clear').addEventListener('click',()=>{
    loadJob(null);draw();
    $(!$('matLabel').hidden?'measure':!$('timing').hidden?'hours':'count').focus();
  });
  $('jump').addEventListener('click',event=>{
    event.preventDefault();
    if(errorList.length){$(errorList[0][0]).focus();return}
    $('ticket').focus({preventScroll:true});$('ticket').scrollIntoView({block:'start'});
  });
  $('print').addEventListener('click',()=>window.print());
  for(const [key,btn] of [['linkOut','copyLink'],['frameOut','copyFrame']]){
    $(btn).addEventListener('click',async()=>{
      const node=$(key);
      if(!node.value)return;
      try{
        await navigator.clipboard.writeText(node.value);
        out('copyStatus',key==='linkOut'?'Link copied.':'Embed code copied.');
      }catch{
        node.focus();node.select();
        out('copyStatus','Selected. Use your device’s Copy command.');
      }
    });
  }
  document.querySelector('header a[href="#share"]').addEventListener('click',event=>{
    if(event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
    event.preventDefault();openShare();
  });
  window.addEventListener('hashchange',ev=>{
    const was=new URL(ev.oldURL).hash;
    if(location.hash.startsWith('#rates')||was.startsWith('#rates')&&location.hash==='')init();
    else if(location.hash==='#share')openShare();
  });
  init();
})();
