import { t, t as tr } from './lang'
import { Stories } from './Social'
import { Globe } from 'lucide-react'
import {
  Archive, ArchiveRestore, ArrowLeft, ChevronRight, Search, ShieldCheck, Bell,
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
import { day, label, last, onlineMode, peer, preview, time, unread, validHandle } from './model'
import type { Person, Room } from './model'
import { api } from './store'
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
    request,
    confirm,
    logout,
  } = useApp()
  const [q, set] = useState(''),
    [menu, toggle] = useState(false),
    dropdown = useRef<HTMLDivElement>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [remote, setRemote] = useState<{term:string; user?:Person; room?:Pick<Room,'id'|'title'|'photo'|'kind'|'handle'|'verified'>; status:'loading'|'done'|'error'}>()
  const [opening, setOpening] = useState(false)
  const archived = prefs.archived || []
  const restore = (id: string) => {
    update({ archived: archived.filter((x) => x !== id) })
    toast('Чат возвращён')
  }
  const term = q.toLocaleLowerCase().trim().replace(/^@/, '')
  const rooms = [...data.rooms].sort((a, b) => last(b) - last(a))
  const archiveRooms = rooms.filter((r) => archived.includes(r.id))
  const archiveUnread = archiveRooms.reduce((n,r) => n + unread(r,me),0)
  const archiveNames = archiveRooms.map(r => label(data,r,me)).join(', ')
  const filteredArchive = archiveRooms.filter(r => !term || label(data,r,me).toLowerCase().includes(term) || r.msgs.some(m=>preview(m).toLowerCase().includes(term)))
  const news = rooms.filter((x) => !archived.includes(x.id) && unread(x, me) > 0)
  const isNormal = ['all', 'new', 'channels'].includes(section)
  const globalSearch = !archiveOpen && (isNormal || section === 'contacts') && validHandle(term)
  useEffect(() => {
    if (!onlineMode || !globalSearch) { setRemote(undefined); return }
    let live=true
    setRemote({term,status:'loading'})
    const timer=window.setTimeout(async()=>{
      try {
        const response=await api('find',{id:term})
        if(live) setRemote({term,status:'done',user:response.user,room:response.room})
      } catch {
        if(live) setRemote({term,status:'error'})
      }
    },220)
    return ()=>{live=false;clearTimeout(timer)}
  },[term,globalSearch])
  const matchGlobal = remote?.term === term ? remote : undefined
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
  const globalRoom = matchGlobal?.room && ['channel','group'].includes(matchGlobal.room.kind) ? matchGlobal.room : undefined
  const globalPerson = matchGlobal?.user?.id !== me ? matchGlobal?.user : undefined
  const hasGlobal = !!globalRoom || !!globalPerson
  async function openGlobalRoom() {
    if(!globalRoom || opening) return
    const existing = data.rooms.find(r=>r.id===globalRoom.id)
    if(existing) { open(existing.id); return }
    if(!globalRoom.handle) return
    confirm(globalRoom.kind==='channel'?'Открыть канал?':'Открыть группу?', 'Вы присоединитесь к @'+globalRoom.handle+'.', async()=>{
      setOpening(true)
      try {const id=await request('join',{handle:globalRoom.handle});if(id)open(id)}
      finally {setOpening(false)}
    },'Открыть')
  }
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
      <nav className="rail" style={{'--nav-slot': section==='contacts'?0:section==='calls'?1:section==='settings'?3:2} as React.CSSProperties}>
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
              setArchiveOpen(false)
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
            <small>{t(s === 'all' ? 'Чаты' : name)}</small>
          </button>
        ))}
        <button type="button" className="mobile-search-nav" title="Поиск" aria-label="Поиск" onClick={()=>{ select('all'); setArchiveOpen(false); setTimeout(()=>document.querySelector<HTMLInputElement>('.sidesearch input')?.focus(),50) }}><Search size={25}/></button>
      </nav>
      <aside className="sidebar">
        <div className="sidehead">
          {archiveOpen && <Icon title="Назад к чатам" className="archive-back" onClick={()=>{setArchiveOpen(false);set('')}}><ArrowLeft size={22}/></Icon>}
          <h1>{archiveOpen ? 'Архив чатов' : t(section === 'all' ? 'Чаты' : buttons.find((b) => b[0] === section)?.[1] || '')}</h1>
          {isNormal && !archiveOpen && <Stories />}
          {offline && <span className="offline">{tr('Подключение…')}</span>}
          {!archiveOpen && section !== 'settings' && (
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
            <Finder value={q} onInput={set} placeholder={archiveOpen ? 'Поиск в архиве' : 'Поиск по имени или @username'} />
          </div>
        )}
        {isNormal && !archiveOpen && <div className="mobile-chat-filters" aria-label="Разделы чатов">
          {(['all','new','channels'] as Section[]).map((id,i)=><button type="button" key={id} className={section===id?'active':''} onClick={()=>select(id)}>{['Все','Новые','Каналы'][i]}</button>)}
        </div>}
        <div className={'sidelist'+(archiveOpen?' archive-screen':'')} key={section+(archiveOpen?'-archive':'')}>
          {isNormal && !archiveOpen && section === 'all' && !term && <button type="button" className="chatrow archive-entry" onClick={()=>{setArchiveOpen(true);set('')}}>
            <span className="archive-avatar"><Archive size={28} strokeWidth={2.2}/></span>
            <span className="rowtext"><b><span>Архив чатов</span></b><span className="archive-description">{archiveNames || 'Чаты, которые вы убрали из списка'}</span></span>
            <span className="archive-meta">{archiveUnread > 0 ? <b>{archiveUnread}</b> : <ChevronRight size={19}/>}</span>
          </button>}
          {isNormal && archiveOpen && (
            filteredArchive.length ? filteredArchive.map(r=><div key={r.id} className="archive-row"><button type="button" className="archive-room" onClick={()=>open(r.id)}><Avatar p={personFor(data,r,me)} size={55}/><span><b>{label(data,r,me)}</b><small>{preview(r.msgs.at(-1))}</small></span>{unread(r,me)>0&&<em>{unread(r,me)}</em>}</button><Icon title="Вернуть из архива" onClick={()=>restore(r.id)}><ArchiveRestore size={20}/></Icon></div>) : <Empty icon={<Archive size={31}/>} title={term?'Ничего не нашли':'Архив пуст'} sub={term?'Измените запрос':'Откройте меню чата и выберите «В архив»'}/>
          )}
          {isNormal && !archiveOpen &&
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
          {globalSearch && (
            <section className="global-search" aria-label="Глобальный поиск">
              <h3>Глобальный поиск</h3>
              {(!matchGlobal || matchGlobal.status==='loading') && <p className="global-search-status">Поиск по @username…</p>}
              {matchGlobal?.status==='error' && <p className="global-search-status">Нет связи с сервером. Повторите поиск.</p>}
              {globalPerson && <Row title={<>{globalPerson.name}{globalPerson.verified&&<Verify/>}</>} sub={'@'+globalPerson.handle+' · Пользователь'} icon={<Avatar p={globalPerson} size={50}/>} onClick={()=>dm(globalPerson.id)} extra={<MessageCircle size={20}/>}/>}
              {globalRoom && <Row title={<>{globalRoom.title}{globalRoom.verified&&<Verify/>}</>} sub={'@'+globalRoom.handle+' · '+(globalRoom.kind==='channel'?'Канал':'Группа')} icon={<Avatar p={{id:globalRoom.id,name:globalRoom.title,photo:globalRoom.photo}} size={50}/>} onClick={openGlobalRoom} extra={<ChevronRight size={20}/>}/>}
              {matchGlobal?.status==='done'&&!hasGlobal&&<p className="global-search-status">Пользователь или канал с таким именем не найден.</p>}
            </section>
          )}
          {isNormal && !archiveOpen && !list.length && !globalSearch && (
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
      </aside>
    </>
  )
}
