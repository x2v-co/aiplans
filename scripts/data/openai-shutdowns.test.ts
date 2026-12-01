import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { OPENAI_SHUTDOWNS, planOpenAIShutdowns, selectShutdowns, shutdownSeedMode, type ShutdownModelRow } from './openai-shutdowns';

const rowsFor = (slugs: string[]): ShutdownModelRow[] => slugs.map((slug, i) => ({ id: i + 1, slug,
  shutdown_date: null, deprecated_at: null, replacement_model: null, deprecation_source_url: null }));

test('all audit batches match exact production slugs without conflating snapshot dates', () => {
  const batches: Record<string, string[]> = {
    '2026-07-23': ['gpt-5-codex','gpt-5.1-codex','gpt-5.1-codex-max','gpt-5.2-codex','gpt-5.1-codex-mini'],
    '2026-10-23': ['o1','openai-o1-pro','o3-mini','openai-o4-mini','o4-mini-high','openai-gpt-4-turbo','gpt-4.1-nano','openai-gpt-4-1-nano-batch','gpt-4o-2024-05-13','openai-gpt-4o-batch'],
    '2026-12-11': ['openai-o3','openai-o3-pro','gpt-5','openai-gpt-5-batch','gpt-5-mini','openai-gpt-5-mini-batch','gpt-5-nano','openai-gpt-5-nano-batch','gpt-5-pro','openai-gpt-5-pro-batch'],
    '2026-12-01': ['gpt-image-1.5','gpt-image-1.5-mini','gpt-image-1-mini'],
    '2027-01-14': ['gpt-4o','gpt-4o-mini','gpt-4.1','gpt-4.1-mini','openai-gpt-4o-mini-batch','openai-gpt-4-1-mini','openai-gpt-4-1-mini-batch'],
    '2027-04-01': ['gpt-5.1','gpt-5.3-codex','gpt-5.4-nano'],
    '2027-01-06': ['tts-1','tts-1-hd'],
    '2027-02-26': ['gpt-4o-transcribe','gpt-4o-mini-transcribe'],
  };
  for (const [date, slugs] of Object.entries(batches)) {
    const plan = planOpenAIShutdowns(rowsFor(slugs));
    assert.equal(plan.updates.length, slugs.length);
    assert.ok(plan.updates.every(update => update.to.shutdown_date === date));
  }
  const plan = planOpenAIShutdowns(rowsFor(['gpt-4o','gpt-4o-2024-05-13']));
  assert.deepEqual(plan.updates.map(update => update.to.shutdown_date).sort(), ['2026-10-23','2027-01-14']);
});

test('exact slug matching reports absent models; o4-mini -high/-batch follow o4-mini', () => {
  const rows = rowsFor(['gpt-4o','openai-gpt-4o','openai-o4-mini-high','openai-o4-mini-batch']);
  const plan = planOpenAIShutdowns(rows);
  assert.deepEqual(plan.updates.map(update => update.slug).sort(), ['gpt-4o','openai-o4-mini-batch','openai-o4-mini-high']);
  assert.equal(plan.matches.find(match => match.apiId === 'gpt-4o-2024-05-13')?.slug, null);
  for (const slug of ['openai-o4-mini-high', 'openai-o4-mini-batch']) {
    const update = plan.updates.find(item => item.slug === slug);
    assert.equal(update?.to.shutdown_date, '2026-10-23', slug);
    assert.equal(update?.to.replacement_model, 'gpt-5.6-terra', slug);
    assert.equal(update?.to.deprecated_at, '2026-04-22', slug);
  }
  assert.equal(plan.updates.find(update => update.slug === 'gpt-5.1-codex-mini'), undefined);
  assert.throws(() => planOpenAIShutdowns([...rows, {...rows[0], id: 99}]), /Ambiguous/);
});

test('Dec 1 Past image replacements use 2.6 while GPT Image 1 retains 2.5', () => {
  const slugs = ['gpt-image-1.5', 'gpt-image-1.5-mini', 'gpt-image-1-mini'];
  const plan = planOpenAIShutdowns(rowsFor([...slugs, 'gpt-image-1']));
  for (const slug of slugs) {
    const to = plan.updates.find(update => update.slug === slug)?.to;
    assert.equal(to?.shutdown_date, '2026-12-01', slug);
    assert.equal(to?.replacement_model, 'gpt-image-2.6-sunburst or gpt-image-2.6-flare', slug);
  }
  const image1 = plan.updates.find(update => update.slug === 'gpt-image-1')?.to;
  assert.equal(image1?.shutdown_date, '2026-10-23');
  assert.equal(image1?.replacement_model, 'gpt-image-2.5-sunburst or gpt-image-2.5-flare');
});

