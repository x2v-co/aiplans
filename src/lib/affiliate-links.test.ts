import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AFFILIATE_LINK_REL,
  affiliateDisclosureText,
  buildAffiliateRegistry,
  getAffiliateUrl,
  resolveOutboundLink,
} from './affiliate-links';

test('preserves default elevenlabs affiliate resolution by host and slug', () => {
  assert.equal(getAffiliateUrl('elevenlabs', {}), 'https://try.elevenlabs.io/te0zrkmvym3j');
  assert.deepEqual(resolveOutboundLink('https://elevenlabs.io/pricing', undefined, {}), {
    href: 'https://try.elevenlabs.io/te0zrkmvym3j',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://example.com', 'elevenlabs', {}), {
    href: 'https://try.elevenlabs.io/te0zrkmvym3j',
    affiliate: true,
  });
  assert.equal(AFFILIATE_LINK_REL, 'sponsored nofollow noopener noreferrer');
});

test('supports env-driven affiliate URLs for major API channels without hardcoded placeholders', () => {
  assert.equal(getAffiliateUrl('openrouter', {}), undefined);
  assert.deepEqual(resolveOutboundLink('https://openrouter.ai/models', 'openrouter', {}), {
    href: 'https://openrouter.ai/models',
    affiliate: false,
  });

  const env = {
    NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL: 'https://openrouter.ai/?ref=aiplans',
    NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL: 'https://cloud.siliconflow.cn/i/aiplans',
    NEXT_PUBLIC_AFFILIATE_VOLCENGINE_URL: 'https://console.volcengine.com/ark?utm_source=aiplans',
    NEXT_PUBLIC_AFFILIATE_ALIYUN_URL: 'https://bailian.console.aliyun.com/?invite=aiplans',
    NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL: 'https://platform.deepseek.com/?ref=aiplans',
    NEXT_PUBLIC_AFFILIATE_ZHIPU_URL: 'https://open.bigmodel.cn/?ref=aiplans',
  };

  assert.equal(getAffiliateUrl('openrouter', env), 'https://openrouter.ai/?ref=aiplans');
  assert.equal(getAffiliateUrl('siliconflow-cn', env), 'https://cloud.siliconflow.cn/i/aiplans');
  assert.equal(getAffiliateUrl('dashscope', env), 'https://bailian.console.aliyun.com/?invite=aiplans');
  assert.equal(getAffiliateUrl('bigmodel', env), 'https://open.bigmodel.cn/?ref=aiplans');

  assert.deepEqual(resolveOutboundLink('https://api.siliconflow.cn/v1', undefined, env), {
    href: 'https://cloud.siliconflow.cn/i/aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://console.volcengine.com/ark', undefined, env), {
    href: 'https://console.volcengine.com/ark?utm_source=aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://platform.deepseek.com/pricing', undefined, env), {
    href: 'https://platform.deepseek.com/?ref=aiplans',
    affiliate: true,
  });
  assert.deepEqual(resolveOutboundLink('https://open.bigmodel.cn/pricing', undefined, env), {
    href: 'https://open.bigmodel.cn/?ref=aiplans',
    affiliate: true,
  });
});

test('ignores empty, whitespace, or non-http affiliate env values safely', () => {
  const env = {
    NEXT_PUBLIC_AFFILIATE_OPENROUTER_URL: '   ',
    NEXT_PUBLIC_AFFILIATE_SILICONFLOW_URL: 'javascript:alert(1)',
    NEXT_PUBLIC_AFFILIATE_DEEPSEEK_URL: 'not-a-valid-url',
  };

  const registry = buildAffiliateRegistry(env);
  assert.deepEqual(registry.map((entry) => entry.key), ['elevenlabs']);
  assert.deepEqual(resolveOutboundLink('https://openrouter.ai/models', 'openrouter', env), {
    href: 'https://openrouter.ai/models',
    affiliate: false,
  });
  assert.equal(resolveOutboundLink(null, 'openrouter', env), null);
});

test('renders localized affiliate disclosure text for zh and en', () => {
  assert.match(affiliateDisclosureText('zh'), /联盟推广链接/);
  assert.match(affiliateDisclosureText('en'), /Affiliate link/);
});
