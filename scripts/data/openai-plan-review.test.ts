import assert from 'node:assert/strict';
import test from 'node:test';
import {parseOpenAIReview, type OpenAIReviewSource} from './openai-plan-review';
const fixture: Record<OpenAIReviewSource,string> = {
  free: 'ChatGPT is free to use. Free users have unlimited everyday text chats.',
  go: "What is ChatGPT Go? What's included Expanded access to tools. Availability Subscription prices can be found in the ChatGPT pricing page.",
  plus: 'Benefits of ChatGPT Plus Higher limits. Subscription Details Price: $20/month (billed monthly). We do not support annual billing.',
  pro: 'Overview Pro tools. Pro plans Monthly price (USD) Ultrafast Pro 100 $100 Not included Pro 200 $200 Not included Pro 500 $500 Included Changes to existing Pro 200 subscriptions Eligible allowance through October 29, 2026. Keeping your allowance and Pro 500 features',
  business: 'pricing (USD) Standard seat Monthly plan: $25 per user per month Annual plan: $20 per user per month, billed annually Premium seat Monthly plan: $125 per user per month Annual plan: $100 per user per month, billed annually',
  enterprise: 'Enterprise Custom pricing Contact our sales team to discuss enterprise pricing.',
  rename: 'The Team plan has been renamed to ChatGPT Business.',
};
test('live-source prices, annual totals, custom pricing and unknown Go stay distinct',()=>{
  const rows=parseOpenAIReview(fixture), bySlug=Object.fromEntries(rows.map(r=>[r.slug,r]));
  assert.equal(rows.length,11);
  assert.equal(bySlug['chatgpt-free'].price,0);
  assert.equal(bySlug['chatgpt-plus'].price,20);
  assert.equal(bySlug['chatgpt-business'].annualPrice,240);
  assert.equal(bySlug['chatgpt-business-premium'].annualPrice,1200);
  assert.equal(bySlug['chatgpt-enterprise'].price,null);
  assert.equal(bySlug['chatgpt-enterprise'].contactSales,true);
  assert.equal(bySlug['chatgpt-enterprise'].verified,true);
  assert.equal(bySlug['chatgpt-go'].price,null);
  assert.equal(bySlug['chatgpt-go'].verified,false);
  assert.match(bySlug['chatgpt-team'].notes,/renamed|Historical/);
  assert.match(bySlug['chatgpt-pro'].notes,/legacy ends=2026-10-29/);
});
test('actual changed prices are parsed, not matched against hardcoded old amounts',()=>{
  const rows=parseOpenAIReview({...fixture,plus:fixture.plus.replace('$20','$23'),business:fixture.business.replace('$25','$27')});
  assert.equal(rows.find(r=>r.slug==='chatgpt-plus')?.price,23);
  assert.equal(rows.find(r=>r.slug==='chatgpt-business')?.price,27);
});
test('missing paid amounts or blocked pages cannot produce a review',()=>{
  for(const key of ['free','plus','pro','business','enterprise','rename'] as const) {
    assert.throws(()=>parseOpenAIReview({...fixture,[key]:'Just a moment'}));
  }
  assert.throws(()=>parseOpenAIReview({...fixture,plus:fixture.plus.replace('$20','')}));
  assert.throws(()=>parseOpenAIReview({...fixture,pro:fixture.pro.replace('Pro 500 $500 Included','')}));
  assert.throws(()=>parseOpenAIReview({...fixture,business:fixture.business.replace('$100','SGD100')}));
});
test('an unavailable Go price is explicitly unknown rather than refreshed from its old seed',()=>{
  const go=parseOpenAIReview({...fixture,go:''}).find(r=>r.slug==='chatgpt-go')!;
  assert.equal(go.price,null);assert.equal(go.verified,false);assert.deepEqual(go.features,[]);
});

test('Business introductory plural seat labels do not shadow actual price table rows',()=>{
  const rows=parseOpenAIReview({...fixture,business:'Introducing Premium seats and Standard seats. '+ 'Overview '.repeat(90) + fixture.business});
  assert.equal(rows.find(row=>row.slug==='chatgpt-business')?.price,25);
});

