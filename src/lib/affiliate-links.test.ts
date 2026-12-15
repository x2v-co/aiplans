import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AFFILIATE_LINK_REL,
  DEFAULT_AFFILIATE_CONFIG,
  affiliateDisclosureText,
  buildAffiliateRegistry,
  getAffiliateUrl,
  getServerAffiliateConfig,
  resolveOutboundLink,
} from './affiliate-links';

test('preserves default elevenlabs affiliate resolution by host and slug', () => {
  const cfg = getServerAffiliateConfig({});
  assert.deepEqual(cfg, DEFAULT_AFFILIATE_CONFIG);
  assert.equal(getAffiliateUrl('elevenlabs', cfg), 'https://try.elevenlabs.io/te0zrkmvym3j');
  assert.deepEqual(resolveOutboundLink('https://elevenlabs.io/pricing', undefined, cfg), {
    href: 'https://try.elevenlabs.io/te0zrkmvym3j',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://example.com', 'elevenlabs', cfg), {
    href: 'https://try.elevenlabs.io/te0zrkmvym3j',
    affiliate: true,
  });
  assert.equal(AFFILIATE_LINK_REL, 'sponsored nofollow noopener noreferrer');
});

test('getServerAffiliateConfig supports both AFFILIATE_* and NEXT_PUBLIC_AFFILIATE_* with runtime priority', () => {
  const emptyCfg = getServerAffiliateConfig({});
  assert.equal(getAffiliateUrl('openrouter', emptyCfg), undefined);
  assert.deepEqual(resolveOutboundLink('https://openrouter.ai/models', 'openrouter', emptyCfg), {
    href: 'https://openrouter.ai/models',
    affiliate: false,
  });

  const cfg = getServerAffiliateConfig({
    AFFILIATE_OPENROUTER_URL: 'https://openrouter.ai/?ref=runtime',
    NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL: 'https://openrouter.ai/?ref=legacy',
    NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL: 'https://cloud.siliconflow.cn/i/aiplans',
    AFFILIATE_VOLCENGINE_URL: 'https://console.volcengine.com/ark?utm_source=aiplans',
    AFFILIATE_ALIYUN_URL: 'https://bailian.console.aliyun.com/?invite=aiplans',
    AFFILIATE_DEEPSEEK_URL: 'https://platform.deepseek.com/?ref=aiplans',
    AFFILIATE_ZHIPU_URL: 'https://open.bigmodel.cn/?ref=aiplans',
  });

  // AFFILIATE_* takes precedence over NEXT_PUBLIC_AFFILIATE_*
  assert.equal(getAffiliateUrl('openrouter', cfg), 'https://openrouter.ai/?ref=runtime');
  assert.equal(getAffiliateUrl('siliconflow-cn', cfg), 'https://cloud.siliconflow.cn/i/aiplans');
  assert.equal(getAffiliateUrl('seed', cfg), 'https://console.volcengine.com/ark?utm_source=aiplans');
  assert.equal(getAffiliateUrl('dashscope', cfg), 'https://bailian.console.aliyun.com/?invite=aiplans');
  assert.equal(getAffiliateUrl('zhipu-china', cfg), 'https://open.bigmodel.cn/?ref=aiplans');
  assert.equal(getAffiliateUrl('z-ai', cfg), 'https://open.bigmodel.cn/?ref=aiplans');
  assert.equal(getAffiliateUrl('zai', cfg), 'https://open.bigmodel.cn/?ref=aiplans');

  assert.deepEqual(resolveOutboundLink('https://api.siliconflow.cn/v1', undefined, cfg), {
    href: 'https://cloud.siliconflow.cn/i/aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://docs.z.ai/pricing', undefined, cfg), {
    href: 'https://open.bigmodel.cn/?ref=aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://console.volcengine.com/ark', undefined, cfg), {
    href: 'https://console.volcengine.com/ark?utm_source=aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://platform.deepseek.com/pricing', undefined, cfg), {
    href: 'https://platform.deepseek.com/?ref=aiplans',
    affiliate: true,
  });
});

test('blocks unsafe protocols, ignores invalid env URLs, and never invents a link when url is null', () => {
  const cfg = getServerAffiliateConfig({
    AFFILIATE_OPENROUTER_URL: '   ',
    AFFILIATE_SILICONFLOW_URL: 'javascript:alert(1)',
    AFFILIATE_DEEPSEEK_URL: 'not-a-valid-url',
  });

  const registry = buildAffiliateRegistry(cfg);
  assert.deepEqual(registry.map((entry) => entry.key), ['elevenlabs']);

  // Null / empty URL always returns null even for an affiliate slug
  assert.equal(resolveOutboundLink(null, 'elevenlabs', cfg), null);
  assert.equal(resolveOutboundLink('', 'elevenlabs', cfg), null);
  assert.equal(resolveOutboundLink('   ', 'openrouter', cfg), null);

  // Dangerous protocols are rejected
  assert.equal(resolveOutboundLink('javascript:alert(1)', undefined, cfg), null);
  assert.equal(resolveOutboundLink('data:text/html,<script>alert(1)</script>', undefined, cfg), null);
  assert.equal(resolveOutboundLink('javascript:void(0)', 'elevenlabs', cfg), null);

  // mailto is allowed as non-affiliate
  assert.deepEqual(resolveOutboundLink('mailto:sales@example.com', 'elevenlabs', cfg), {
    href: 'mailto:sales@example.com',
    affiliate: false,
  });
});

test('renders localized affiliate disclosure text for zh and en', () => {
  assert.match(affiliateDisclosureText('zh'), /联盟推广链接/);
  assert.match(affiliateDisclosureText('en'), /Affiliate link/);
});

test('same-host routes use only their own configured referral, including when both are configured', () => {
  const standard = 'https://ofox.ai/?ref=standard';
  const hosted = 'https://ofox.ai/hosted?ref=hosted';
  const catalog = 'https://ofox.ai/hosted';
  const cfg = getServerAffiliateConfig({ AFFILIATE_OFOX_URL: standard, AFFILIATE_OFOX_HOSTED_URL: hosted });
  assert.deepEqual(resolveOutboundLink(catalog, 'ofox-hosted', cfg), { href: hosted, affiliate: true });
  assert.deepEqual(resolveOutboundLink('https://ofox.ai', 'ofox', cfg), { href: standard, affiliate: true });
  assert.deepEqual(resolveOutboundLink(catalog, 'ofox-hosted', { ofox: standard }), { href: catalog, affiliate: false });
});
