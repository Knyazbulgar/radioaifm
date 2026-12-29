/* AIFM campaign attribution. No names, IP addresses or fingerprinting. */
(() => {
 'use strict';
 const audio=document.getElementById('radioAudio');if(!audio)return;
 const endpoint='https://aifm-listening.pesnibulgara.workers.dev/collect';
 const q=new URLSearchParams(location.search),valid=/^[a-zA-Z0-9_-]{1,80}$/;
 const clean=(v,f)=>valid.test(v||'')?v:f;
 const now=()=>Date.now(),uuid=()=>crypto.randomUUID();
 const test=clean(q.get('aifm_test'),'');
 const prefix=test?'aifm_test_'+test+'_':'aifm_analytics_';
 let persistent=true;
 const get=k=>{try{return JSON.parse(localStorage.getItem(prefix+k));}catch{persistent=false;return null;}};
 const set=(k,v)=>{try{localStorage.setItem(prefix+k,JSON.stringify(v));}catch{persistent=false;}};
 let visitor=get('visitor');if(typeof visitor!=='string'){visitor=uuid();set('visitor',visitor);}
 let attribution=get('attribution');
 const incoming=q.has('utm_source')&&q.has('utm_campaign');
 if(incoming){attribution={source:clean(q.get('utm_source'),'unknown'),campaign:clean(q.get('utm_campaign'),'unknown'),content:clean(q.get('utm_content'),'main'),at:now()};set('attribution',attribution);}
 if(!attribution||now()-attribution.at>7*86400000)attribution={source:'direct',campaign:'none',content:'main',at:now()};
 const signature=[attribution.source,attribution.campaign,attribution.content].join('/');
 let session=get('session');
 if(!session||now()-session.last>30*60000||session.signature!==signature)session={id:uuid(),last:now(),signature,started:false,minute:false,seconds:0};
 session.last=now();set('session',session);
 const state={visit:0,play_start:0,listen_60:0,seconds:session.seconds||0};
 let panel;
 function display(){if(!test)return;if(!panel){panel=document.createElement('div');panel.id='aifm-tracking-test';panel.style.cssText='position:fixed;bottom:8px;left:8px;z-index:9999;padding:10px;background:#fff;color:#111;font:13px Arial;max-width:95vw';document.body.appendChild(panel);}panel.textContent=`Проверка аналитики (${test}): переход ${state.visit}; запуск ${state.play_start}; 60 секунд ${state.listen_60}; воспроизведено ${Math.floor(state.seconds)} с. ${persistent?'':'Постоянное хранение недоступно.'} Тест исключён из рабочих отчётов.`;}
 let queue=Promise.resolve();
 function send(event,extra={}){
  const body=JSON.stringify({visitor,visit:session.id,event,source:attribution.source,campaign:attribution.campaign,content:attribution.content,attribution:incoming?'tagged':'revisit',seconds:Math.floor(state.seconds),test,...extra});
  queue=queue.then(async()=>{
  for(let attempt=0;attempt<2;attempt++){try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true});if(r.ok){state[event]=1;display();return;}if(r.status===409&&event!=='visit'&&attempt===0){const repair=async event=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...JSON.parse(body),event}),keepalive:true});await repair('visit');if(event!=='play_start')await repair('play_start');continue;}if(r.status<500)return;}catch{}}
 });return queue;}
 display();send('visit');
 const surface=location.pathname?.startsWith('/app/')?'app':'site';
 let stream=uuid();
 const dateAt=t=>new Date(t+10800000).toISOString().slice(0,10);
 let date=dateAt(now()),elapsed=0,sent=0,wall=now(),position=audio.currentTime;
 let running=false,audible=false;
 function ga(name){
  if(!test&&typeof window!=='undefined'&&typeof window.gtag==='function')
   window.gtag('event',name,{player_surface:surface});
 }
 function flush(){
  const n=Math.floor(elapsed);
  if(n<=sent)return;
  sent=n;
  send('progress',{stream,date,elapsed:n,surface});
 }
 function accumulate(amount){
  elapsed+=amount;
  const previous=state.seconds;
  state.seconds+=amount;
  session.seconds=state.seconds;
  session.last=now();
  if(Math.floor(elapsed)>=sent+30||(!sent&&elapsed>=1))flush();
  for(const minutes of [1,5,15,30,60]){
   if(previous<minutes*60&&state.seconds>=minutes*60){
    flush();ga('radio_listen_'+minutes+'m');
   }
  }
  if(state.seconds>=60&&!session.minute){session.minute=true;send('listen_60');}
  set('session',session);display();
 }
 function tick(){
  const t=now(),current=audio.currentTime,delta=current-position;
  const next=dateAt(t);
  const ok=running&&audible&&!audio.seeking&&delta>0&&delta<=(t-wall)/1000+0.75;
  let amount=ok?Math.min(delta,(t-wall)/1000+0.05):0;
  if(date!==next){
   const after=Math.max(0,(t-Date.parse(next+'T00:00:00+03:00'))/1000);
   if(amount>after)accumulate(amount-after);
   flush();date=next;elapsed=sent=0;amount=Math.min(after,amount);
  }
  if(amount>0)accumulate(amount);
  wall=t;position=current;
  audible=running&&!audio.paused&&!audio.ended&&!audio.muted&&audio.volume>0&&audio.readyState>=3;
 }
 function start(){
  if(!running){
   if(now()-session.last>1800000){
    session={id:uuid(),signature,last:now(),seconds:0,started:false,minute:false};
    stream=uuid();elapsed=sent=state.seconds=0;send("visit");
   }
   running=true;wall=now();position=audio.currentTime;
   if(!session.started){session.started=true;set('session',session);}
   send('play_start');ga('radio_play');
  }
  tick();
 }
 audio.addEventListener('playing',start);
 audio.addEventListener('volumechange',()=>{tick();flush();});
 for(const event of ['pause','waiting','ended','error','emptied','seeking']){
  audio.addEventListener(event,()=>{
   tick();flush();
   if(event==='pause'&&running)ga('radio_pause');
   if(event!=="waiting"){running=false;}
   audible=false;
  });
 }
 if(typeof window!=='undefined'){
  window.addEventListener('pagehide',()=>{tick();flush();});
  document.addEventListener('visibilitychange',()=>{tick();flush();});
 }
 audio.addEventListener('timeupdate',()=>{if(now()-wall>=1000)tick();});
 if(!audio.paused&&audio.readyState>=3)start();
 setInterval(tick,1000);
})();
