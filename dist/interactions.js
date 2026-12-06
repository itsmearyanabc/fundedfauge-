(()=>{
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const belt=document.querySelector('.principles');
 if(belt){
  const items=['Rules in plain language','Offers in one place','Recommendations explained','Know how we rank','Choose with clarity'];
  belt.classList.add('benefit-belt');belt.setAttribute('aria-label',items.join('. '));
  const track=document.createElement('div');track.className='belt-track';track.setAttribute('aria-hidden','true');
  for(let n=0;n<2;n++){const group=document.createElement('div');group.className='belt-group';items.forEach((text,i)=>{const item=document.createElement('span');item.innerHTML='<i>'+['✧','◇','◎','↗','✳'][i]+'</i>';item.append(document.createTextNode(text));group.append(item)});track.append(group)}
  belt.replaceChildren(track);
 }
 const card=document.querySelector('.feature-card');
 if(card){
  const panel=card.querySelector('.momentum-panel');
  if(panel){
   const art=document.createElement('div');art.className='card-market-art';
   art.innerHTML='<svg viewBox="0 0 280 95" aria-hidden="true"><defs><linearGradient id="candle-purple" x1="0" y1="1" x2="0" y2="0"><stop stop-color="#8051db"/><stop offset="1" stop-color="#e2b9ff"/></linearGradient></defs><path class="market-grid" d="M0 25H280M0 55H280M0 85H280"/>'+[[14,69,13],[37,62,19],[60,67,12],[83,52,21],[106,47,15],[129,54,12],[152,39,22],[175,33,17],[198,39,13],[221,22,22],[244,16,18],[267,9,14]].map(([x,y,h],i)=>'<g class="market-candle" style="--delay:'+(-i*.28)+'s"><path d="M'+x+' '+(y-7)+'V'+(y+h+7)+'"/><rect x="'+(x-5)+'" y="'+y+'" width="10" height="'+h+'" rx="2"/></g>').join('')+'</svg><span>Market illustration · not live data</span>';
   panel.querySelector('.data-waiting')?.replaceWith(art);
   panel.querySelector('.momentum-head>span').textContent='YOUR NEXT CHAPTER';
   panel.querySelector('.momentum-title strong').textContent='Find your funding path.';
   panel.querySelector('.chart-caption').innerHTML='<span>Compare. Understand. Get started.</span>';
  }
  const light=document.createElement('div');light.className='card-light';light.setAttribute('aria-hidden','true');card.prepend(light);
  card.addEventListener('pointermove',e=>{
   if(motion.matches||e.pointerType!=='mouse')return;
   const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
   card.style.setProperty('--rx',(0.5-y)*7+'deg');card.style.setProperty('--ry',(x-0.5)*9+'deg');
   card.style.setProperty('--light-x',x*100+'%');card.style.setProperty('--light-y',y*100+'%');card.classList.add('engaged');
  });
  card.addEventListener('pointerleave',()=>{card.classList.remove('engaged');card.style.setProperty('--rx','0deg');card.style.setProperty('--ry','0deg')});
 }
 document.addEventListener('pointerdown',e=>{const el=e.target.closest('.button,.tabs button,.feature-card,.trust-grid article,.steps article');if(el){el.classList.add('pressed');setTimeout(()=>el.classList.remove('pressed'),240)}},{passive:true});
 const sync=()=>{
  const selected=document.querySelector('[data-sort].active')?.dataset.sort;
  document.querySelector('.ranking-columns').hidden=selected!=='recommended';
  document.querySelector('.filters select').hidden=selected!=='recommended';
  const note=document.querySelector('.rankings>.preview-note');
  note.innerHTML=selected==='payouts'?'<span>PAYOUT SNAPSHOT</span> Tracked on-chain payouts · dated reporting period':selected==='sales'?'<span>SALES COVERAGE</span> Verified partner sales feeds are not connected.':'<span>EDITORIAL PICKS</span> Editorial rankings are curated by FundedFauj.';
 };
 document.querySelectorAll('[data-sort]').forEach(b=>b.addEventListener('click',sync));sync();
})();