test('GPT-5 aliases and batch SKUs follow the 2026-06-11 batch (Intel 10-29 P0-1)', () => {
  const slugs = ['gpt-5','openai-gpt-5-batch','gpt-5-mini','openai-gpt-5-mini-batch','gpt-5-nano','openai-gpt-5-nano-batch','gpt-5-pro','openai-gpt-5-pro-batch'];
  const plan = planOpenAIShutdowns(rowsFor(slugs));
  const by = (slug: string) => plan.updates.find(update => update.slug === slug)?.to;
  for (const slug of slugs) {
    assert.equal(by(slug)?.shutdown_date, '2026-12-11', slug);
    assert.equal(by(slug)?.deprecated_at, '2026-06-11', slug);
    assert.equal(by(slug)?.deprecation_source_url, 'https://platform.openai.com/docs/deprecations', slug);
  }
  for (const slug of ['gpt-5', 'openai-gpt-5-batch']) assert.equal(by(slug)?.replacement_model, 'gpt-6.2-sol', slug);
  for (const slug of ['gpt-5-mini', 'openai-gpt-5-mini-batch']) assert.equal(by(slug)?.replacement_model, 'gpt-5.6-terra', slug);
  for (const slug of ['gpt-5-nano', 'openai-gpt-5-nano-batch']) assert.equal(by(slug)?.replacement_model, 'gpt-5.6-luna', slug);
  for (const slug of ['gpt-5-pro', 'openai-gpt-5-pro-batch']) {
    assert.equal(by(slug)?.replacement_model, 'gpt-6.2-sol (reasoning.mode: pro) in the Responses API', slug);
  }
});

test('Dec 1 Upcoming corrections distinguish o3 Pro and leave GPT-5.4 Nano without a replacement', () => {
  const plan = planOpenAIShutdowns(rowsFor(['openai-o3', 'openai-o3-pro', 'gpt-5.1', 'gpt-5.3-codex', 'gpt-5.4-nano']));
  const by = (slug: string) => plan.updates.find(update => update.slug === slug)?.to;
  for (const slug of ['openai-o3', 'openai-o3-pro']) assert.equal(by(slug)?.shutdown_date, '2026-12-11', slug);
  assert.equal(by('openai-o3')?.replacement_model, 'gpt-6.2-sol');
  assert.equal(by('openai-o3-pro')?.replacement_model, 'gpt-6.2-sol (reasoning.mode: pro) in the Responses API');
  for (const slug of ['gpt-5.1', 'gpt-5.3-codex']) {
    assert.equal(by(slug)?.shutdown_date, '2027-04-01', slug);
    assert.equal(by(slug)?.deprecated_at, '2026-10-01', slug);
    assert.equal(by(slug)?.replacement_model, 'gpt-6.2-sol', slug);
  }
  assert.equal(by('gpt-5.4-nano')?.shutdown_date, '2027-04-01');
  assert.equal(by('gpt-5.4-nano')?.deprecated_at, null);
  assert.equal(by('gpt-5.4-nano')?.replacement_model, null);
});

test('production aliases verified on 2026-10-19 get their own rows', () => {
  const plan = planOpenAIShutdowns(rowsFor(['openai-gpt-3-5-turbo','openai-gpt-3-5-turbo-batch','openai-gpt-4','gpt-5.1-codex-mini']));
  assert.equal(plan.updates.find(update => update.slug === 'openai-gpt-4')?.to.shutdown_date, '2026-10-23');
  assert.equal(plan.updates.find(update => update.slug === 'openai-gpt-4')?.to.replacement_model, 'gpt-5.6-sol');
  assert.equal(plan.updates.find(update => update.slug === 'openai-gpt-3-5-turbo-batch')?.to.replacement_model, 'gpt-5.6-terra');
  assert.equal(plan.updates.find(update => update.slug === 'gpt-5.1-codex-mini')?.to.shutdown_date, '2026-07-23');
  assert.equal(plan.updates.find(update => update.slug === 'gpt-5.1-codex-mini')?.to.replacement_model, 'gpt-5.6-terra');
});

