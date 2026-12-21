import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { resolveRuntimeModes } from './runtime.js';

test('resolveRuntimeModes defaults to fallback AI and unconfigured pay when keys and sandbox file are absent', () => {
  assert.deepEqual(resolveRuntimeModes({}, '/nonexistent/.alipay-sandbox.json'), {
    aiMode: 'fallback',
    payMode: 'unconfigured',
  });
});

test('resolveRuntimeModes detects siliconflow and sandbox/production alipay modes', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'snacksnake-modes-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const sandbox = join(dir, 'sandbox.json');
  writeFileSync(sandbox, JSON.stringify({
    appIds: [{ appId: 'test', appPrivatePkcsKey: 'priv', alipayPublicKey: 'pub' }],
  }));
  assert.deepEqual(
    resolveRuntimeModes({
      AI_API_KEY: 'sk-test',
      ALIPAY_ENV: 'sandbox',
    }, sandbox),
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
