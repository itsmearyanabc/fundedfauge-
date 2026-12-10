const defaults=[{id:'squad',name:'FundedSquad',mark:'FS',order:1,featured:true,url:'https://fundedsquad.com/',description:'Explore instant account options, then check the current rules and offer directly with FundedSquad.'},{id:'ftm',name:'Funded Trader Markets',mark:'FTM',order:2,featured:false,url:'https://fundedtradermarkets.com/',description:'Review the provider’s instant account collection and compare the conditions for each model.'},{id:'instant',name:'Instant Funding',mark:'IF',order:3,featured:false,url:'https://instantfunding.com/',description:'Explore the provider’s available account models and review the current conditions before purchasing.'},{id:'fxify',name:'FXIFY',mark:'FX',order:4,featured:false,url:'https://fxify.com/',description:'Check the provider’s instant funding offering, current availability and full trading conditions.'}];
let firms=[];
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelector('nav').classList.remove('open');document.querySelector('.mobile-menu').setAttribute('aria-expanded','false')}});
document.addEventListener('click',e=>{if(!e.target.closest('header')){document.querySelector('nav').classList.remove('open');document.querySelector('.mobile-menu').setAttribute('aria-expanded','false')}});
function firmBadge(f){const logos={squad:'/assets/squad.svg',ftm:'/assets/ftm.svg',instant:'/assets/instant.svg',fxify:'/assets/fxify.svg'};const src=logos[f.id];return src?`<span class="firm-mark mark-${escapeHTML(f.id)}"><img src="${src}" alt="${escapeHTML(f.name)} logo" width="32" height="32" loading="lazy"></span>`:''}
function activeOffer(f){if(!f.expires)return true;const end=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(f.expires)?f.expires+'T23:59:59Z':f.expires);return Number.isNaN(end)||end>=Date.now()}

