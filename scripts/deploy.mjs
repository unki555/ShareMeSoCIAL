import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const windows = process.platform === 'win32'
function launch(cmd, args = [], options = {}) {
  const child = spawnSync(cmd, args, { encoding: 'utf8', stdio: 'inherit', ...options })
  if (child.error) throw child.error
  return child
}
function vc(args, options = {}) {
  const all = ['--yes', 'vercel@69.10.0', ...args]
  if (!all.every((s) => /^[A-Za-z0-9._@-]+$/.test(s))) throw new Error('Проверьте параметры Vercel')
  const result = windows
    ? launch(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npx.cmd', ...all], options)
    : launch('npx', all, options)
  if (result.status !== 0)
    throw Error('Vercel остановил команду ' + args[0] + '. После исправления запустите ещё раз.')
  return result.stdout
}
async function main() {
  const identity = JSON.parse(vc(['whoami', '--json'], { stdio: ['ignore', 'pipe', 'inherit'] }))
  if (identity.loggedIn === false) vc(['login'])
  const project = 'sharemesocial-qy6n'
  const origin = 'https://sharemesocial-qy6n.vercel.app'
  const scope = 'yyhyh7yyhyh7yhyhus-projects'
  console.log('Обновляю ' + origin)
  vc(['deploy', '--prod', '--yes', '--project', project, '--scope', scope])
  const h = await fetch(origin + '/api/health', { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!h.ok || !(await h.json()).ready) throw Error('Проверьте ' + origin + '/api/health')
  const r = await fetch(origin + '/api/check', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'crown' }),
  })
  if (!r.ok || !(await r.json()).owner) throw Error('Проверьте запросы к Supabase')
  console.log('Share подключён к Supabase. ' + origin)
}
try {
  await main()
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