test('idempotent and preserves unknown announcements/replacements instead of making them up', () => {
  const ids = OPENAI_SHUTDOWNS.flatMap(item => [...item.ids]);
  assert.equal(ids.length, new Set(ids).size);
  const rows = rowsFor(ids);
  const plan = planOpenAIShutdowns(rows);
  assert.equal(plan.updates.length, ids.length);
  const seeded = rows.map(row => ({...row, ...plan.updates.find(update => update.id === row.id)?.to}));
  assert.deepEqual(planOpenAIShutdowns(seeded).updates, []);
  assert.equal(plan.updates.find(update => update.slug === 'gpt-5.4-nano')?.to.deprecated_at, null);
  assert.equal(plan.updates.find(update => update.slug === 'gpt-5.4-nano')?.to.replacement_model, null);
  for (const slug of ['tts-1', 'tts-1-hd']) {
    const to = plan.updates.find(update => update.slug === slug)?.to;
    assert.equal(to?.shutdown_date, '2027-01-06', slug);
    assert.equal(to?.deprecated_at, '2026-10-01', slug);
    assert.equal(to?.replacement_model, 'gpt-realtime-2.1-mini', slug);
    assert.equal(to?.deprecation_source_url, 'https://platform.openai.com/docs/deprecations', slug);
  }
  for (const slug of ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe']) {
    const to = plan.updates.find(update => update.slug === slug)?.to;
    assert.equal(to?.shutdown_date, '2027-02-26', slug);
    assert.equal(to?.deprecated_at, '2026-08-26', slug);
    assert.equal(to?.replacement_model, 'gpt-live-transcribe or gpt-transcribe', slug);
  }
});

test('channel disable SQL only covers slugs this script manages', () => {
  const src = readFileSync(new URL('../seed-openai-shutdowns.ts', import.meta.url), 'utf8');
  const apply = src.slice(src.indexOf("for (const table of ['api_channel_prices'"));
  assert.ok(apply.length > 0);
  assert.match(apply, /slug IN \$\{tx\(slugs\)\}/);
  assert.match(apply, /shutdown_date <= \(now\(\) AT TIME ZONE 'UTC'\)::date/);
  assert.doesNotMatch(apply, /WHERE shutdown_date <= \(now\(\) AT TIME ZONE 'UTC'\)::date\)/);
});

test('writes require an explicit, unambiguous apply flag; --slug narrows exact ids', () => {
  assert.equal(shutdownSeedMode([]).mode, 'dry-run');
  assert.equal(shutdownSeedMode([]).slugs, null);
  assert.equal(shutdownSeedMode(['--dry-run']).mode, 'dry-run');
  assert.equal(shutdownSeedMode(['--apply']).mode, 'apply');
  assert.deepEqual([...shutdownSeedMode(['--slug', 'tts-1,tts-1-hd', '--slug=gpt-4o-transcribe']).slugs!].sort(), ['gpt-4o-transcribe', 'tts-1', 'tts-1-hd']);
  const onlyTts = selectShutdowns(OPENAI_SHUTDOWNS, new Set(['tts-1']));
  assert.deepEqual(onlyTts.filter(item => item.ids.includes('tts-1')).flatMap(item => [...item.ids]), ['tts-1']);
  assert.equal(onlyTts.some(item => item.ids.includes('tts-1-hd')), false);
  assert.throws(() => selectShutdowns(OPENAI_SHUTDOWNS, new Set(['not-a-model'])), /Unknown or non-seedable --slug: not-a-model/);
  assert.throws(() => shutdownSeedMode(['--apply','--dry-run']), /Usage/);
  assert.throws(() => shutdownSeedMode(['--aply']), /Usage/);
  assert.throws(() => shutdownSeedMode(['--slug']), /Usage/);
});

test('conflicting notices fail even if one of the dates already matches the DB', () => {
  const rows = rowsFor(['gpt-5.1']);
  rows[0].shutdown_date = '2027-04-01';
  assert.throws(() => planOpenAIShutdowns(rows, [
    { ids:['gpt-5.1'], shutdownDate:'2026-07-23' },
    { ids:['gpt-5.1'], shutdownDate:'2027-04-01' },
  ]), /Conflicting shutdown dates/);
});

test('dated snapshots resolve deterministically and never write the family row', () => {
  const row = (id: number, slug: string) => ({ id, slug, shutdown_date: null, deprecated_at: null, replacement_model: null, deprecation_source_url: null });
  const plan = planOpenAIShutdowns([row(1, 'gpt-4o'), row(2, 'gpt-4.1')]);
  const status = (id: string) => plan.matches.find(m => m.apiId === id)?.status;
  assert.equal(status('gpt-4o-2024-08-06'), 'covered-by-family');
  assert.equal(status('gpt-4.1-2025-04-14'), 'covered-by-family');
  assert.equal(status('gpt-4o-2024-05-13'), 'snapshot-not-cataloged');
  assert.equal(status('gpt-4o-mini-2024-07-18'), 'snapshot-not-cataloged');
  assert.equal(plan.matches.some(m => m.status === 'ambiguous'), false);
  assert.equal(plan.updates.find(u => u.slug === 'gpt-4o')?.to.shutdown_date, '2027-01-14');
});
