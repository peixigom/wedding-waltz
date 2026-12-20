(function(){'use strict';
// A little waltz for two — driven by real HTML5 <audio> (bypasses iOS mute switch!)
// with WeixinJSBridgeReady unlock and Web Audio fallback.
function paperWaltz(button) {
  const audio=document.getElementById('bgm');
  let ctx, bus, timer, next, n=0, running=false, wanted=false, chosen=false, useFallback=false;
  const beat=60/112;
  const bars=[
    [50,57,62,66,69, [74,0,78,81,83,81]], [45,57,61,64,69,[76,0,0,73,74,76]],
    [47,54,59,62,66, [78,0,74,0,71,73]], [42,54,57,61,64,[69,0,0,0,66,69]],
    [43,55,59,62,66, [71,0,74,78,79,78]], [50,57,62,66,69,[76,74,0,0,69,66]],
    [40,52,55,59,62, [67,0,71,74,76,74]], [45,52,57,61,67,[73,0,0,0,69,73]],
    [50,57,62,66,69, [74,0,78,81,86,85]], [49,57,61,64,69,[83,81,76,0,73,76]],
    [47,54,59,62,66, [78,0,81,78,74,71]], [42,54,57,61,64,[73,0,0,69,0,0]],
    [43,55,59,62,66, [71,0,74,0,79,78]], [50,54,57,62,66,[76,74,0,69,66,69]],
    [45,52,55,61,64, [71,0,73,0,76,0]], [38,50,57,62,66,[74,0,0,0,0,0]]
  ];
  function show(){
    button.classList.toggle('playing',running);
    button.setAttribute('aria-pressed',String(running));
    button.setAttribute('aria-label',running?'暂停音乐':'播放音乐');
  }
  function tone(midi,time,vol,decay,mode) {
    if(!ctx||!bus)return;
    const f=440*2**((midi-69)/12);
    const partials=mode==='bell'?[[1,1,1],[2.003,.23,.5],[3.995,.077,.32]]:[[1,1,1],[2,.13,.5]];
    for(const [multiple,level,tail] of partials){
      const source=ctx.createOscillator(),gain=ctx.createGain(),end=time+decay*tail;
      source.frequency.value=f*multiple;
      gain.gain.setValueAtTime(.0001,time);
      gain.gain.exponentialRampToValueAtTime(vol*level,time+(mode==='bell'?.008:.028));
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      source.connect(gain);gain.connect(bus);
      source.start(time);source.stop(end+.015);
    }
  }
  function plan(){
    if(!running||!useFallback)return;
    if(next<ctx.currentTime-.1)next=ctx.currentTime+.02;
    while(next<ctx.currentTime+.35){
      const a=bars[Math.floor(n/6)%bars.length],i=n%6,m=a[5][i];
      if(m)tone(m,next,.134*(i===0?1:.83),i===0?1.22:.85,'bell');
      if(i===0){tone(a[0],next,.115,1.07);tone(a[1],next+.045,.045,.76);}
      if(i===2||i===4) for(let j=2;j<5;j++)tone(a[j],next+.023*(j-2),i===2?.049:.036,.63);
      next+=beat/2;n++;
    }
    timer=window.setTimeout(plan,120);
  }
  function stopSynth(){
    clearTimeout(timer);
    if(bus){try{const t=ctx.currentTime;bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(.0001,t,.025);const prev=bus;setTimeout(()=>{try{prev.disconnect()}catch(_){}},300);}catch(_){}}
  }
  function startSynth(){
    try{
      const A=window.AudioContext||window.webkitAudioContext;
      if(!A){button.hidden=true;return}
      ctx=ctx||new A();if(ctx.state!=='running')ctx.resume().catch(()=>{});
      bus=ctx.createGain();bus.gain.value=.85;bus.connect(ctx.destination);
      next=ctx.currentTime+.08;running=true;show();plan();
    }catch(_){running=false;show()}
  }
  function stop(){
    running=false;
    if(audio){try{audio.pause()}catch(_){}}
    stopSynth();
    show();
  }
  function start(){
    if(!wanted||document.hidden)return;
    if(audio&&!useFallback){
      if(!audio.paused&&!audio.ended){running=true;show();return;}
      audio.volume=0.92;
      audio.muted=false;
      const p=audio.play();
      if(p&&typeof p.then==='function'){
        p.then(()=>{running=true;show();}).catch(()=>{
          running=false;show();
        });
      }else{
        running=!audio.paused;show();
      }
      return;
    }
    if(!running)startSynth();
  }
  if(audio){
    audio.addEventListener('playing',()=>{running=true;show();});
    audio.addEventListener('pause',()=>{if(!wanted){running=false;show();}});
    audio.addEventListener('error',()=>{useFallback=true;if(wanted)startSynth();});
  }
  function chime(){/* Keep single clean media audio channel on mobile so iOS/WeChat never ducks or interrupts BGM */}
  button.addEventListener('click',()=>{
    chosen=true;
    wanted=!running;
    if(wanted)start();else stop();
  });
  // WeChat built-in browser automatic playback unlock hook
  function tryWeChatAuto(){
    if(chosen||running||document.hidden)return;
    wanted=true;
    start();
  }
  document.addEventListener('WeixinJSBridgeReady',tryWeChatAuto,false);
  if(typeof window.WeixinJSBridge==='object'&&typeof window.WeixinJSBridge.invoke==='function'){
    try{window.WeixinJSBridge.invoke('getNetworkType',{},tryWeChatAuto);}catch(_){}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(wanted)start()});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',()=>{if(wanted)start()});
  return {
    open(){if(!chosen)wanted=true;start();},
    chime
  };
}

const book=document.querySelector('#book'),pages=Array.from(book.querySelectorAll('.leaf'));
const song=paperWaltz(document.getElementById('music'));
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const pink='#ff7ca1',lemon='#ffe02a',leafGreen='#bfce54';
let page=0,busy=false,gesture=null,noClick=0,activeTurn=null;
const clamp=(x,lo,hi)=>Math.min(Math.max(x,lo),hi);
const message=document.querySelector('#page-name');
function fit(){
  const art=document.querySelector('.artspace');
  const ratio=1672/941;
  const w=art.clientWidth,h=art.clientHeight;
  if(!w||!h)return;
  const sw=Math.min(book.clientWidth * .966,h/ratio),sh=sw*ratio;
  // Both art pages have the same print dimensions and the same slim paper margin.
  document.querySelectorAll('.print').forEach(im=>{
    im.style.width=sw+'px';
    im.style.height=sh+'px';
  });
}
fit();
if('ResizeObserver' in window){const watch=new ResizeObserver(fit);watch.observe(document.querySelector('.artspace'))}
function viewport(){
  if(!window.CSS || !CSS.supports('height:100dvh'))document.documentElement.style.setProperty('--screen',window.innerHeight+'px');
  fit();
}
window.addEventListener('resize',viewport);
if(window.visualViewport)window.visualViewport.addEventListener('resize',viewport);
viewport();
function cheers(x,y,num){
  if(reduced.matches)return;
  const frag=document.createDocumentFragment();
  for(let i=0;i<num;i++){
    const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(s.namespaceURI,'use');
    use.setAttribute('href',i%3?'#spark':'#love');s.append(use);
    const a=i/num*Math.PI*2+Math.random()*.36,r=book.clientWidth*(.18+Math.random()*.46);
    const style=s.style;
    style.setProperty('--x',x*100+'%');style.setProperty('--y',y*100+'%');
    style.setProperty('--piece',8+Math.random()*13+'px');
    style.setProperty('--life',.64+Math.random()*.6+'s');
    style.setProperty('--x2',Math.cos(a)*r+'px');style.setProperty('--y2',Math.sin(a)*r*.83-r*.3+'px');
    style.setProperty('--twist',-84+Math.random()*168+'deg');
    style.color=i%3?[leafGreen,lemon,pink,lemon][i%4]:pink;
    frag.appendChild(s);setTimeout(()=>s.remove(),1400);
  }
  document.querySelector('#festive').appendChild(frag);
}
function accessible(){
  pages.forEach((el,i)=>{
    if(i===page){el.removeAttribute('inert');el.removeAttribute('aria-hidden')}
    else{el.setAttribute('inert','');el.setAttribute('aria-hidden','true')}
    el.querySelectorAll('button').forEach(b=>b.tabIndex=(i===page?0:-1));
  });
  message.textContent=pages[page].dataset.name;
}
accessible();
function prepare(next){
  const forward=next>page;
  const front=pages[Math.min(page,next)],under=pages[Math.max(page,next)];
  busy=true;book.classList.add('busy');
  front.classList.remove('turned');front.style.willChange='transform';
  activeTurn={next,forward,front,under,p:0};
  render(0);
}
function render(p){
  const t=activeTurn;if(!t)return;
  const q=t.forward?p:1-p;
  const soft=reduced.matches;
  t.p=p;
  const a=q*(118-22*q);
  t.front.style.transform=soft?'none':'rotateY('+(-a)+'deg)';
  t.front.style.opacity=soft?String(1-q):'1';
  t.front.style.setProperty('--shadow',String(Math.sin(q*Math.PI)*.28));
  t.front.style.setProperty('--light',String(Math.sin(q*Math.PI)*.52));
  t.under.style.setProperty('--shadow',String(.27*(1-q)));
}
function finish(commit,keyboard=false){
  const t=activeTurn;if(!t)return;
  if(commit)page=t.next;
  pages.forEach((el,i)=>{
    el.classList.toggle('turned',i<page);
    el.style.removeProperty('transform');el.style.removeProperty('opacity');el.style.removeProperty('will-change');
    el.style.removeProperty('--shadow');el.style.removeProperty('--light');
  });
  busy=false;activeTurn=null;book.classList.remove('busy');
  accessible();
  document.querySelector('.letter').classList.toggle('read',page===2);
  if(commit&&t.forward&&page<3)cheers(.5,page===1?.16:.235,page===1?14:12);
  if(keyboard)pages[page].querySelector(page===3?'.back':'.banner').focus({preventScroll:true});
}
function settle(commit,keyboard){
  const t=activeTurn;if(!t)return;
  if(commit){
    song.open();
    if(document.activeElement?.closest('.leaf'))document.activeElement.blur();
  }
  const initial=t.p,dest=commit?1:0,dist=Math.abs(dest-initial);
  const duration=reduced.matches?115:Math.max(140,(commit?(page===0?940:745):370)*Math.sqrt(dist));
  const start=performance.now();
  function animate(now){
    if(activeTurn!==t)return;
    const v=clamp((now-start)/duration,0,1);
    const curve=commit?(.5-.5*Math.cos(v*Math.PI)):1-(1-v)**3;
    render(initial+(dest-initial)*curve);
    if(v<1)requestAnimationFrame(animate);else finish(commit,keyboard)
  }
  requestAnimationFrame(animate);
}
function go(to,key=false){
  if(busy||to===page||to<0||to>=pages.length)return;
  prepare(to);settle(true,key);
}
book.addEventListener('click',e=>{
  if(performance.now()<noClick||busy||e.target.closest('#music'))return;
  const action=e.target.closest('[data-go]');
  if(action){go(+action.dataset.go,e.detail===0);return;}
  if(page<3&&e.target.closest('.artpage,.letter'))go(page+1);
});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||busy)return;
  if(e.key==='ArrowRight'){e.preventDefault();go(page+1,true)}
  else if(e.key==='ArrowLeft'){e.preventDefault();go(page-1,true)}
  else if(e.key==='Escape'){go(0,true)}
});
book.addEventListener('pointerdown',e=>{
  if(busy||e.button!==0||e.isPrimary===false||e.target.closest('button'))return;
  gesture={x:e.clientX,y:e.clientY,id:e.pointerId,down:performance.now(),moving:false};
});
window.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(!g.moving){
    if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){gesture=null;noClick=performance.now()+280;return}
    if(Math.abs(dx)<10||busy)return;
    const next=page+(dx<0?1:-1);
    if(next<0||next>=pages.length){gesture=null;noClick=performance.now()+300;return}
    g.moving=true;
    if(book.setPointerCapture)try{book.setPointerCapture(e.pointerId)}catch(_){}
    prepare(next);
  }
  if(g.moving&&activeTurn)render(clamp((activeTurn.forward?-dx:dx)/(book.clientWidth*.85),0,1));
});
function release(e){
  const g=gesture;if(!g||e.pointerId!==g.id)return;
  gesture=null;
  if(g.moving&&activeTurn){
    noClick=performance.now()+350;
    const p=activeTurn.p;
    settle(e.type==='pointerup'&&(p>.29||(p>.1&&performance.now()-g.down<280)));
  }else if(e.type==='pointercancel')noClick=performance.now()+280;
}
window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
window.addEventListener('blur',()=>{if(gesture?.moving&&activeTurn)settle(false);gesture=null});

})();