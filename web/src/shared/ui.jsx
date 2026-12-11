import {signal} from '@preact/signals';
import {useEffect, useRef, useState} from 'preact/hooks';
import {createPortal} from 'preact/compat';
import {icons} from './icons.js';
import {firmLogos, initials, label as labelOf} from './format.js';

export const Icon = ({name, class: cls}) => <span class={'ico-wrap ' + (cls || '')} dangerouslySetInnerHTML={{__html: icons[name] || ''}} />;

export const Avatar = ({url, name, size = 38}) => url
 ? <img class="avatar" src={url} alt="" width={size} height={size} referrerpolicy="no-referrer" style={{width: size, height: size}} />
 : <span class="avatar" style={{width: size, height: size, fontSize: Math.round(size * 0.4)}}>{initials(name).charAt(0)}</span>;

export const FirmLogo = ({id, name}) => {
 const file = firmLogos[id];
 return <span class="firm-logo">{file ? <img src={'/img/' + file} alt="" loading="lazy" /> : initials(name)}</span>;
};

export const Chip = ({status, children, plain}) => <span class={'chip ' + (status || '') + (plain ? ' plain' : '')}>{children ?? labelOf(status)}</span>;

export const Empty = ({icon = 'spark', title, text, children}) => (
 <div class="empty"><div class="art"><Icon name={icon} /></div><h3>{title}</h3>{text && <p>{text}</p>}{children}</div>
);

export const Skeleton = ({rows = 3, height = 72}) => (
 <div class="grid" style={{gap: '12px'}}>{Array.from({length: rows}, (_, i) => <div key={i} class="skeleton" style={{height}} />)}</div>
);

export const Spinner = () => <span class="spinner" aria-label="Loading" />;

