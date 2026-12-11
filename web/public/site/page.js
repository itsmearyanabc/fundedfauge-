// Static pages (legal, about, 404): shared chrome plus contact and community links from config/site.
import {esc, safeUrl, payoutWallItems, payoutWallHtml} from './render.mjs';
import {initChrome} from './chrome.js';

initChrome();
const wallBox = document.querySelector('[data-payout-wall]');
if (wallBox && window.FF?.ready) FF.doc('config/payoutWall').then(wall => {
 const items = payoutWallItems(wall, 9);
 if (!items.length) return;
 wallBox.querySelector('[data-payout-wall-list]').innerHTML = payoutWallHtml(items);
 wallBox.hidden = false;
}).catch(() => {});
const emailOk = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v || '');
if (window.FF?.ready) FF.doc('config/site').then(site => {
 if (!site) return;
 if (emailOk(site.email)) document.querySelectorAll('[data-contact-line]').forEach(el => { el.innerHTML = ` or email <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`; });
 const links = [['whatsapp', 'WhatsApp channel'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['discord', 'Discord']].filter(([k]) => safeUrl(site[k]));
 if (links.length) {
  const html = links.map(([k, l]) => `<a href="${esc(site[k])}" target="_blank" rel="noopener">${l}</a>`).join(' · ');
  document.querySelectorAll('[data-about-links]').forEach(el => { el.innerHTML = `Follow us on ${html}.`; });
  document.querySelector('[data-social]')?.insertAdjacentHTML('beforeend', links.map(([k, l]) => `<li><a href="${esc(site[k])}" target="_blank" rel="noopener">${l}</a></li>`).join(''));
 }
 const story = document.querySelector('[data-about-story]');
 if (story && (site.aboutStory || safeUrl(site.aboutPhoto))) {
  story.innerHTML = `${safeUrl(site.aboutPhoto) ? `<img src="${esc(site.aboutPhoto)}" alt="Vaibhav, founder of FundedFauj" style="width:160px;height:160px;object-fit:cover;border-radius:16px;margin:24px 0" loading="lazy">` : ''}${(site.aboutStory || '').split(/\n{2,}/).map(p => `<p>${esc(p)}</p>`).join('')}`;
  story.hidden = false;
 }
}).catch(() => {});