let sort='payouts';const list=document.querySelector('#firm-list'),modal=document.querySelector('#modal'),body=document.querySelector('#modal-body');
function render(){const q=document.querySelector('#search').value.trim().toLowerCase(),pay=document.querySelector('#payment').value;if(sort==='payouts'){renderPayouts(list,q);return}if(sort==='sales'){list.innerHTML='<div class="empty-state"><h3>Verified numbers. Meaningful rankings.</h3><p>Sales rankings will appear when a verified partner feed is connected.<br>Every ranking will show its source, reporting period and sales scope.</p><button class="subtle-button" style="margin-top:20px" id="back-picks">Explore Fauj picks</button></div>';document.querySelector('#back-picks').onclick=()=>setSort('recommended');return}const ranked=[...firms].sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name));const shown=ranked.filter(f=>f.name.toLowerCase().includes(q)&&pay==='all').sort((a,b)=>a.order-b.order);list.innerHTML=shown.length?shown.map((f,i)=>`<article class="firm-row ${f.featured?'featured':''}" style="animation-delay:${i*45}ms"><span class="rank-num">#${ranked.findIndex(x=>x.id===f.id)+1}</span><div class="firm-identity">${firmBadge(f)}<div>${f.featured?'<span class="mini-label">✦ FEATURED PICK</span>':''}<strong>${escapeHTML(f.name)}</strong><small>Instant account options</small></div></div><div class="firm-detail"><strong>${escapeHTML(activeOffer(f)?f.offer||'Explore current plans':'Review partner plans')}</strong><span>${activeOffer(f)&&f.code?'Code: '+escapeHTML(f.code):'Confirm price at partner checkout'}</span></div><div class="firm-detail status trend-cell"><div class="trend-top"><strong>Verified sales</strong><span>NOT CONNECTED</span></div><div class="mini-placeholder">Live data not connected</div><span class="trend-caption">Awaiting verified sales</span></div><button class="button ${f.featured?'dark':'subtle-button'}" data-detail="${escapeHTML(f.id)}">View account <span>+</span></button></article>`).join(''):`<div class="empty-state"><h3>${pay!=='all'?'Payment data awaiting verification':'No firms found'}</h3><p>${pay!=='all'?'We won’t assume a provider supports your payment method. Clear this filter to browse the shortlist.':'Try another name or clear your search.'}</p><button class="subtle-button" id="clear-filters" style="margin-top:18px">Clear filters</button></div>`;document.querySelector('#clear-filters')?.addEventListener('click',()=>{document.querySelector('#search').value='';document.querySelector('#payment').value='all';render()})}
function setSort(value){sort=value;document.querySelectorAll('[data-sort]').forEach(b=>{b.classList.toggle('active',b.dataset.sort===value);b.setAttribute('aria-pressed',b.dataset.sort===value)});render();document.dispatchEvent(new CustomEvent('fauj:sort',{detail:value}))}
function open(content){body.innerHTML=content;if(!modal.open)modal.showModal()}
function detail(id) {
 const firm = firms.find(entry => entry.id === id);
 if (!firm) return;
 const isSquad = id === 'squad';
 const name = isSquad ? 'Funded Squad' : firm.name;
 const offer = activeOffer(firm) ? firm.offer : '';
 const code = activeOffer(firm) ? (firm.code?.trim() || (isSquad ? 'WEBHUB' : '')) : '';
 const officialUrl = isSquad ? 'https://fundedsquad.com/instant' : firm.url;
 const checkoutUrl = (activeOffer(firm) && firm.offerUrl) || officialUrl;
 const promo = code ? `
  <div class="promo-panel">
   <p><strong>Use code ${escapeHTML(code)} for a discount</strong></p>
   <div class="promo-copy-row">
    <input aria-label="Discount code" readonly value="${escapeHTML(code)}">
    <button class="subtle-button" type="button" data-copy-code>Copy code</button>
   </div>
   <p class="promo-status" role="status">If the code isn’t already applied, paste it at checkout and confirm your price.</p>
  </div>` : '';
 open(`
  <h2 class="modal-title">${escapeHTML(name)}</h2>
  <p class="modal-copy">${escapeHTML(firm.description)}</p>
  ${offer ? `<p class="modal-copy">${escapeHTML(offer)}</p>` : ''}
  ${promo}
  <ul class="modal-list"><li>Check the total account fee and any activation charges.</li><li>Read daily loss, drawdown and payout requirements.</li><li>Confirm your trading style and country are supported.</li></ul>
  <div class="modal-actions">
   ${checkoutUrl ? `<a class="button dark" href="${escapeHTML(checkoutUrl)}" target="_blank" rel="noopener noreferrer sponsored">Visit official website</a>` : ''}
   <button class="subtle-button" data-close>Keep comparing</button>
  </div>`);
 const copyButton = body.querySelector('[data-copy-code]');
 copyButton?.addEventListener('click', async () => {
  const input = body.querySelector('.promo-copy-row input');
  const status = body.querySelector('.promo-status');
  try {
   await navigator.clipboard.writeText(code);
   copyButton.textContent = 'Copied!';
   status.textContent = 'Code copied. Paste it at checkout if needed.';
  } catch {
   input.focus();
   input.select();
   status.textContent = 'Code selected. Use your device’s copy command.';
  }
 });
}
const methodology=()=>open('<div class="eyebrow">OUR RANKING APPROACH</div><h2 class="modal-title">Know what the ranking means.</h2><p class="modal-copy"><strong>Fauj picks</strong> are editorial placements. The administrator can reorder them and label featured partners. The order is curated by FundedFauj.</p><p class="modal-copy"><strong>Most sold</strong> will use verified transaction data, with the source, measurement period and scope shown. FundedFauj referrals and company-wide sales must not be mixed.</p><p class="modal-copy">Commercial relationships may influence featured placements. No placement guarantees suitability, account performance or payouts.</p>');
const disclosure=()=>open('<div class="eyebrow">A NOTE ON PARTNERSHIPS</div><h2 class="modal-title">Clear about how we earn.</h2><p class="modal-copy">FundedFauj may earn a commission when you buy using its referral links or codes. Featured placements are labelled, and editorial recommendations can be curated by the administrator.</p><p class="modal-copy">Offers and codes are maintained by FundedFauj. Sales figures are not connected. Account terms and purchases are handled by each provider. Trading involves risk.</p>');
document.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>setSort(b.dataset.sort));document.querySelector('#search').addEventListener('input',render);document.querySelector('#payment').onchange=render;document.addEventListener('click',e=>{const d=e.target.closest('[data-detail]');if(d)detail(d.dataset.detail);if(e.target.closest('[data-close]'))modal.close();if(e.target.closest('[data-quiz]'))startQuiz()});document.querySelector('.modal-close').onclick=()=>modal.close();modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});document.querySelector('#method-button').onclick=methodology;document.querySelector('#disclosure-button').onclick=disclosure;document.querySelector('#footer-disclosure').onclick=disclosure;document.querySelector('.mobile-menu').onclick=function(){const on=document.querySelector('nav').classList.toggle('open');this.setAttribute('aria-expanded',on)};document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{document.querySelector('nav').classList.remove('open');document.querySelector('.mobile-menu').setAttribute('aria-expanded','false')});
const questions=[{q:'What do you like to trade?',options:['Forex & gold','Indices','Crypto','Still exploring']},{q:'What is your account budget?',options:['Under ₹2,000','₹2,000–₹5,000','₹5,000–₹10,000','₹10,000+']},{q:'How would you like to pay?',options:['UPI','Indian card','USDT']}];let step=0,answers=[];
function startQuiz(){step=0;answers=[];showQuestion()}
function showQuestion(){const q=questions[step];open(`<div class="eyebrow">FIND YOUR FIT · ${step+1} OF ${questions.length}</div><div class="quiz-progress"><span style="width:${(step+1)/questions.length*100}%"></span></div><h2 class="modal-title">${q.q}</h2><div class="quiz-options">${q.options.map((o,i)=>`<button class="quiz-option" data-answer="${i}">${o}<span style="float:right">+</span></button>`).join('')}</div>${step?'<button class="text-link quiz-back" id="quiz-back">Back</button>':''}<p class="fine">Preference preview. Your answers stay in this session.</p>`);body.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{answers[step]=q.options[Number(b.dataset.answer)];step++;if(step<questions.length)showQuestion();else showQuizResult()});body.querySelector('#quiz-back')?.addEventListener('click',()=>{step--;showQuestion()})}
function showQuizResult(){open(`<div class="eyebrow">YOUR PREFERENCES</div><h2 class="modal-title">A good match starts with you.</h2><p class="modal-copy">${answers.join(' · ')}</p><p class="modal-copy" style="margin-top:16px">Live plan rules and payment data are not connected, so we cannot yet verify a suitable match. You can explore the editorial shortlist and review each provider’s terms.</p><div class="modal-actions"><button class="button dark" id="browse-results">Explore the shortlist</button><button class="subtle-button" id="restart-quiz">Start again</button></div>`);body.querySelector('#browse-results').onclick=()=>{modal.close();document.querySelector('#rankings').scrollIntoView({behavior:'smooth'})};body.querySelector('#restart-quiz').onclick=startQuiz}
let toastTimer;function toast(t){const el=document.querySelector('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2800)}
render();if('IntersectionObserver' in window){const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');io.unobserve(e.target)}}),{threshold:.08});document.querySelectorAll('.how,.trust-grid article,.faq,.closing').forEach(el=>{el.classList.add('reveal');io.observe(el)})}

if(!matchMedia('(prefers-reduced-motion: reduce)').matches){const word=document.querySelector('#rotating-word');if(word){const words=['right account.','right rules.','right move.'];let n=0;setInterval(()=>{word.classList.add('word-changing');setTimeout(()=>{n=(n+1)%words.length;word.textContent=words[n];word.classList.remove('word-changing')},250)},3500)}}

// Shared, authenticated catalog management supersedes the browser-only preview.
function escapeHTML(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function loadCatalog(){try{const r=await fetch('/api/catalog');if(!r.ok)throw Error();const data=await r.json();firms=data;render()}catch{firms=defaults.map(f=>({...f}));render()}}
loadCatalog();
// Visitor pop-up, driven entirely by the rules saved in the admin desk.
(async()=>{
 const r=await fetch('/api/popup');if(!r.ok)return;const p=await r.json();if(!p.enabled)return;
 const mobile=matchMedia('(max-width: 760px)').matches;
 if((p.devices==='desktop'&&mobile)||(p.devices==='mobile'&&!mobile))return;
 const key='fauj-popup',version=p.version||0,frequency=p.frequency||'once';
 const read=store=>{try{return JSON.parse(store.getItem(key)||'null')}catch{return null}};
 const last=frequency==='session'?read(sessionStorage):read(localStorage);
 if(last&&last.v===version){if(frequency==='once'||frequency==='session')return;if(frequency==='days'&&Date.now()-last.at<(p.days||7)*86400000)return}
 if(p.hideForMembers!==false||p.type==='register'){const me=await fetch('/api/me').then(x=>x.ok?x.json():null).catch(()=>null);if(me?.user)return}
 const start=Date.now(),delay=(p.delay??6)*1000,depth=(p.scroll??25)/100;let shown=false;
 const check=()=>{const distance=document.documentElement.scrollHeight-innerHeight;
  if(shown||modal.open||Date.now()-start<delay||(depth>0&&scrollY<distance*depth))return;
  shown=true;clearInterval(timer);removeEventListener('scroll',check);
  const mark=JSON.stringify({v:version,at:Date.now()});try{(frequency==='session'?sessionStorage:localStorage).setItem(key,mark)}catch{}
  const button=text=>escapeHTML(p.buttonText||text);
  const action=p.type==='community'?`<a class="button dark" style="margin-top:22px" href="${escapeHTML(p.url)}" target="_blank" rel="noopener noreferrer">${button('Join our community')}</a>`
   :p.type==='register'?`<a class="button dark" style="margin-top:22px" href="/signin">${button('Continue with Google')}</a>`
   :`<form id="visitor-signup" class="signup-form"><label>Name<input name="name" required maxlength="100" autocomplete="given-name"></label><label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label><input name="website" tabindex="-1" autocomplete="off" class="honeypot" aria-hidden="true"><label><input name="consent" type="checkbox" required> I agree to receive FundedFauj updates by email. My name and email will be stored for this purpose.</label><button class="button dark">${button('Sign me up')}</button><p role="status" id="signup-status"></p></form>`;
  open(`<div class="eyebrow">JOIN THE FAUJ</div><h2 class="modal-title">${escapeHTML(p.title)}</h2><p class="modal-copy">${escapeHTML(p.message)}</p>${action}`);
  const form=body.querySelector('form');if(form)form.onsubmit=async e=>{e.preventDefault();const status=form.querySelector('#signup-status');const submit=form.querySelector('button');submit.disabled=true;try{const payload=Object.fromEntries(new FormData(form));payload.consent=form.elements.consent.checked;const res=await fetch('/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});status.textContent=res.ok?'You’re on the list. Thank you!':(await res.json()).error;if(!res.ok)submit.disabled=false}catch{status.textContent='Could not submit. Please retry.';submit.disabled=false}}};
 const timer=setInterval(check,500);addEventListener('scroll',check,{passive:true});check();
})().catch(()=>{});

// Header and CTA reflect the trader session: "Sign in" becomes "Dashboard" once signed in.
fetch('/api/me').then(r=>r.ok?r.json():null).then(me=>{if(!me?.user)return;document.querySelectorAll('[data-account-link]').forEach(a=>{a.href='/dashboard';a.textContent=a.dataset.accountLink==='cta'?'Open your dashboard':'Dashboard'})}).catch(()=>{});
