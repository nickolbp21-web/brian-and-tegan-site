const byId=id=>document.getElementById(id);
const field=byId('handle'), form=byId('entry'), error=byId('error'), done=byId('confirmed');
const submit=form.querySelector('.cta'), submitText=submit.firstChild;
const rules=byId('rules');
document.querySelectorAll('.showRules').forEach(button=>button.onclick=()=>rules.showModal());
byId('close').onclick=()=>rules.close();
const closed=()=>{
 document.body.hidden=true;
 document.body.replaceChildren();
 document.title='Brian and Tegan';
 window.location.replace('/');
};
document.addEventListener('giveawayClosed',closed);
if(Date.now()>=Date.parse('2027-01-01T05:00:00Z'))closed();
else {
 document.title='Win Tegan’s sticker sheet | Brian and Tegan';
 document.body.hidden=false;
}
const clearError=()=>{error.hidden=true;field.removeAttribute('aria-invalid')};
field.addEventListener('input',()=>{
 clearError();
 if(/^\s*@/.test(field.value))field.value=field.value.replace(/^\s*@/,'');
});
function showError(message,invalid=false){
 error.textContent=message;error.hidden=false;
 if(invalid){field.setAttribute('aria-invalid','true');field.focus()}
}
form.addEventListener('submit',async event=>{
 event.preventDefault();
 if(submit.disabled||form.hidden)return;
 const name=field.value.trim();
 const issue=!name?'Enter your TikTok username.':
  /@|:\/\//.test(name)?'Use just your TikTok username, such as tegan.fan.':
  !/^[a-zA-Z0-9_.]+$/.test(name)?'Use letters, numbers, underscores and periods only.':
  name.endsWith('.')?'Remove the period at the end of your username.':
  name.length>24?'Check your username. Use up to 24 characters.':'';
 if(issue){showError(issue,true);return}
 clearError();submit.disabled=true;field.readOnly=true;
 submitText.nodeValue='Saving entry… ';form.setAttribute('aria-busy','true');
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),14000);
 try{
  const res=await fetch('https://tegan-stickers-2026.nickolbp.workers.dev/entry',{
   method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',
   referrerPolicy:'no-referrer',redirect:'error',body:JSON.stringify({username:name}),signal:controller.signal
  });
  if(res.status===410){closed();return}
  if(res.status===429){showError('Please wait a minute, then try again.');return}
  if(res.status===400){showError('Check your TikTok username and try again.',true);return}
  if(!res.ok||(await res.json()).status!=='accepted')throw Error('unconfirmed');
  byId('entrant').textContent='@'+name;
  field.value='';form.hidden=true;
  done.hidden=false;done.focus({preventScroll:true});done.scrollIntoView({block:'nearest'});
 }catch{
  showError('We couldn’t confirm your entry. Please try again. Repeat entries count only once.');
 }finally{
  clearTimeout(timer);submit.disabled=false;field.readOnly=false;
  form.removeAttribute('aria-busy');submitText.nodeValue='Enter giveaway ';
 }
});
submit.disabled=false;
