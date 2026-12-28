import { t, t as tr } from './lang'
import { Stories } from './Social'
import { Globe } from 'lucide-react'
import {
  Archive, ArchiveRestore, ArrowLeft, ChevronRight, Search, ShieldCheck, Bell, Check, Pencil, Trash2, FolderPlus, Bookmark, QrCode,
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
import { day, label, last, onlineMode, peer, preview, time, unread, validHandle, normalizeFolders, uid } from './model'
import type { ChatFolder, Person, Room } from './model'
import { api } from './store'
import type { Section } from './ui'
import { Avatar, Bird, Checks, Dialog, Empty, Finder, Icon, moment, personFor, Row, useApp, Verify } from './ui'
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
  const folders = normalizeFolders(prefs.folders)
  const [activeFolder,setActiveFolder] = useState('')
  const [folderDialog,setFolderDialog] = useState(false)
  const [editingFolder,setEditingFolder] = useState('')
  const [folderTitle,setFolderTitle] = useState('')
  const [folderRooms,setFolderRooms] = useState<string[]>([])
  const [folderQuery,setFolderQuery] = useState('')
  const swipe = useRef<{x:number;y:number}|null>(null)
  const selectedFolder = folders.find(f=>f.id===activeFolder)
  const folderTabs: {id:string;title:string}[] = [{id:'all',title:'Все'},{id:'new',title:'Новые'},{id:'channels',title:'Каналы'},...folders.map(({id,title})=>({id,title}))]
  const currentTab=selectedFolder?.id || section
  function selectFolder(id:string) {
    setArchiveOpen(false)
    set('')
    if(['all','new','channels'].includes(id)){setActiveFolder('');select(id as Section)}
    else {setActiveFolder(id);select('all')}
  }
  function editFolder(folder?: ChatFolder) {
    if (!folder && folders.length>=12){toast('Можно создать не более 12 папок');return}
    setEditingFolder(folder?.id||'')
    setFolderTitle(folder?.title||'')
    setFolderRooms(folder?.rooms||[])
    setFolderQuery('')
    setFolderDialog(true)
  }
  function saveFolder(){
    const title=folderTitle.trim()
    if(!title || title.length>32)return
    const id=editingFolder||uid()
    const value={id,title,rooms:[...new Set(folderRooms)]}
    update({folders:normalizeFolders(editingFolder?folders.map(f=>f.id===id?value:f):[...folders,value])})
    setFolderDialog(false)
    selectFolder(id)
    toast(editingFolder?'Папка обновлена':'Папка создана')
  }
  function removeFolder(){
    if(!editingFolder)return
    const id=editingFolder
    confirm('Удалить папку?', 'Чаты останутся, удалится только папка.',()=>{
      update({folders:folders.filter(f=>f.id!==id)})
      setFolderDialog(false)
      if(activeFolder===id)selectFolder('all')
      toast('Папка удалена')
    },'Удалить')
  }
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
    .filter(r => !selectedFolder || selectedFolder.rooms.includes(r.id))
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
    if(section!=='all')setActiveFolder('')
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
              setActiveFolder('')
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
        <button type="button" className="mobile-search-nav" title="Поиск" aria-label="Поиск" onClick={()=>{ select('all'); setActiveFolder(''); setArchiveOpen(false); setTimeout(()=>document.querySelector<HTMLInputElement>('.sidesearch input')?.focus(),50) }}><Search size={25}/></button>
      </nav>
      <aside className={'sidebar'+(section==='settings'?' settings-sidebar':'')}>
        <div className="sidehead">
          {archiveOpen && <Icon title="Назад к чатам" className="archive-back" onClick={()=>{setArchiveOpen(false);set('')}}><ArrowLeft size={22}/></Icon>}
          <h1>{archiveOpen ? 'Архив чатов' : t(section === 'all' ? 'Чаты' : buttons.find((b) => b[0] === section)?.[1] || '')}</h1>
          {isNormal && !archiveOpen && <button className="chat-self" aria-label="Мой профиль" title="Мой профиль" onClick={()=>select('settings')}><Avatar p={self} size={30}/></button>}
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
        {isNormal && !archiveOpen && !term && <Stories variant="strip"/>}
        {isNormal && !archiveOpen && <div className="folder-toolbar">
          <div className="chat-folder-tabs" aria-label="Папки чатов" role="tablist">
            {folderTabs.map(f=><button type="button" role="tab" aria-selected={f.id===currentTab} title={f.title} key={f.id} className={'folder-tab'+(f.id===currentTab?' active':'')} onClick={()=>selectFolder(f.id)}>{f.title}</button>)}
          </div>
          {selectedFolder&&<Icon className="folder-action" title="Изменить папку" onClick={()=>editFolder(selectedFolder)}><Pencil size={16}/></Icon>}
          <Icon className="folder-action" title="Создать папку" onClick={()=>editFolder()}><FolderPlus size={19}/></Icon>
        </div>}
        <div className={'sidelist'+(archiveOpen?' archive-screen':'')} key={section+activeFolder+(archiveOpen?'-archive':'')}
          onTouchStart={e=>{if(isNormal&&!archiveOpen&&!term&&e.touches.length===1){const t=e.touches[0];swipe.current={x:t.clientX,y:t.clientY}}}}
          onTouchEnd={e=>{const start=swipe.current;swipe.current=null;if(!start||!isNormal||archiveOpen||term)return;const t=e.changedTouches[0];const dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.7){const i=folderTabs.findIndex(f=>f.id===currentTab);const next=folderTabs[i+(dx<0?1:-1)];if(next)selectFolder(next.id)}}}
          onTouchCancel={()=>{swipe.current=null}}>
          {isNormal && !archiveOpen && section === 'all' && !selectedFolder && !term && <button type="button" className="chatrow archive-entry" onClick={()=>{setArchiveOpen(true);set('')}}>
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
              title={term ? 'Ничего не нашли' : selectedFolder ? 'В папке пока нет чатов' : section === 'new' ? 'Всё прочитано' : 'Пока нет каналов'}
              sub={
                term
                  ? 'Попробуйте изменить запрос'
                  : selectedFolder ? 'Нажмите карандаш, чтобы добавить чаты'
                  : section === 'new'
                    ? 'Здесь будут новые сообщения'
                    : 'Нажмите «+», чтобы создать канал'
              }
            />
          )}
          {section === 'settings' && (
            <div className="settingslist profile-home">
              <div className="profile-overview">
                <button className="profile-qr" title="QR-код профиля" aria-label="QR-код профиля" onClick={()=>go('settings',undefined,'invite')}><QrCode size={22}/></button>
                <button className="profile-edit-link" onClick={()=>go('settings',undefined,'profile')}>Изм.</button>
                <Avatar p={self} size={96}/>
                <h2>{self.name}{self.verified && <Verify/>}</h2>
                <p className="profile-handle">@{self.handle}</p>
                {!!self.bio && <p className="profile-bio">{self.bio}</p>}
              </div>
              <div className="settings-group">
                <Row title={t('Профиль')} icon={<UserRound/>} className="setting-row tone-blue" onClick={()=>go('settings',undefined,'profile')} active={nav.topic==='profile'}/>
                {data.rooms.some(r=>r.kind==='saved') && <Row title={t('Избранное')} icon={<Bookmark/>} className="setting-row tone-blue" onClick={()=>open(data.rooms.find(r=>r.kind==='saved')!.id)}/>}
                <Stories variant="profile"/>
              </div>
              {[['notifications','privacy','devices'],['appearance','language','keys'],['invite','help','about']].map((group,i)=><div className="settings-group" key={i}>
                {group.map(id=>{const s=settings.find(v=>v.id===id)!;const I=s.icon;const tone=id==='notifications'?'rose':id==='appearance'?'purple':id==='privacy'?'green':id==='devices'?'gray':id==='language'?'cyan':'blue';return <Row key={id} title={t(s.name)} icon={<I/>} className={'setting-row tone-'+tone} onClick={()=>go('settings',undefined,id)} active={id===nav.topic}/>})}
              </div>)}
              {data.admin && <div className="settings-group"><Row title="Управление Share" icon={<ShieldCheck />} className="setting-row tone-green" onClick={()=>go('settings',undefined,'admin')} active={nav.topic==='admin'}/></div>}
              <div className="settings-group"><Row title={tr('Выйти из аккаунта')} className="setting-row tone-rose danger" icon={<LogOut />} onClick={logout} extra={null}/></div>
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
      {folderDialog && <Dialog title={editingFolder?'Изменить папку':'Новая папка'} close={()=>setFolderDialog(false)}>
        <div className="folder-editor">
          <input className="field" placeholder="Название папки" aria-label="Название папки" value={folderTitle} onChange={e=>setFolderTitle(e.target.value)} maxLength={32} autoFocus/>
          <Finder value={folderQuery} onInput={setFolderQuery} placeholder="Найти чат"/>
          <div className="folder-picker">
            {rooms.filter(r=>!archived.includes(r.id)&&(!folderQuery||label(data,r,me).toLowerCase().includes(folderQuery.toLowerCase()))).map(r=><button type="button" key={r.id} className="folder-picker-row" aria-pressed={folderRooms.includes(r.id)} onClick={()=>setFolderRooms(ids=>ids.includes(r.id)?ids.filter(id=>id!==r.id):[...ids,r.id])}><Avatar p={personFor(data,r,me)} size={40}/><span>{label(data,r,me)}</span><i className={'folder-check'+(folderRooms.includes(r.id)?' selected':'')}>{folderRooms.includes(r.id)&&<Check size={16}/>}</i></button>)}
          </div>
          <div className="folder-editor-footer">
            {editingFolder&&<Icon className="danger" title="Удалить папку" onClick={removeFolder}><Trash2 size={20}/></Icon>}
            <button type="button" className="cta" disabled={!folderTitle.trim()} onClick={saveFolder}>Сохранить · {folderRooms.length}</button>
          </div>
        </div>
      </Dialog>}
    </>
  )
}
