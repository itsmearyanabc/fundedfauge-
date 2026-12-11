// Trading profile questions (client spec "Member profile data"). Shared by the trader's profile card
// and the admin member segments, so answers and filters always use the same wording.
export const TRADING_QUESTIONS = [
 {k: 'buySoon', q: 'Are you planning to buy an account soon?', short: 'Planning to buy', o: ['This week', 'This month', 'Later', 'Just exploring']},
 {k: 'problem', q: 'Biggest problem right now?', short: 'Biggest problem', o: ['Choosing a firm', 'Passing the challenge', 'Getting paid out', 'Paying from India']},
 {k: 'funded', q: 'Funded right now?', short: 'Funded now', o: ['Yes', 'In a challenge', 'Not yet']},
 {k: 'payouts', q: 'Payouts received so far', short: 'Payouts so far', o: ['None', '1', '2–5', '6+']},
 {k: 'firms', q: 'Firms you’ve bought from', short: 'Firms bought from', multi: true, firms: true},
 {k: 'accountTypes', q: 'Account type you prefer', short: 'Prefers', multi: true, o: ['Instant', '1-step', '2-step', 'Futures']},
 {k: 'size', q: 'Usual account size', short: 'Usual size', o: ['$5K–$10K', '$25K', '$50K', '$100K+']},
 {k: 'markets', q: 'Markets', short: 'Markets', multi: true, o: ['Forex', 'Gold', 'Indices', 'Futures', 'Crypto']},
 {k: 'styles', q: 'Trading style', short: 'Style', multi: true, o: ['Scalping', 'Intraday', 'Swing', 'News', 'EA or bot']},
 {k: 'platforms', q: 'Platform', short: 'Platform', multi: true, o: ['MT5', 'cTrader', 'TradeLocker', 'Tradovate-Rithmic', 'Other']},
 {k: 'pay', q: 'How you pay', short: 'Pays with', multi: true, o: ['UPI', 'Indian card', 'USDT']},
 {k: 'experience', q: 'Experience', short: 'Experience', o: ['New', 'Under 1 yr', '1–3 yrs', '3+ yrs']}
];
