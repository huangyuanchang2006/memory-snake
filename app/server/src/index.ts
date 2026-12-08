import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { resolveRuntimeModes } from './runtime.js';

// Preserve the public imports used by the serverless adapter and existing callers.
export { createApp } from './app.js';
export { resolveRuntimeModes } from './runtime.js';
export type { AiMode, PayMode } from './runtime.js';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    const { aiMode, payMode } = resolveRuntimeModes();
    console.log(`[memory-snake/server] listening on http://localhost:${port} (ai=${aiMode}, pay=${payMode})`);
  });
}
