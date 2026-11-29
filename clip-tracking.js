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
 function send(event){queue=queue.then(async()=>{
  const body=JSON.stringify({visitor,visit:session.id,event,source:attribution.source,campaign:attribution.campaign,content:attribution.content,attribution:incoming?'tagged':'revisit',seconds:Math.floor(state.seconds),test});
  for(let attempt=0;attempt<2;attempt++){try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true});if(r.ok){state[event]=1;display();return;}if(r.status<500)return;}catch{}}
 });return queue;}
 display();send('visit');
 let lastTime=null,announced=session.started;
 audio.addEventListener('playing',()=>{lastTime=audio.currentTime;if(!announced){announced=true;session.started=true;set('session',session);send('play_start');}});
 for(const event of ['pause','waiting','stalled','ended','error','emptied'])audio.addEventListener(event,()=>{lastTime=null;});
 setInterval(()=>{
  const current=audio.currentTime;
  if(lastTime!==null&&!audio.paused&&!audio.ended&&audio.readyState>=3&&!audio.muted&&audio.volume>0){const delta=current-lastTime;if(delta>0&&delta<=2.5)state.seconds+=delta;}
  lastTime=(!audio.paused&&!audio.ended&&audio.readyState>=3)?current:null;
  session.seconds=state.seconds;session.last=now();
  if(state.seconds>=60&&!session.minute){session.minute=true;send('listen_60');}
  set('session',session);display();
 },1000);
})();