import {assertOpenAIReviewFreshness} from './openai-plan-review';
test('a non-USD Business table is never written as USD',()=>{
  assert.throws(()=>parseOpenAIReview({...fixture,business:fixture.business.replace('USD','CAD')}),/Business seat pricing/);
});
test('older evidence cannot roll back a later verification or explicit unknown-price review',()=>{
  const capturedAt=new Date('2026-10-28T05:00:00Z');
  assert.throws(()=>assertOpenAIReviewFreshness({last_verified:'2026-10-28T06:00:00Z'},capturedAt),/predates/);
  assert.throws(()=>assertOpenAIReviewFreshness({last_verified:null,updated_at:'2026-10-28T06:00:00Z',notes:'[aiplans:review-source] https://openai.com/'},capturedAt),/predates/);
  assert.doesNotThrow(()=>assertOpenAIReviewFreshness({last_verified:'2026-10-28T05:00:00Z'},capturedAt));
});
test('redirected Business FAQ confirms the historical Team name',()=>{
  assert.ok(parseOpenAIReview({...fixture,rename:'ChatGPT Team was renamed to ChatGPT Business on August 29, 2025.'}).some(row=>row.slug==='chatgpt-team'));
});

// help.openai.com 9793128 as of 2026-11-04: the "Changes to existing Pro 200 subscriptions"
// section was removed after the planned reduction was canceled.
const canceledPro = 'Overview Pro tools. Pro plans Monthly price (USD) Ultrafast Pro 100 $100 Not included Pro 200 $200 Not included Pro 500 $500 Included '
  + 'Can I subscribe to Pro 200 again? Yes. New Pro 200 subscriptions are available from the pricing page and include the increased Work and Codex allowance. The monthly price remains $200. '
  + 'What happens to my existing Pro 200 subscription? The reduction announced in our September 29 email is canceled. If you already had the higher Work and Codex allowance, you keep it. If you had the lower allowance, it has doubled to match. Your subscription price stays at $200/month. '
  + 'Does the updated Pro 200 allowance include Ultrafast? No.';
test('canceled Pro 200 allowance reduction still yields all 11 rows and keeps the legacy marker',()=>{
  const rows=parseOpenAIReview({...fixture,pro:canceledPro}), bySlug=Object.fromEntries(rows.map(r=>[r.slug,r]));
  assert.equal(rows.length,11);
  assert.equal(bySlug['chatgpt-pro-200'].price,200);
  assert.equal(bySlug['chatgpt-pro'].price,200);
  assert.equal(bySlug['chatgpt-pro'].verified,true);
  assert.match(bySlug['chatgpt-pro'].notes,/^\[aiplans:legacy ends=2026-10-29\] Historical alias of ChatGPT Pro 200/);
  assert.match(bySlug['chatgpt-pro'].notes,/reduction announced in our September 29 email is canceled/);
});
test('a Pro article with neither the legacy section nor the cancellation fails closed',()=>{
  assert.throws(()=>parseOpenAIReview({...fixture,pro:canceledPro.replace('is canceled','is postponed')}),/existing Pro 200 allowance status/);
  assert.throws(()=>parseOpenAIReview({...fixture,pro:canceledPro.replace('stays at $200/month','stays at $180/month')}),/differs from the Pro 200 table row/);
  assert.throws(()=>parseOpenAIReview({...fixture,pro:fixture.pro.replace('October 29, 2026','November 29, 2026')}),/legacy Pro allowance deadline/);
});

import {keepExistingPlanPrice} from './openai-plan-review';
test('Go note no longer calls $8 historical, and an unverified Go review never clears a stored price',()=>{
  const go=parseOpenAIReview(fixture).find(r=>r.slug==='chatgpt-go')!;
  assert.doesNotMatch(go.notes,/historical/i);
  assert.match(go.notes,/\$8/);
  assert.equal(keepExistingPlanPrice(go,{price:8}),true);
  assert.equal(keepExistingPlanPrice(go,{price:null}),false);
  const plus=parseOpenAIReview(fixture).find(r=>r.slug==='chatgpt-plus')!;
  assert.equal(keepExistingPlanPrice(plus,{price:20}),false);
});

