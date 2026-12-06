(()=>{
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const card=document.querySelector('.feature-card');
 if(card){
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
