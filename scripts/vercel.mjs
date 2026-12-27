import { build } from 'esbuild'
await build({
  entryPoints: ['server/vercel.ts'],
  platform: 'node',
  bundle: true,
  format: 'esm',
  target: 'node22',
  outfile: 'runtime/share.mjs',
  minify: true,
  legalComments: 'none',
})
