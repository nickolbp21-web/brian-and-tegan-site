(()=>{
 const end=Date.parse('2027-01-01T05:00:00Z');
 let timer;
 function refresh(){
  clearTimeout(timer);
  const left=end-Date.now(),banner=document.getElementById('sticker-invite');
  if(banner){
   banner.hidden=left<=0;
   if(left<=0)banner.remove();
  }
  if(left<=0)document.dispatchEvent(new Event('giveawayClosed'));
  else timer=setTimeout(refresh,Math.min(2147483647,left));
 }
 refresh();window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
})();
