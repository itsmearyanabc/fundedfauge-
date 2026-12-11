// Firm Watch: status and Trust Score. One copy, used by the admin app (imported) and the public
// site (served unbundled at /site/trust.js). No imports, so it runs in both.
//
// Trust Score starts at 100 and loses points for slow payouts, verified payout denials, frequent rule
// changes and missing Indian payment methods. It is only shown once the team has recorded a payout
// speed, so a firm never gets a number without real data behind it. Weights are a draft for the
// client to confirm (docs/CLIENT_INPUTS.md).

export const WATCH_STATUS = {
 active: 'Active',
 review: 'Under review',
 delisted: 'Delisted'
};

export const PAYOUT_SPEED = {
 fast: {label: 'Usually paid in 1–2 days', penalty: 0},
 normal: {label: 'Usually paid in 3–5 days', penalty: 10},
 slow: {label: 'Usually paid in 6–10 days', penalty: 20},
 very_slow: {label: 'Often slower than 10 days', penalty: 35}
};

export const statusOf = f => (f?.watch?.status && WATCH_STATUS[f.watch.status] ? f.watch.status : 'active');

export function trustScore(f) {
 const w = f?.watch || {};
 const speed = PAYOUT_SPEED[w.payoutSpeed];
 if (!speed) return null;
 const pays = f.payments || [];
 const upi = pays.includes('upi'), card = pays.includes('card');
 const denials = Math.max(0, Math.floor(Number(w.denials) || 0));
 const changes = Math.max(0, Math.floor(Number(w.ruleChanges) || 0));
 const parts = [
  {label: speed.label, points: -speed.penalty},
  {label: `${denials} verified payout ${denials === 1 ? 'denial' : 'denials'} in 90 days`, points: -Math.min(40, denials * 8)},
  {label: `${changes} rule ${changes === 1 ? 'change' : 'changes'} in 90 days`, points: -Math.min(20, changes * 5)},
  {label: upi && card ? 'Accepts UPI and Indian cards' : upi || card ? `Accepts ${upi ? 'UPI' : 'Indian cards'} only` : 'No UPI or Indian card payments', points: upi && card ? 0 : upi || card ? -5 : -15}
 ];
 const score = Math.max(0, Math.min(100, 100 + parts.reduce((s, p) => s + p.points, 0)));
 return {score, parts, band: score >= 80 ? 'good' : score >= 60 ? 'fair' : 'poor'};
}
