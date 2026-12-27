import { build } from 'esbuild'
await build({
  entryPoints: ['server/standalone.ts'],
  platform: 'node',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  bundle: true,
  format: 'esm',
  target: 'node22',
  outfile: 'dist/share.mjs',
})
