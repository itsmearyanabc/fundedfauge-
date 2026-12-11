// Formatting helpers shared by the trader app and the admin panel.
export const toDate = value => {
 if (!value) return null;
 if (value instanceof Date) return value;
 if (typeof value.toDate === 'function') return value.toDate();
 if (typeof value === 'number') return new Date(value);
 const d = new Date(String(value).length === 10 ? value + 'T00:00:00' : value);
 return Number.isNaN(d.getTime()) ? null : d;
};
export const ms = value => toDate(value)?.getTime() ?? 0;

const dateFmt = new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});
const timeFmt = new Intl.DateTimeFormat('en-IN', {day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
export const date = value => (toDate(value) ? dateFmt.format(toDate(value)) : '—');
export const dateTime = value => (toDate(value) ? timeFmt.format(toDate(value)) : '—');
export const isoDay = value => {
 const d = toDate(value);
 return d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '';
};
export const ago = value => {
 const d = toDate(value);
 if (!d) return '';
 const seconds = (Date.now() - d.getTime()) / 1000;
 if (seconds < 60) return 'just now';
 for (const [size, label] of [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'm']]) {
  if (seconds >= size) return Math.floor(seconds / size) + label + ' ago';
 }
 return '';
};
export const money = (value, currency = 'USD') => value == null || value === ''
 ? '—'
 : new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {style: 'currency', currency, maximumFractionDigits: value % 1 ? 2 : 0}).format(value);
export const compact = value => new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(value || 0);
export const size = value => (value == null || value === '' ? '' : value >= 1000 ? '$' + (value / 1000).toLocaleString('en-US', {maximumFractionDigits: 1}) + 'K' : '$' + value);
export const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

export const labels = {
 pending: 'Pending review', verified: 'Verified', rejected: 'Rejected',
 open: 'Open', in_progress: 'In progress', awaiting_trader: 'Awaiting reply', resolved: 'Resolved', closed: 'Closed',
 payout: 'Payout problem', purchase: 'Account purchase problem', 'promo-code': 'Code problem', 'firm-report': 'Firm report', 'account-access': 'Account access', refund: 'Refund', rules: 'Rules question', other: 'Other',
 approved: 'Approved', giveaway: 'Weekly giveaway',
 instant: 'Instant funding', evaluation: 'Evaluation', active: 'Active', blocked: 'Suspended',
 low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent',
 register: 'Register with Google', signup: 'Email signup form', community: 'Community invite', announcement: 'Announcement'
};
export const label = key => labels[key] || key;
export const initials = name => (name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

export const firmLogos = {squad: 'squad.svg', ftm: 'ftm.svg', instant: 'instant.svg', fxify: 'fxify.svg', tradeify: 'tradeify.svg', 'tradeify-futures': 'tradeify.svg',
 fundednext: 'fundednext.png', mff: 'mff.svg', myfundedfutures: 'mff.svg', breakout: 'breakout.png', alpha: 'alpha.svg', 'alpha-funded': 'alpha.svg'};

export const ticketCategories = ['payout', 'purchase', 'promo-code'];
export const ticketStatuses = ['open', 'in_progress', 'awaiting_trader', 'resolved', 'closed'];
export const priorities = ['low', 'normal', 'high', 'urgent'];

export function toCsv(rows, columns) {
 const cell = value => {
  let text = value == null ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; // spreadsheet formula guard
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
 };
 return '﻿' + [columns.map(c => c.label).join(','), ...rows.map(row => columns.map(c => cell(c.value(row))).join(','))].join('\r\n');
}
export function download(filename, text, type = 'text/csv;charset=utf-8') {
 const url = URL.createObjectURL(new Blob([text], {type}));
 const link = Object.assign(document.createElement('a'), {href: url, download: filename});
 link.click();
 setTimeout(() => URL.revokeObjectURL(url), 1000);
}
