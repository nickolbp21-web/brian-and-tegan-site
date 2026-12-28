'use strict';
(() => {
  const player=document.getElementById('demo');
  const links=[...document.querySelectorAll('#chapters a')];
  const message=document.getElementById('message');
  const stamp=t=>'0:'+String(t).padStart(2,'0');
  const frame=document.getElementById('screen');
  const controls=document.getElementById('bar');
  const play=document.getElementById('play');
  const seek=document.getElementById('seek');
  const elapsed=document.getElementById('elapsed');
  const full=document.getElementById('full');
  function display(){
    const t=Number.isFinite(player.currentTime)?player.currentTime:0;
    const txt=stamp(Math.floor(t))+' / 0:38';
    if(elapsed.textContent!==txt) elapsed.textContent=txt;
    seek.value=String(t);
    seek.setAttribute('aria-valuetext',stamp(Math.floor(t))+' of 0:38');
    play.textContent=player.ended?'Replay':player.paused?'Play':'Pause';
  }
  function current(){
    display();
    let active;
    for (const a of links) if (player.currentTime>=Number(a.dataset.time)) active=a;
    for (const a of links) {
      if (active===a) {
        if (!a.hasAttribute('aria-current')) a.setAttribute('aria-current','time');
      } else a.removeAttribute('aria-current');
    }
  }
  if (!player.canPlayType('video/mp4')) return;
  function unavailable(){
    message.textContent='Playback was interrupted. Use the video download or read the transcript.';
    fallback();
  }
  function fromAddress(){
    const s=new URL(location.href).searchParams.get('t');
    if (!s||!/^(0|[1-9][0-9]?)$/.test(s)||Number(s)>=38) return 0;
    return Number(s);
  }
  function restore(){
    const t=fromAddress();
    if (Math.abs(player.currentTime-t)>.05) player.currentTime=t;
    message.textContent=(t&&player.paused)?'Ready at '+stamp(t)+'. Press play to start here.':'';
    current();
  }
  for (const a of links) {
    const t=Number(a.dataset.time);
    a.href='?t='+t;
    a.addEventListener('click',event=>{
      if (event.metaKey||event.altKey||event.ctrlKey||event.shiftKey||event.button) return;
      event.preventDefault();
      if (location.href!==a.href) history.pushState(null,'',a.href);
      message.textContent='';
      player.currentTime=t;
      current();
      const r=frame.getBoundingClientRect();
      if (r.top < 0||r.bottom>innerHeight) frame.scrollIntoView({block:'center'});
      player.play().catch(e=>{
        if(e.name==='NotAllowedError') message.textContent='Ready at '+stamp(t)+'. Press play to start here.';
        else if(e.name!=='AbortError') unavailable();
      });
    });
  }
  function centerPlayer(){
    const r=frame.getBoundingClientRect();
    if(r.height<=innerHeight&&(r.top<0||r.bottom>innerHeight))frame.scrollIntoView({block:'center'});
  }
  function toggle(){
    if (!player.paused) {player.pause();return}
    centerPlayer();
    if (player.ended) player.currentTime=0;
    player.play().catch(e=>{if(e.name!=='AbortError') unavailable()});
  }
  function key(e){
    if ([' ', 'Enter','k','K'].includes(e.key)){
      e.preventDefault();
      if(!e.repeat) toggle();
    }else if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
      e.preventDefault();
      player.removeEventListener('loadedmetadata',restore);
      player.currentTime=e.key==='Home'?0:e.key==='End'?38:Math.min(38,Math.max(0,player.currentTime+(e.key==='ArrowRight'?5:-5)));
    }
  }
  function fallback(){
    player.controls=true;
    controls.hidden=true;
    player.removeAttribute('tabindex');
    player.removeEventListener('click',toggle);
    player.removeEventListener('keydown',key);
  }
  play.addEventListener('click',toggle);
  seek.addEventListener('input',()=>{
    player.removeEventListener('loadedmetadata',restore);
    player.currentTime=Number(seek.value);
    current();
  });
  if(!frame.requestFullscreen||!document.fullscreenEnabled) full.hidden=true;
  full.addEventListener('click',async()=>{
    try{
      if(document.fullscreenElement===frame) await document.exitFullscreen();
      else await frame.requestFullscreen();
    }catch{message.textContent='Full screen is unavailable here. You can open the video file directly.'}
  });
  document.addEventListener('fullscreenchange',()=>{
    const label=document.fullscreenElement===frame?'Exit full screen':'Full screen';
    full.title=label;
    full.setAttribute('aria-label',label);
  });
  player.addEventListener('click',toggle);
  player.addEventListener('keydown',key);
  player.tabIndex=0;
  player.controls=false;
  controls.hidden=false;
  for (const event of ['timeupdate','seeked','play','pause','ended']) player.addEventListener(event,current);
  player.addEventListener('playing',()=>{message.textContent=''});
  player.addEventListener('error',unavailable);
  window.addEventListener('popstate',()=>{
    if(location.hash!=='#transcript') restore();
  });
  if(player.error) unavailable();
  else if (player.readyState>=1) restore();
  else player.addEventListener('loadedmetadata',restore,{once:true});
})();
