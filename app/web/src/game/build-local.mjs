// Bundle the isolated player as one file, without touching the host build directory.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: cwd,
  entryPoints: ['play.tsx'],
  define: { 'process.env.NODE_ENV': '"production"' },
  bundle: true,
  format: 'iife',
  jsx: 'automatic',
  target: 'es2022',
  legalComments: 'inline',
  minify: true,
  write: false,
  outdir: 'dist',
});
const source = (extension) => outputFiles.find((file) => file.path.endsWith(extension)).text;
const template = await readFile(new URL('play.html', import.meta.url), 'utf8');
const html = template
  .replace('</head>', () => '<style>' + source('.css') + '</style></head>')
  .replace(
    '<script type="module" src="./play.tsx"></script>',
    () => '<script>' + source('.js') + '</script>',
  );
await mkdir(new URL('dist/', import.meta.url), { recursive: true });
await writeFile(new URL('dist/SnackSnake.html', import.meta.url), html);
