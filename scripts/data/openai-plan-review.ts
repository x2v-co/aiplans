/** Live official-source review. Never infer paid prices from plan names or cached seeds. */
export const OPENAI_REVIEW_SOURCES = {
  free: 'https://help.openai.com/en/articles/9275245-chatgpt-free-tier-faq',
  go: 'https://help.openai.com/en/articles/11989085-what-is-chatgpt-go',
  plus: 'https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus',
  pro: 'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers',
  business: 'https://help.openai.com/en/articles/8792828-chatgpt-business-overview',
  enterprise: 'https://openai.com/business/pricing/',
  rename: 'https://help.openai.com/en/articles/12111915-chatgpt-business-rename-faq',
} as const;
export type OpenAIReviewSource = keyof typeof OPENAI_REVIEW_SOURCES;
export type ReviewedOpenAIPlan = {
  slug: string; name: string; price: number | null; annualPrice: number | null;
  contactSales: boolean; features: string[]; notes: string; verified: boolean;
};
function requireMatch(text: string, pattern: RegExp, description: string): RegExpMatchArray {
  const match = text.match(pattern);
  if (!match) throw new Error(`OpenAI source changed: ${description}`);
  return match;
}
function money(value: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 100000) throw new Error('Invalid official plan price');
  return amount;
}
function excerpt(text: string, start: string, end: string): string {
  const from = text.indexOf(start), to = text.indexOf(end, from + start.length);
  if (from < 0 || to < 0 || to <= from) throw new Error(`Missing official section: ${start}`);
  return text.slice(from + start.length, to).trim().slice(0,2500);
}
export function parseOpenAIReview(input: Record<OpenAIReviewSource, string>): ReviewedOpenAIPlan[] {
  const source = Object.fromEntries(Object.entries(input).map(([key,text]) => [key,text.replace(/\s+/g,' ').trim()])) as Record<OpenAIReviewSource,string>;
  for (const [key,text] of Object.entries(source)) {
    if (key === 'go' && !text) continue;
    if (!text || /Just a moment|Enable JavaScript and cookies to continue/i.test(text)) throw new Error(`Blocked or empty OpenAI source: ${key}`);
  }
  const rows: ReviewedOpenAIPlan[] = [];
  function add(key: OpenAIReviewSource, slug: string, name: string, price: number | null, features: string[], details = '', annualPrice: number | null = null, contactSales = false, verified = true) {
    rows.push({slug,name,price,annualPrice,contactSales,features,verified,
      notes: `${verified ? '' : '[needs-verification] '}${details}\n[aiplans:review-source] ${OPENAI_REVIEW_SOURCES[key]}\nSource: ${OPENAI_REVIEW_SOURCES[key]}`.trim()});
  }
  requireMatch(source.free,/ChatGPT is free to use/i,'Free is explicitly free');
  requireMatch(source.free,/unlimited everyday text (?:chats|messages)/i,'Free usage policy');
  add('free','chatgpt-free','ChatGPT Free',0,['Everyday text chats are unlimited, subject to abuse-prevention safeguards.','Uploads, image generation, voice and other tools have separate limits.'], 'No fixed daily message allowance is published. Model availability changes over time.');
  const plusPrice = money(requireMatch(source.plus,/Price:\s*\$([\d.]+)\s*\/month\s*\(billed monthly\)/i,'Plus monthly price')[1]);
  const plusFeatures = excerpt(source.plus.replace(/Subscription details(?= Price:)/g, 'Subscription Details'),'Benefits of ChatGPT Plus','Subscription Details');
  if (!plusFeatures) throw new Error('Empty Plus benefits');
  requireMatch(source.plus,/not support annual billing/i,'Plus monthly-only billing');
  add('plus','chatgpt-plus','ChatGPT Plus',plusPrice,[plusFeatures], 'Monthly billing; API usage is separate. Limits and model availability vary.');
  requireMatch(source.pro,/Monthly price \(USD\)/i,'Pro USD price table');
  // Preserve cell boundaries. Weekly usage can mention a different tier by name.
  const weekly = source.pro.includes('Included weekly usage');
  if (weekly) {
    const body = excerpt(input.pro.replace(/\r/g,''),'Compare Pro tiers','For a detailed comparison');
    const start = body.search(/\nPlan\s*\t/);
    if (start < 1) throw new Error('Missing Pro weekly table');
    const summary = body.slice(0,start).replace(/\s+/g,' ').trim();
    const [header,...tiers] = body.slice(start).trim().split(/\n{2,}/).map(line=>line.split('\t').map(cell=>cell.trim()));
    if (!summary || header.join('|') !== 'Plan|Monthly price (USD)|Included weekly usage|Ultrafast' || tiers.length !== 3)
      throw new Error('Unexpected Pro weekly table');
    tiers.forEach((cells,i)=>{
      const tier = [100,200,500][i];
      const [name,amount,usage,ultra] = cells;
      if (cells.length !== 4 || name !== `Pro ${tier}` || !usage || !ultra || /[$\n]/.test(usage+ultra))
        throw new Error(`Invalid Pro ${tier} weekly row`);
      const price = money(requireMatch(amount,/^\$(\d+(?:\.\d{1,2})?)$/,`Pro ${tier} monthly price`)[1]);
      add('pro',`chatgpt-pro-${tier}`,`ChatGPT Pro ${tier}`,price,[summary,`Included weekly usage: ${usage}`,`Ultrafast: ${ultra}`],'Monthly billing. Included allowances vary by model and tier; API billing is separate.');
    });
  }
  const modern = source.pro.includes('Pro plans All three monthly plans include');
  if (!weekly) {
    const overview = modern
      ? excerpt(source.pro,'Pro plans All three monthly plans include','Plan Monthly price (USD)')
      : excerpt(source.pro,'Overview','Pro plans');
    const table = modern ? source.pro.split('Plan Monthly price (USD) Ultrafast ')[1] : source.pro;
    if (!table || !overview) throw new Error('Missing Pro pricing or features');
    for (const tier of [100,200,500] as const) {
      const row = modern
        ? requireMatch(table,{
            100: /^Pro 100 \$([\d.]+) (Not included) Pro 200 /,
            200: / Pro 200 \$([\d.]+) (GPT-6\.2 Sol Work in ChatGPT, or GPT-6\.2 Sol in the separate Work tab or Codex) Pro 500 /,
            500: / Pro 500 \$([\d.]+) (Includes GPT-6 Astra and GPT-6\.1 Sol) Pro 200 includes more usage/,
          }[tier],`Pro ${tier} table row`)
        : requireMatch(table,new RegExp(`Pro ${tier}\\s+\\$([\\d.]+)\\s+(Not included|Included)`, 'i'),`Pro ${tier} table row`);
      const price = money(row[1]);
      const features = [modern ? 'All three monthly plans include ' + overview : overview];
      const ultra = row[2];
      features.push(`Ultrafast: ${modern ? ultra : ultra.toLowerCase()}.`);
      add('pro',`chatgpt-pro-${tier}`,`ChatGPT Pro ${tier}`,price,features,'Monthly billing. Included allowances vary by model and tier; API billing is separate.');
    }
  }
  // The current Go Help page delegates prices to localized checkout, so this review
  // cannot quote one. The US $8 price is maintained by the 11-05 Intel seed from the
  // official announcement; keepExistingPlanPrice() stops this row from clearing it.
  if (source.go) requireMatch(source.go,/What is ChatGPT Go\?/i,'Go article identity');
  if (source.go) requireMatch(source.go,/Subscription prices can be found in the ChatGPT pricing page/i,'Go price delegation');
  add('go','chatgpt-go','ChatGPT Go',null,source.go ? [excerpt(source.go,"What's included",'Availability')] : [], 'The Help Center delegates prices to localized checkout, so this review does not quote a price. The US $8/month price comes from the official OpenAI announcement (re-verified 2026-11-05, seed:catalog-2026-11-05-intel); an existing verified price is kept, never cleared.',null,false,false);
  requireMatch(source.business,/pricing \(USD\)|Prices[^.]{0,120}USD/i,'Business seat pricing');
  for (const [heading,slug,name] of [['Standard seat','chatgpt-business','ChatGPT Business Standard'],['Premium seat','chatgpt-business-premium','ChatGPT Business Premium']]) {
    const start = source.business.search(new RegExp(`${heading}\\b\\s+Monthly plan:`, 'i'));
    if (start < 0) throw new Error(`Missing ${heading}`);
    const section = source.business.slice(start,start+600);
    const match = requireMatch(section,/Monthly plan:\s*\$([\d.]+) per user per month\s*Annual plan:\s*\$([\d.]+) per user per month, billed annually/i,`${heading} monthly and annual prices`);
    const price=money(match[1]), annual=money(match[2])*12;
    add('business',slug,name,price,['ChatGPT, ChatGPT Work and Codex.','Centralized billing and workspace administration.'], 'USD per seat. Minimum two paid seats per workspace; Standard and Premium seats can be mixed. Annual price is the full 12-month total.',annual);
  }
  requireMatch(source.enterprise,/Enterprise.*Custom pricing.*Contact our sales team to discuss enterprise pricing/i,'Enterprise custom pricing');
  add('enterprise','chatgpt-enterprise','ChatGPT Enterprise',null,['Enterprise security, administration and contracted support.'],'Contact sales for a quote. No public minimum price or seat commitment is asserted.',null,true);
  requireMatch(source.rename,/Team plan has been renamed to ChatGPT Business|renamed ChatGPT Team to ChatGPT Business|ChatGPT Team was renamed to ChatGPT Business on August 29, 2025/i,'Team rename');
  add('rename','chatgpt-team','ChatGPT Team (renamed to Business)',null,[], '[aiplans:legacy ends=2025-08-29] Historical name of ChatGPT Business, not a separate purchasable tier. See ChatGPT Business Standard and Premium.',null,false,true);
  const pro200 = rows.find(r=>r.slug==='chatgpt-pro-200')!.price;
  // The legacy row keeps its marker either way, so --apply keeps legacy_ends_on
  // and the old chatgpt-pro row never resurfaces as a second current Pro 200.
  if (source.pro.includes('Changes to existing Pro 200 subscriptions')) {
    const legacy = excerpt(source.pro,'Changes to existing Pro 200 subscriptions','Keeping your allowance');
    requireMatch(legacy,/October 29, 2026/,'legacy Pro allowance deadline');
    add('pro','chatgpt-pro','ChatGPT Pro 200 (legacy allowance)',pro200,[], `[aiplans:legacy ends=2026-10-29] ${legacy}`);
  } else {
    // 2026-11: the article dropped that section because the planned reduction was
    // canceled. Accept only that explicit statement; any other rewrite fails closed.
    const canceled = weekly || modern
      ? requireMatch(source.pro,/New and existing Pro 200 subscribers get the same included allowance\..{0,300}?(On Pro 200, we canceled the reduction announced in the September 29 email\..{0,450}?Pro 200 stayed at \$(\d+) a month),/i,'Pro 200 allowance status')
      : requireMatch(source.pro,/What happens to my existing Pro 200 subscription\?\s*(The reduction announced in our September 29 email is canceled\..{0,600}?(?:stays|remains) at \$(\d+)\/month\.)/i,'existing Pro 200 allowance status (legacy section removed)');
    if (money(canceled[2]) !== pro200) throw new Error('OpenAI source changed: existing Pro 200 price differs from the Pro 200 table row');
    add('pro','chatgpt-pro','ChatGPT Pro 200 (legacy allowance)',pro200,[],
      `[aiplans:legacy ends=2026-10-29] Historical alias of ChatGPT Pro 200, not a separate purchasable tier: the allowance reduction for existing Pro 200 subscriptions (planned for October 29, 2026) was canceled, so existing and new Pro 200 subscriptions now share the same allowance and price. Official: ${canceled[1]}`);
  }
  return rows;
}

/** Reject replay that would roll a newer verified/reviewed row backwards. */
/** An unverified review with no price must not clear a price already stored on the plan. */
export function keepExistingPlanPrice(review: Pick<ReviewedOpenAIPlan, 'price' | 'verified'>, existing: { price?: unknown } | null | undefined): boolean {
  return !review.verified && review.price === null && existing?.price != null;
}
export function assertOpenAIReviewFreshness(row: {last_verified?: Date | string | null; updated_at?: Date | string | null; notes?: string | null}, capturedAt: Date): void {
  const dates = [row.last_verified, row.notes?.includes('[aiplans:review-source]') ? row.updated_at : null];
  if (dates.some(value => value && new Date(value).getTime() > capturedAt.getTime())) {
    throw new Error('Review evidence predates the existing plan; collect fresh sources');
  }
}