test('December Free wording and tier-specific Pro table retain pricing and cancellation checks',()=>{
  const free = 'ChatGPT is free to use. You can send unlimited everyday text messages, subject to safeguards against abuse.';
  const pro = [
    'Pro plans All three monthly plans include advanced models. Plan Monthly price (USD) Ultrafast',
    'Pro 100 $100 Not included',
    'Pro 200 $200 GPT-6.2 Sol Work in ChatGPT, or GPT-6.2 Sol in the separate Work tab or Codex',
    'Pro 500 $500 Includes GPT-6 Astra and GPT-6.1 Sol',
    'Pro 200 includes more usage than Pro 100.',
    'New and existing Pro 200 subscribers get the same included allowance.',
    'On Pro 200, we canceled the reduction announced in the September 29 email. Pro 200 stayed at $200 a month, and Plus usage was unchanged.',
  ].join('\n');
  const parse = (text:string)=>parseOpenAIReview({...fixture,free,pro:text});
  const rows = parse(pro);
  assert.equal(rows.length,11);
  assert.match(rows.find(r=>r.slug==='chatgpt-pro-200')!.features.join(' '),/GPT-6\.2 Sol Work/);
  assert.equal(parse(pro.replace('$500','$550')).find(r=>r.slug==='chatgpt-pro-500')!.price,550);
  assert.throws(()=>parse(pro.replace('$200','')),/table row/);
  assert.throws(()=>parse(pro.replace('stayed at $200','stayed at $210')),/differs/);
  assert.throws(()=>parse(pro.replace('we canceled','we confirmed')),/allowance status/);
  assert.throws(()=>parseOpenAIReview({...fixture,free:free.replace('unlimited','limited'),pro}),/Free usage policy/);
});

test('weekly usage cells stay separate from tier names, prices and Ultrafast',()=>{
  const table = [
    ['Plan','Monthly price (USD)','Included weekly usage','Ultrafast'],
    ['Pro 100','$100','Lowest','Not included'],
    ['Pro 200','$200','More than Pro 100','GPT-6.2 Sol Work only'],
    ['Pro 500','$500','Highest','Four models'],
  ].map(row=>row.join('\n\t\n')).join('\n\n\n');
  const parse = (body:string)=>parseOpenAIReview({...fixture,pro:[
    'Compare Pro tiers','Shared weekly usage.',body,'For a detailed comparison see pricing.',
    'New and existing Pro 200 subscribers get the same included allowance.',
    'On Pro 200, we canceled the reduction announced in the September 29 email. Pro 200 stayed at $200 a month, and Plus usage was unchanged.',
  ].join('\n\n')});
  const row = parse(table).find(r=>r.slug==='chatgpt-pro-200')!;
  assert.equal(row.price,200);
  assert.deepEqual(row.features,['Shared weekly usage.','Included weekly usage: More than Pro 100','Ultrafast: GPT-6.2 Sol Work only']);
  assert.throws(()=>parse(table.replace('$100','')),/weekly|price/);
  assert.throws(()=>parse(table.replace('$200','$210')),/differs/);
  assert.throws(()=>parse(table.replace('Pro 500','Pro 200')),/weekly/);
  assert.throws(()=>parse(table.replace('USD','EUR')),/USD/);
  assert.throws(()=>parse(table.replace('Four models','')),/weekly/);
});

test('Plus accepts sentence-case subscription details before the price and still requires benefits',()=>{
  const plus = fixture.plus.replace('Subscription Details', 'Subscription details');
  assert.deepEqual(parseOpenAIReview({...fixture,plus}), parseOpenAIReview(fixture));
  for (const invalid of [plus.replace('Subscription details',''), plus.replace('Higher limits.',''),
    plus.replace('$20','unknown'), plus.replace('not support annual billing','support annual billing')]) {
    assert.throws(()=>parseOpenAIReview({...fixture,plus:invalid}));
  }
});
