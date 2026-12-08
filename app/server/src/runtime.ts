import { getPayMode } from './pay/alipayClient.js';

export type AiMode = 'siliconflow' | 'fallback';
export type PayMode = 'sandbox' | 'production' | 'unconfigured';

export function resolveRuntimeModes(
  env: NodeJS.ProcessEnv = process.env,
  sandboxConfigPath?: string,
): {
  aiMode: AiMode;
  payMode: PayMode;
} {
  const aiMode: AiMode = env.AI_API_KEY?.trim() ? 'siliconflow' : 'fallback';
  const payMode: PayMode = getPayMode(env, sandboxConfigPath);
  return { aiMode, payMode };
}

