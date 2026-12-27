import { randomBytes, createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
if (!existsSync('.env')) {
  const token = randomBytes(32).toString('hex')
  writeFileSync('.env', 'SHARE_DB_TOKEN=' + token + '\nSHARE_ORIGIN=http://localhost:3000\nPORT=3000\n', {
    flag: 'wx',
    mode: 0o600,
  })
}
const token = readFileSync('.env', 'utf8').match(/^SHARE_DB_TOKEN=([a-f0-9]{64})\s*$/m)?.[1]
if (!token) throw Error('Укажите SHARE_DB_TOKEN в .env или перенесите существующий .env перед запуском.')
const fp = createHash('sha256').update(token).digest('hex')
const grant =
  "insert into share_data.servers(server_id,fingerprint) values ('node-" +
  fp.slice(0, 16) +
  "','" +
  fp +
  "') on conflict do nothing;\n"
writeFileSync('Share-Server.sql', grant)
console.log(
  'Выполните Share-Server.sql в SQL Editor для доступа этого сервера к готовой базе Share. Оставьте .env только на сервере.',
)
