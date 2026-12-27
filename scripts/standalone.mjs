import { build } from 'esbuild'
await build({
  entryPoints: ['server/standalone.ts'],
  platform: 'node',
  bundle: true,
  format: 'esm',
  target: 'node22',
  outfile: 'dist/share.mjs',
})