export const Topbar = ({eyebrow, title, subtitle, children}) => (
 <div class="topbar">
  <div>{eyebrow && <div class="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
  {children && <div class="topbar-actions">{children}</div>}
 </div>
);

export const Stat = ({label, value, hint, icon, tone = '', delta, onClick}) => (
 <div class={'stat ' + tone + (onClick ? ' clickable' : '')} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
  <div class="label">{icon && <Icon name={icon} />}{label}</div>
  <div class="value">{value}</div>
  <div class="hint">
   {delta != null && Number.isFinite(delta) && <span class={'delta ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '')}>{delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} {Math.abs(delta)}%</span>}
   {hint}
  </div>
 </div>
);

export const Segmented = ({options, value, onChange, label}) => (
 <div class="segmented" role="group" aria-label={label}>
  {options.map(([key, text]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}
 </div>
);

export const SearchField = ({value, onInput, placeholder}) => (
 <label class="search-field"><Icon name="search" /><input class="input" type="search" value={value} placeholder={placeholder} onInput={e => onInput(e.currentTarget.value)} /></label>
);

export const Field = ({label, hint, span, children, id}) => (
 <div class={'field' + (span ? ' span-2' : '')}>{label && <label for={id}>{label}</label>}{children}{hint && <span class="hint">{hint}</span>}</div>
);

// ---------- toasts ----------
export const toasts = signal([]);
let toastId = 0;
export function toast(message, kind = '') {
 const id = ++toastId;
 toasts.value = [...toasts.value, {id, message, kind}];
 setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, kind === 'error' ? 6000 : 3200);
}
export const Toasts = () => (
 <div class="toast-stack" role="status" aria-live="polite">{toasts.value.map(t => <div key={t.id} class={'toast ' + t.kind}>{t.message}</div>)}</div>
);
export const errorMessage = error => {
 const code = error?.code || '';
 if (code.includes('permission-denied')) return 'You don’t have permission to do that.';
 if (code.includes('unavailable')) return 'You seem to be offline. Changes will sync when you reconnect.';
 return error?.message || 'Something went wrong. Please try again.';
};
export const fail = error => toast(errorMessage(error), 'error');

// ---------- drawer (side panel) ----------
export function Drawer({open, title, subtitle, onClose, children, footer, wide}) {
 const ref = useRef();
 const [visible, setVisible] = useState(false);
 useEffect(() => {
  if (!open) { setVisible(false); return; }
  const previous = document.activeElement;
  requestAnimationFrame(() => { setVisible(true); ref.current?.querySelector('input,select,textarea,button:not(.icon-btn)')?.focus(); });
  const onKey = event => {
   if (event.key === 'Escape') onClose();
   if (event.key === 'Tab' && ref.current) {
    const items = [...ref.current.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,[tabindex="0"]')];
    if (!items.length) return;
    const [first, last] = [items[0], items[items.length - 1]];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
   }
  };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; previous?.focus?.(); };
 }, [open]);
 if (!open) return null;
 // Portal to <body> so animated/transformed page containers can't clip the fixed drawer.
 return createPortal(
  <>
   <div class={'scrim' + (visible ? ' show' : '')} onClick={onClose} />
   <aside ref={ref} class={'drawer' + (visible ? ' show' : '') + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
    <div class="drawer-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button class="icon-btn" type="button" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
    <div class="drawer-body">{children}</div>
    {footer && <div class="drawer-foot">{footer}</div>}
   </aside>
  </>,
  document.body
 );
}

// ---------- confirm dialog ----------
const confirmState = signal(null);
export const confirm = (message, {confirmText = 'Confirm', danger = false} = {}) =>
 new Promise(resolve => { confirmState.value = {message, confirmText, danger, resolve}; });
export function ConfirmHost() {
 const state = confirmState.value;
 if (!state) return null;
 const close = answer => { confirmState.value = null; state.resolve(answer); };
 return (
  <div class="confirm-wrap" role="alertdialog" aria-modal="true" onKeyDown={e => e.key === 'Escape' && close(false)}>
   <div class="scrim show" onClick={() => close(false)} />
   <div class="confirm card"><p>{state.message}</p>
    <div class="confirm-actions"><button class="btn btn-ghost" onClick={() => close(false)}>Cancel</button>
     <button class={'btn ' + (state.danger ? 'btn-danger' : 'btn-primary')} onClick={() => close(true)} autoFocus>{state.confirmText}</button></div>
   </div>
  </div>
 );
}

// ---------- app shell: sidebar on desktop, bottom tab bar on phones ----------
export function Shell({brandTag, nav, active, user, onSignOut, extraTop, extraFoot, children, mobileNav}) {
 const [menu, setMenu] = useState(false);
 useEffect(() => setMenu(false), [active]);
 const link = item => item.section
  ? <div key={item.section} class="nav-label">{item.section}</div>
  : <a key={item.id} class={'nav-link' + (active === item.id ? ' active' : '')} href={'#' + item.id} aria-current={active === item.id ? 'page' : undefined}>
    <Icon name={item.icon} />{item.label}{item.badge ? <span class="nav-badge">{item.badge}</span> : null}{item.kbd && <kbd>{item.kbd}</kbd>}
   </a>;
 return (
  <div class="app">
   <aside class={'sidebar' + (menu ? ' open' : '')}>
    <a class="brand" href="/" aria-label="FundedFauj home"><span class="ff-lockup"><img src="/img/fauj-icon.svg" alt="" width="30" height="30" /><span>FUNDED<b>FAUJ</b></span></span><span class="brand-tag">{brandTag}</span></a>
    {extraTop}
    <nav class="sidebar-nav">{nav.map(link)}</nav>
    <div class="sidebar-foot">
     {extraFoot}
     {user && <div class="user-chip"><Avatar url={user.photoURL} name={user.displayName} size={36} /><div><strong>{user.displayName || 'Signed in'}</strong><small>{user.email}</small></div></div>}
     <button class="btn btn-ghost btn-sm btn-block" type="button" onClick={onSignOut}><Icon name="logout" />Sign out</button>
    </div>
   </aside>
   {menu && <div class="scrim show sidebar-scrim" onClick={() => setMenu(false)} />}
   <div>
    <div class="mobile-top">
     <button class="icon-btn" type="button" aria-label="Open menu" onClick={() => setMenu(true)}><Icon name="menu" /></button>
     <a href="/" aria-label="FundedFauj home"><span class="ff-lockup sm"><img src="/img/fauj-icon.svg" alt="" width="26" height="26" /><span>FUNDED<b>FAUJ</b></span></span></a>
     {user ? <Avatar url={user.photoURL} name={user.displayName} size={34} /> : <span />}
    </div>
    <main class="main" id="main">{children}</main>
   </div>
   {mobileNav && <nav class="tabbar">{mobileNav.map(item => <a key={item.id} href={'#' + item.id} class={active === item.id ? 'active' : ''}><Icon name={item.icon} /><span>{item.label}</span>{item.badge ? <i class="tab-dot" /> : null}</a>)}</nav>}
   <Toasts />
   <ConfirmHost />
  </div>
 );
}

// Simple hash router: "#users/abc" -> ['users', 'abc']
export function useRoute(fallback) {
 const [hash, setHash] = useState(() => location.hash.slice(1));
 useEffect(() => {
  const onHash = () => { setHash(location.hash.slice(1)); window.scrollTo({top: 0}); };
  addEventListener('hashchange', onHash);
  return () => removeEventListener('hashchange', onHash);
 }, []);
 // The fallback is applied on every render, so it can depend on data that loads later.
 return (hash || fallback).split('/');
}

export function useDebounced(value, delay = 200) {
 const [debounced, setDebounced] = useState(value);
 useEffect(() => { const t = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(t); }, [value]);
 return debounced;
}

// Live Firestore subscription hook: returns undefined while loading.
export function useLive(subscribe, deps) {
 const [state, setState] = useState(undefined);
 useEffect(() => {
  setState(undefined);
  return subscribe(setState, error => { fail(error); setState(null); });
 }, deps);
 return state;
}
