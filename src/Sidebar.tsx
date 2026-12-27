import { t, t as tr } from './lang'
import { Stories } from './Social'
import { Globe } from 'lucide-react'
import {
  Archive, ArchiveRestore, ChevronUp, ChevronDown, ShieldCheck, Bell,
  BellOff,
  CircleHelp,
  FolderOpen,
  Info,
  Keyboard,
  Link2,
  LockKeyhole,
  LogOut,
  Megaphone,
  MessageCircle,
  MonitorSmartphone,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Plus,
  Radio,
  Settings,
  SquarePen,
  UserRound,
  UserRoundPlus,
  Users,
  Video,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { day, label, last, onlineMode, peer, preview, time, unread } from './model'
import type { Section } from './ui'
import { Avatar, Bird, Checks, Empty, Finder, Icon, moment, personFor, Row, useApp, Verify } from './ui'
export const settings = [
  { id: 'profile', name: 'Мой профиль', icon: UserRound },
  { id: 'invite', name: 'Пригласить друзей', icon: Link2, line: true },
  { id: 'notifications', name: 'Уведомления', icon: Bell },
  { id: 'privacy', name: 'Безопасность', icon: LockKeyhole },
  { id: 'devices', name: 'Устройства', icon: MonitorSmartphone, line: true },
  { id: 'appearance', name: 'Оформление', icon: Palette },
  { id: 'language', name: 'Язык приложения', icon: Globe },
  { id: 'keys', name: 'Сочетания клавиш', icon: Keyboard, line: true },
  { id: 'help', name: 'Помощь', icon: CircleHelp },
  { id: 'about', name: 'О приложении', icon: Info },
]
export function Sidebar() {
  const {
    data,
    me,
    open,
    go,
    section,
    select,
    nav,
    offline,
    typing,
    prefs,
    update,
    toast,
    history,
    call,
    person,
    dm,
    logout,
  } = useApp()
  const [q, set] = useState(''),
    [menu, toggle] = useState(false),
    dropdown = useRef<HTMLDivElement>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const gesture = useRef<{ y: number; moved: boolean } | null>(null)
  const archived = prefs.archived || []
  const restore = (id: string) => {
    update({ archived: archived.filter((x) => x !== id) })
    toast('Чат возвращён')
  }
  const term = q.toLocaleLowerCase().trim().replace(/^@/, '')
  const rooms = [...data.rooms].sort((a, b) => last(b) - last(a))
  const archiveRooms = rooms.filter((r) => archived.includes(r.id))
  const news = rooms.filter((x) => !archived.includes(x.id) && unread(x, me) > 0)
  const isNormal = ['all', 'new', 'channels'].includes(section)
  const list = rooms
    .filter((r) => !archived.includes(r.id))
    .filter((r) =>
      section === 'channels'
        ? r.kind === 'channel'
        : section === 'new'
          ? unread(r, me) || r.id === nav.id
          : true,
    )
    .filter(
      (r) =>
        !term ||
        label(data, r, me).toLowerCase().includes(term) ||
        (r.handle || '').includes(term) ||
        (r.kind === 'dm' && (person(peer(r, me)).handle || '').includes(term)) ||
        r.msgs.some((m) => preview(m).toLowerCase().includes(term)),
    )
  const people = data.people
    .filter((p) => p.id !== 'share' && p.id !== me && (p.name + ' ' + p.handle).toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  const buttons: [Section, string, typeof MessageCircle, number?][] = [
    ['all', 'Все', MessageCircle, news.length],
    ['new', 'Новые', FolderOpen, news.length],
    ['channels', 'Каналы', Radio, news.filter((r) => r.kind === 'channel').length],
    ['contacts', 'Контакты', Users],
    ['calls', 'Звонки', Phone],
    ['settings', 'Настройки', Settings],
  ]
  useEffect(() => {
    set('')
    toggle(false)
    setArchiveOpen(false)
  }, [section])
  useEffect(() => {
    if (!menu) return
    const off = (e: PointerEvent) => {
      if (!dropdown.current?.contains(e.target as Node)) toggle(false)
    }
    window.addEventListener('pointerdown', off)
    return () => window.removeEventListener('pointerdown', off)
  }, [menu])
  const self = person(me)
  const create = (page: 'new-group' | 'new-dm' | 'new-channel') => {
    toggle(false)
    go(page)
  }
  return (
    <>
      <nav className="rail">
        <button
          type="button"
          className="homebird"
          title={tr('О Share')}
          onClick={() => {
            select('settings')
            go('settings', undefined, 'about')
          }}
        >
          <Bird size={39} motion={prefs.motion} />
        </button>
        {buttons.map(([s, name, I, n]) => (
          <button
            type="button"
            key={s}
            onClick={() => {
              set('')
              select(s)
            }}
            className={'navitem nav-' + s + (s === section ? ' current' : '')}
            aria-current={s === section ? 'page' : undefined}
          >
            <span>
              <I
                size={23}
                strokeWidth={2.1}
                fill={s === section && s !== 'channels' ? 'currentColor' : 'none'}
              />
              {!!n && <b>{n}</b>}
            </span>
            <small>{t(name)}</small>
          </button>
        ))}
      </nav>
      <aside className="sidebar">
        <div className="sidehead">
          <h1>{t(section === 'all' ? 'Чаты' : buttons.find((b) => b[0] === section)?.[1] || '')}</h1>
          {isNormal && <Stories />}
          {offline && <span className="offline">{tr('Подключение…')}</span>}
          {section !== 'settings' && (
            <div className="newwrap" ref={dropdown}>
              <Icon
                title={tr('Создать')}
                className={'plus ' + (menu ? 'rotate' : '')}
                onClick={() => toggle(!menu)}
              >
                <Plus size={20} strokeWidth={2.6} />
              </Icon>
              {menu && (
                <div className="pop addpop">
                  <Row
                    title={tr('Новый чат')}
                    icon={<SquarePen />}
                    onClick={() => create('new-dm')}
                    extra={null}
                  />
                  <Row
                    title={tr('Создать группу')}
                    icon={<Users />}
                    onClick={() => create('new-group')}
                    extra={null}
                  />
                  <Row
                    title={tr('Создать канал')}
                    icon={<Megaphone />}
                    onClick={() => create('new-channel')}
                    extra={null}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        {section !== 'settings' && (
          <div className="sidesearch">
            <Finder value={q} onInput={set} placeholder={tr('Найти')} />
          </div>
        )}
        <div className="sidelist" key={section}>
          {isNormal &&
            list.map((r) => {
              const p = personFor(data, r, me),
                lastMsg = r.msgs.at(-1),
                n = unread(r, me)
              const match = term
                ? r.msgs
                    .slice()
                    .reverse()
                    .find((m) => preview(m).toLowerCase().includes(term))
                : undefined
              const m = match || lastMsg,
                mine = m?.by === me
              const seen =
                r.kind === 'saved' || Object.entries(r.seen).some(([x, t]) => x !== me && t >= (m?.at || 0))
              return (
                <button
                  key={r.id}
                  className={'chatrow ' + (nav.id === r.id ? 'selected' : '')}
                  onClick={() => open(r.id, match?.id)}
                >
                  <Avatar p={p} size={56} dot={r.kind === 'dm'} />
                  <span className="rowtext">
                    <b>
                      <span>{['service', 'saved'].includes(r.kind) ? t(p.name) : p.name}</span>
                      {(r.kind === 'service' || p.verified) && <Verify />}
                      {prefs.muted.includes(r.id) && <BellOff size={15} />}
                    </b>
                    <span className={'excerpt ' + (typing[r.id] ? 'typing' : '')}>
                      {typing[r.id] ? (
                        'печатает…'
                      ) : (
                        <>
                          {r.kind === 'group' && m && (
                            <strong>{mine ? 'Вы' : person(m.by).name.split(' ')[0]}: </strong>
                          )}
                          {(r.id === 'share-news' || !m ? t(preview(m)) : preview(m)).replace(/\s+/g, ' ')}
                        </>
                      )}
                    </span>
                  </span>
                  <span className="rowmeta">
                    <span>
                      {mine && <Checks read={seen} />}
                      {moment(m?.at || r.created)}
                    </span>
                    {n > 0 && <b className={prefs.muted.includes(r.id) ? 'quiet' : ''}>{n}</b>}
                  </span>
                </button>
              )
            })}
          {isNormal && !list.length && (
            <Empty
              title={term ? 'Ничего не нашли' : section === 'new' ? 'Всё прочитано' : 'Пока нет каналов'}
              sub={
                term
                  ? 'Попробуйте изменить запрос'
                  : section === 'new'
                    ? 'Здесь будут новые сообщения'
                    : 'Нажмите «+», чтобы создать канал'
              }
            />
          )}
          {section === 'settings' && (
            <div className="settingslist">
              {settings.map(({ id, name, icon: I, line }) => (
                <div key={id}>
                  <Row
                    title={id === 'profile' ? self.name : t(name)}
                    sub={id === 'profile' ? '@' + self.handle : undefined}
                    icon={id === 'profile' ? <Avatar p={self} size={54} /> : <I />}
                    onClick={() => go('settings', undefined, id)}
                    className={id === 'invite' ? 'invite' : ''}
                    active={id === nav.topic}
                  />
                  {line && <hr />}
                </div>
              ))}
              {data.admin && <Row title="Управление Share" icon={<ShieldCheck />} onClick={() => go('settings', undefined, 'admin')} active={nav.topic === 'admin'} />}
              <hr />
              <Row
                title={tr('Выйти из аккаунта')}
                className="danger"
                icon={<LogOut />}
                onClick={logout}
                extra={null}
              />
            </div>
          )}
          {section === 'contacts' && (
            <>
              <Row
                title={tr('Добавить контакт')}
                icon={<UserRoundPlus />}
                onClick={() => create('new-dm')}
                className="blue"
              />
              {people.map((p) => (
                <Row
                  key={p.id}
                  title={p.name}
                  icon={<Avatar p={p} dot />}
                  sub={p.online ? 'В сети' : '@' + p.handle}
                  onClick={() => dm(p.id)}
                  extra={null}
                />
              ))}
              {!people.length && (
                <Empty title={tr('Нет контактов')} sub={tr('Найдите собеседника по имени пользователя')} />
              )}
            </>
          )}
          {section === 'calls' && (
            <>
              <Row
                title={tr('Новый звонок')}
                icon={<Phone />}
                onClick={() => go('new-dm', undefined, 'call')}
                className="blue"
              />
              {history
                .filter((c) => person(c.person).name.toLowerCase().includes(term))
                .map((c) => (
                  <Row
                    key={c.at}
                    title={person(c.person).name}
                    icon={<Avatar p={person(c.person)} />}
                    sub={
                      <>
                        {c.incoming ? <PhoneIncoming size={14} /> : <PhoneOutgoing size={14} />} {day(c.at)} в{' '}
                        {time(c.at)}
                      </>
                    }
                    onClick={() => call(c.person, c.video)}
                    extra={c.video ? <Video /> : <Phone size={20} />}
                  />
                ))}
              {!history.length && (
                <Empty
                  icon={<Phone />}
                  title={tr('Пока нет звонков')}
                  sub={tr('Выберите контакт для звонка')}
                />
              )}
            </>
          )}
        </div>
        {isNormal && (
          <section className={'archive-sheet' + (archiveOpen ? ' expanded' : '') + (drag !== null ? ' dragging' : '')}
            style={drag === null ? undefined : { '--archive-drag': drag + 'px' } as React.CSSProperties}>
            <button type="button" className="archive-handle" aria-expanded={archiveOpen}
              onPointerDown={(e) => {
                gesture.current = { y: e.clientY, moved: false }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (!gesture.current) return
                const dy = e.clientY - gesture.current.y
                if (Math.abs(dy) > 7) gesture.current.moved = true
                if (gesture.current.moved) setDrag(archiveOpen ? Math.max(0, dy) : Math.min(0, dy))
              }}
              onPointerUp={(e) => {
                const g = gesture.current
                if (g?.moved) setArchiveOpen(archiveOpen ? e.clientY - g.y < 55 : g.y - e.clientY > 55)
                else setArchiveOpen((v) => !v)
                gesture.current = null
                setDrag(null)
              }}
              onPointerCancel={() => { gesture.current = null; setDrag(null) }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setArchiveOpen((v) => !v) } }}>
              <span className="archive-grabber" />
              <Archive size={23} />
              <span>Архив чатов <small>{archiveRooms.length ? archiveRooms.length + ' чатов' : 'Потяните вверх'}</small></span>
              {archiveOpen ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
            </button>
            {archiveOpen && <div className="archive-list">
              {!archiveRooms.length ? <Empty icon={<Archive size={32} />} title="Архив пуст" sub="В меню чата выберите «В архив»" /> :
                archiveRooms.map((r) => <div className="archive-row" key={r.id}>
                  <button type="button" className="archive-room" onClick={() => { setArchiveOpen(false); open(r.id) }}>
                    <Avatar p={personFor(data, r, me)} size={49} />
                    <span><b>{label(data,r,me)}</b><small>{preview(r.msgs.at(-1))}</small></span>
                    {!!unread(r,me) && <em>{unread(r,me)}</em>}
                  </button>
                  <Icon title="Вернуть из архива" onClick={() => restore(r.id)}><ArchiveRestore size={20} /></Icon>
                </div>)}
            </div>}
          </section>
        )}
      </aside>
    </>
  )
}
