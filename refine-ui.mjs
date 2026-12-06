import fs from 'node:fs';
for(const name of ['index.html','admin/index.html']){
 const path='dist/'+name;let s=fs.readFileSync(path,'utf8');
 s=s.replaceAll('<div class="energy-scene site-energy" aria-hidden="true"><canvas id="energy-canvas"></canvas></div>','').replaceAll('<script src="/interactions.js" defer></script>','');
 s=s.replace('<div class="energy-scene" aria-hidden="true"><canvas id="energy-canvas"></canvas></div>','');
 s=s.replace('<body>','<body><div class="energy-scene site-energy" aria-hidden="true"><canvas id="energy-canvas"></canvas></div>');
 s=s.replace('</body>','<script src="/interactions.js" defer></script></body>');
 s=s.replace('<button class="active" data-sort="recommended">Fauj picks</button><button data-sort="sales">Verified sales</button><button data-sort="payouts">Payout data</button>','<button class="active" data-sort="payouts" aria-pressed="true">Payout data</button><button data-sort="recommended" aria-pressed="false">Fauj picks</button><button data-sort="sales" aria-pressed="false">Verified sales</button>');
 fs.writeFileSync(path,s);
}
let s=fs.readFileSync('dist/app.js','utf8').replace("let sort='recommended'","let sort='payouts'");
s=s.replace("rows.map(r=>'<tr><td>'+r[0]+'</td>","rows.filter(r=>r[0].toLowerCase().includes(q)).map(r=>'<tr><td><div class=\"payout-firm\"><img src=\"/assets/'+({'Tradeify Futures':'tradeify.svg','FundedNext':'fundednext.png','MyFundedFutures':'mff.svg','Breakout':'breakout.png','Alpha Funded':'alpha.svg','Funded Trader Markets':'ftm.svg'}[r[0]])+'\" alt=\"'+r[0]+' logo\" width=\"84\" height=\"32\" loading=\"lazy\"><span>'+r[0]+'</span></div></td>");
fs.writeFileSync('dist/app.js',s);
