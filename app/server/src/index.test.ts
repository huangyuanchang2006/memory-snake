import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveRuntimeModes } from './index.js';

test('resolveRuntimeModes defaults to fallback AI and unconfigured pay when keys and sandbox file are absent', () => {
  assert.deepEqual(resolveRuntimeModes({}, '/nonexistent/.alipay-sandbox.json'), {
    aiMode: 'fallback',
    payMode: 'unconfigured',
  });
});

test('resolveRuntimeModes detects siliconflow and sandbox/production alipay modes', () => {
  assert.deepEqual(
    resolveRuntimeModes({
      AI_API_KEY: 'sk-test',
      ALIPAY_APP_ID: '20210000',
      ALIPAY_PRIVATE_KEY: 'priv',
      ALIPAY_PUBLIC_KEY: 'pub',
      ALIPAY_ENV: 'sandbox',
    }),
    {
      aiMode: 'siliconflow',
      payMode: 'sandbox',
    },
  );

  assert.deepEqual(
    resolveRuntimeModes({
      ALIPAY_APP_ID: '20210000',
      ALIPAY_PRIVATE_KEY: 'priv',
      ALIPAY_PUBLIC_KEY: 'pub',
      ALIPAY_ENV: 'production',
    }),
    {
      aiMode: 'fallback',
      payMode: 'production',
    },
  );
});
