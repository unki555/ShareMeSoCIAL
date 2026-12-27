import { build } from 'esbuild'
await build({
  entryPoints: ['server/vercel.ts'],
  platform: 'node',
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  bundle: true,
  format: 'esm',
  target: 'node22',
  outfile: 'runtime/share.mjs',
  minify: true,
  legalComments: 'none',
})
