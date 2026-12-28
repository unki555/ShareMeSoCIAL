import { t, t as tr } from './lang'
import { HandleField } from './Auth'
import { Verify } from './ui'
import {
  Bell,
  BellOff,
  Check,
  Copy,
  Ellipsis,
  LogOut,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  UserRoundPlus,
  Video,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Person, Room } from './model'
import { onlineMode, uid } from './model'
import { api } from './store'
import {
  Avatar,
  Dialog,
  FileView,
  Finder,
  Icon,
  Panel,
  personFor,
  PhotoPicker,
  RichText,
  Row,
  status,
  useApp,
} from './ui'
function Contacts({
  choose,
  except = [],
  multi = false,
  chosen = [],
}: {
  choose: (p: Person) => void
  except?: string[]
  multi?: boolean
  chosen?: string[]
}) {
  const { data, me, request, open } = useApp()
  const [s, input] = useState(''),
    [other, result] = useState<Person>(),
    [found, roomResult] = useState<Room>(),
    [searching, busy] = useState(false)
  const term = s.trim().replace(/^@/, '').toLowerCase()
  useEffect(() => {
    let ok = true
    result(undefined)
    roomResult(undefined)
    busy(false)
    if (!onlineMode || !/^[a-z][a-z0-9_]{2,23}$/.test(term)) return
    busy(true)
    const t = setTimeout(
      () =>
        api('find', { id: term })
          .then((p) => {
            if (ok) {
              result(p.user)
              roomResult(p.room)
            }
          })
          .catch(() => {})
          .finally(() => {
            if (ok) busy(false)
          }),
      260,
    )
    return () => {
      ok = false
      clearTimeout(t)
    }
  }, [term])
  const all = [...data.people]
  if (other && !all.some((p) => p.id === other.id)) all.unshift(other)
  const shown = all.filter(
    (p) => ![...except, me, 'share'].includes(p.id) && (p.name + ' ' + p.handle).toLowerCase().includes(term),
  )
  return (
    <>
      <Finder value={s} onInput={input} placeholder={tr('Имя пользователя')} autoFocus />
      <div className="card contact-results">
        {found && !multi && (
          <Row
            title={
              <>
                {found.title}
                {found.verified && <Verify />}
              </>
            }
            icon={<Avatar p={{ id: found.id, name: found.title, photo: found.photo }} />}
            sub={'@' + found.handle + (found.kind==='channel'?' · Канал':' · Группа')}
            extra={<span className="join-label">{found.kind==='channel'?'Подписаться':'Вступить'}</span>}
            onClick={async () => {
              const id = await request('join', { handle: found.handle })
              if (id) open(id)
            }}
          />
        )}
        {shown.map((p) => (
          <Row
            key={p.id}
            title={
              <>
                {p.name}
                {p.verified && <Verify />}
              </>
            }
            icon={<Avatar p={p} dot />}
            sub={'@' + p.handle}
            onClick={() => {
              choose(p)
              if (multi) input('')
            }}
            extra={
              multi ? (
                <span className={'radio ' + (chosen.includes(p.id) ? 'checked' : '')}>
                  {chosen.includes(p.id) && <Check size={16} />}
                </span>
              ) : null
            }
          />
        ))}
      </div>
      {!shown.length && (!found || multi) && (
        <p className="hint">
          {searching
            ? 'Поиск…'
            : term
              ? 'Ничего не нашли. Проверьте имя пользователя.'
              : onlineMode
                ? 'Введите точное имя, например @anna.'
                : 'В списке больше нет контактов.'}
        </p>
      )}
    </>
  )
}
export function NewChat() {
  const { dm, nav, call, data } = useApp()
  return (
    <Panel title={nav.topic === 'call' ? 'Новый звонок' : 'Новый чат'}>
      <Contacts
        choose={(p) =>
          nav.topic === 'call' && data.people.some((x) => x.id === p.id) ? call(p.id) : dm(p.id)
        }
      />
    </Panel>
  )
}
export function RoomEditor({ room }: { room?: Room }) {
  const { run, open, back, nav } = useApp()
  const editing = nav.page === 'edit-room',
    isAdd = nav.page === 'add',
    channel = nav.page === 'new-channel' || room?.kind === 'channel'
  const [handle, username] = useState(room?.handle || ''),
    [title, name] = useState(editing ? room!.title : ''),
    [description, about] = useState(editing ? room!.about || '' : ''),
    [photo, set] = useState(editing ? room?.photo : ''),
    [users, choose] = useState<Person[]>([]),
    [busy, wait] = useState(false)
  const text = channel ? 'канал' : 'группу'
  const action = t(isAdd ? 'Добавить участников' : editing ? 'Сохранить' : 'Создать ' + text)
  const add = (p: Person) =>
    choose(users.some((a) => a.id === p.id) ? users.filter((x) => x.id !== p.id) : [...users, p])
  async function send() {
    if (busy) return
    wait(true)
    const id = room?.id || uid()
    const u = users.map((p) => p.id)
    const opts = { room: id, handle, title: title.trim(), about: description.trim(), photo }
    const ok = await run(
      isAdd
        ? { room: id, op: 'add', users: u }
        : editing
          ? { ...opts, op: 'room' }
          : { ...opts, op: 'create', kind: channel ? 'channel' : 'group', users: u },
    )
    if (ok) {
      if (isAdd || editing) back()
      else open(id)
    }
    wait(false)
  }
  return (
    <Panel
      title={editing ? 'Изменить ' + text : action}
      foot={
        <div className="foot">
          <button className="cta" disabled={busy || (isAdd ? !users.length : !title.trim())} onClick={send}>
            {isAdd&&users.length?`${action} (${users.length})`:action}
          </button>
          <button className="cta neutral" onClick={back}>
            {editing || isAdd ? 'Отмена' : 'Не создавать'}
          </button>
        </div>
      }
    >
      {!isAdd && (
        <div className="roomedit">

          <PhotoPicker value={photo} change={set} />
          <label className="fieldbox room-title-field">
            <input aria-label={tr('Название')}
              placeholder={tr('Название')}
              maxLength={200}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
            <small>{title.length}/200</small>
          </label>
          <HandleField
            value={handle}
            original={room?.handle}
            optional={!room?.handle}
            onChange={username}
            locked={room?.id === 'share-news'}
          />
          <label className="fieldbox">
            <textarea
              placeholder={tr('Описание')}
              maxLength={400}
              value={description}
              onChange={(e) => about(e.target.value)}
            />
            <small>{description.length}/400</small>
          </label>
        </div>
      )}
      {(isAdd || (!editing && !channel)) && (
        <div className="peoplePicker">
          {!isAdd && <h4>{tr('Участники')}</h4>}
          {users.length > 0 && (
            <div className="chips">
              {users.map((p) => (
                <button key={p.id} onClick={() => add(p)}>
                  {p.name} ×
                </button>
              ))}
            </div>
          )}
          <Contacts multi except={room?.members} chosen={users.map((p) => p.id)} choose={add} />
        </div>
      )}
    </Panel>
  )
}
export function Details({ room: r }: { room?: Room }) {
  const { me, data, nav, open, prefs, update, call, person, dm, go, toast, confirm, run } = useApp()
  const user = nav.page === 'user',
    p = user ? person(nav.id!) : personFor(data, r!, me)
  const priv = user || r?.kind === 'dm',
    grp = r?.kind === 'group' || r?.kind === 'channel',
    owner = r?.owner === me,
    system = r?.kind === 'service'
  const [menu, pop] = useState(false),
    [tab, select] = useState(0),
    [s, filter] = useState('')
  const tabs = [grp ? 'Участники' : 'Общие чаты', 'Медиа', 'Файлы', 'Голосовые', 'Ссылки']
  const muted = r && prefs.muted.includes(r.id)
  const role = r?.kind === 'channel' ? 'подписчиков' : 'участников'
  const common = data.rooms.filter((x) => ['group', 'channel'].includes(x.kind) && x.members.includes(p.id))
  const members = (r?.members || []).map(person).filter((a) => a.name.toLowerCase().includes(s.toLowerCase()))
  const msgs = (r?.msgs || [])
    .slice()
    .reverse()
    .filter((m) =>
      tab === 1
        ? m.file && ['image', 'video'].includes(m.file.kind)
        : tab === 2
          ? m.file?.kind === 'file'
          : tab === 3
            ? m.file?.kind === 'voice'
            : tab === 4
              ? /https?:\/\//i.test(m.text)
              : false,
    )
  const title = priv ? p.name : r?.title
  const mutedSwitch = () => {
    if (!r) return
    update({ muted: muted ? prefs.muted.filter((id) => id !== r.id) : [...prefs.muted, r.id] })
    toast(muted ? 'Уведомления включены' : 'Уведомления выключены')
  }
  const callType = nav.topic === 'phone' || nav.topic === 'video'
  const chat = () => (p.id === me && user ? go('settings', undefined, 'profile') : r ? open(r.id) : dm(p.id))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText('@' + p.handle)
      toast('Скопировано')
    } catch {
      toast('Имя пользователя @' + p.handle)
    }
  }
  const showEdit = grp && owner && r?.id !== 'share-news'
  return (
    <Panel
      title={callType ? 'Кому позвонить?' : 'Инфо'}
      extra={
        showEdit && (
          <Icon title={tr('Изменить')} onClick={() => go('edit-room', r!.id)}>
            <Pencil size={20} />
          </Icon>
        )
      }
    >
      <div className="identity">
        <Avatar p={p} size={88} />
        <h3>
          {title}
          {(p.verified || system) && <Verify />}
        </h3>
        <span>{r ? status(data, r, me) : p.online ? 'В сети' : 'Не в сети'}</span>
      </div>
      {!callType && (
        <>
          <div className="actions">
            <button onClick={chat}>
              <MessageCircle />
              {user && p.id === me ? 'Профиль' : 'Чат'}
            </button>
            {priv && p.id !== me && (
              <>
                <button onClick={() => call(p.id)}>
                  <Phone />
                  {tr('Звонок')}
                </button>
                <button onClick={() => call(p.id, true)}>
                  <Video />
                  {tr('Видео')}
                </button>
              </>
            )}
            {grp && (
              <>
                <button onClick={() => go('info', r!.id, 'phone')}>
                  <Phone />
                  {tr('Звонок')}
                </button>
                <button onClick={() => go('info', r!.id, 'video')}>
                  <Video />
                  {tr('Видео')}
                </button>
              </>
            )}
            {r && <button onClick={mutedSwitch}>{muted ? <BellOff /> : <Bell />}Звук</button>}
            {!priv && (
              <button onClick={() => open(r!.id, 'find')}>
                <Search />
                {tr('Найти')}
              </button>
            )}
            {((!user && priv) || (grp && !owner)) && (
              <button onClick={() => pop(true)}>
                <Ellipsis />
                {tr('Ещё')}
              </button>
            )}
          </div>
          {priv && (
            <div className="card">
              <Row
                title={<span className="blue">{'@' + p.handle}</span>}
                sub={tr('Имя пользователя')}
                icon={<UserRoundPlus />}
                onClick={copy}
                extra={<Copy size={18} className="blue" />}
              />
              {p.bio && <Row title={p.bio} sub={tr('О себе')} />}
            </div>
          )}
          {grp && r?.handle && (
            <div className="card">
              <Row
                title={'@' + r.handle}
                sub={t('Имя пользователя')}
                onClick={copy}
                extra={<Copy size={18} />}
              />
            </div>
          )}
          {r?.about && (
            <div className="card">
              <Row title={r.about} sub={tr('Описание')} />
            </div>
          )}
          {system && (
            <div className="card">
              <Row title={tr('Устройства')} onClick={() => go('settings', undefined, 'devices')} />
            </div>
          )}
        </>
      )}
      {!system && (
        <div className="card tabbox">
          {!callType && (
            <div className="tabs">
              {tabs.map((t, i) => (
                <button key={t} className={tab === i ? 'active' : ''} onClick={() => select(i)}>
                  {tr(t)}
                </button>
              ))}
            </div>
          )}
          {tab === 0 && grp && (
            <>
              <div className="innersearch">
                <Finder value={s} onInput={filter} />
              </div>
              {owner && !callType && (
                <Row
                  title={'Добавить ' + role}
                  icon={<UserRoundPlus />}
                  className="blue"
                  onClick={() => go('add', r!.id)}
                  extra={null}
                />
              )}
              {members
                .filter((p) => !callType || p.id !== me)
                .map((p) => (
                  <Row
                    key={p.id}
                    title={
                      <>
                        {p.name} {r?.owner === p.id && <em> · владелец</em>}
                      </>
                    }
                    icon={<Avatar p={p} size={40} />}
                    sub={p.online ? <span className="blue">{tr('В сети')}</span> : '@' + p.handle}
                    onClick={() => (callType ? call(p.id, nav.topic === 'video') : go('user', p.id))}
                    extra={callType ? <Phone /> : null}
                  />
                ))}
              {(!members.length || (callType && members.every((p) => p.id === me))) && (
                <p className="hint">{tr('Других участников нет')}</p>
              )}
            </>
          )}
          {tab === 0 &&
            !grp &&
            (common.length ? (
              common.map((r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  icon={<Avatar p={personFor(data, r, me)} />}
                  onClick={() => open(r.id)}
                />
              ))
            ) : (
              <p className="hint">{tr('Общих чатов не найдено')}</p>
            ))}
          {tab !== 0 &&
            (msgs.length ? (
              <div className={'medialist ' + (tab === 1 ? 'gallery' : '')}>
                {msgs.map((m) => (
                  <div key={m.id}>
                    {tab === 4 ? <RichText text={m.text} /> : m.file && <FileView f={m.file} />}
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint">{tr('Здесь пока пусто')}</p>
            ))}
        </div>
      )}
      {menu && (
        <Dialog title={p.name} close={() => pop(false)}>
          {priv ? (
            <>
              <Row title={tr('Скопировать имя')} icon={<Copy />} onClick={copy} />
              <Row title={tr('Поиск в чате')} icon={<Search />} onClick={() => open(r!.id, 'find')} />
            </>
          ) : (
            <Row
              title={tr('Покинуть чат')}
              className="danger"
              icon={<LogOut />}
              onClick={() =>
                confirm(
                  'Покинуть чат?',
                  'Вы перестанете получать новые сообщения.',
                  async () => {
                    if (await run({ op: 'leave', room: r!.id })) go('list')
                  },
                  'Покинуть',
                )
              }
            />
          )}
        </Dialog>
      )}
    </Panel>
  )
}
