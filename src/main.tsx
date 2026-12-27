import { t, t as tr } from './lang'
import { ArrowDownToLine, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SignIn } from './Auth'
import type { Dial } from './Calls'
import { Calls } from './Calls'
import { Chat } from './Chat'
import { Details, NewChat, RoomEditor } from './Details'
import { Settings } from './Settings'
import { Sidebar } from './Sidebar'
import './base.css'
import './chat.css'
import type { Attachment } from './model'
import { label, onlineMode, preview, uid } from './model'
import './panels.css'
import './next.css'
import './glass.css'
import './message-style.css'
import type { UserState } from './store'
import { api, loadUser, local, save, useSession } from './store'
import type { CallRecord, Nav, Page, Prefs, Section } from './ui'
import { AppContext, Bird, Brand, Dialog, Icon, prefsDefault } from './ui'
type Ask = { title: string; body: string; op: () => void; ok: string }
const small = () => window.matchMedia('(max-width:760px)').matches
function App({ initial, exit }: { initial: UserState; exit: () => void }) {
  const [note, notify] = useState(''),
    timer = useRef(0)
  function toast(s: string) {
    notify(t(s))
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 3100)
  }
  const session = useSession(initial, exit, toast)
  const { data, me, run } = session
  const key = 'prefs-' + me
  const [prefs, setPrefs] = useState<Prefs>(() => ({
    ...prefsDefault,
    ...local(key, {}),
    ...initial.data.preferences,
  }))
  const [section, tab] = useState<Section>('all'),
    [stack, set] = useState<Nav[]>([{ page: 'list' }])
  const [modal, ask] = useState<Ask>(),
    [media, show] = useState<Attachment>(),
    history = data.calls || []
  const dial = useRef<(d: Dial) => void>(() => {}),
    touch = useRef({ x: 0, y: 0 })
  const nav = stack.at(-1)!
  const room = data.rooms.find((x) => x.id === nav.id)
  const topic = nav.topic
  const pendingPrefs = useRef(0)
  const prefsRef = useRef(prefs)
  const prefsQueue = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(() => {
    if (pendingPrefs.current || !data.preferences) return
    const next = { ...prefsDefault, ...prefsRef.current, ...data.preferences }
    if (JSON.stringify(next) === JSON.stringify(prefsRef.current)) return
    prefsRef.current = next
    setPrefs(next)
    save(key, next)
  }, [data.preferences])
  function update(s: Partial<Prefs>) {
    const next = { ...prefsRef.current, ...s }
    prefsRef.current = next
    setPrefs(next)
    save(key, next)
    pendingPrefs.current++
    prefsQueue.current = prefsQueue.current.then(async () => {
      await session.request('prefs', next)
    }).finally(() => { pendingPrefs.current-- })
  }
  function go(page: Page, id?: string, topic?: string) {
    const item = { page, id, topic }
    set((a) =>
      page === 'list'
        ? [item]
        : a.at(-1)?.page === page && ['settings', 'info'].includes(page)
          ? [...a.slice(0, -1), item]
          : [...a, item],
    )
  }
  function back() {
    if (media) return show(undefined)
    if (modal) return ask(undefined)
    if (stack.length > 1) set(stack.slice(0, -1))
    else if (section !== 'all') select('all')
  }
  function select(s: Section) {
    tab(s)
    if (s === 'settings')
      set(small() ? [{ page: 'list' }] : [{ page: 'list' }, { page: 'settings', topic: 'profile' }])
    else if (nav.page === 'settings' || small() || nav.page.startsWith('new-')) set([{ page: 'list' }])
  }
  function open(id: string, focus?: string) {
    if (
      section === 'settings' ||
      section === 'calls' ||
      section === 'contacts' ||
      (section === 'channels' && data.rooms.find((r) => r.id === id)?.kind !== 'channel')
    )
      tab('all')
    set([{ page: 'list' }, { page: 'chat', id, topic: focus }])
  }
  async function dm(other: string) {
    if (other === me) return go('settings', undefined, 'profile')
    const exists = data.rooms.find((r) => r.kind === 'dm' && r.members.includes(other))
    const id = exists?.id || (await run({ op: 'create', kind: 'dm', users: [other], room: uid(), title: '' }))
    if (id) open(id)
  }
  const confirm = (title: string, body: string, op: () => void, ok = 'Продолжить') =>
    ask({ title, body, op, ok })
  const logout = () => {
    confirm(
      'Выйти из Share?',
      'Для входа понадобится пароль или подтверждение с другого устройства.',
      async () => {
        try {
          await api('logout', {})
          exit()
        } catch {
          toast('Не удалось завершить сеанс')
        }
      },
      'Выйти',
    )
  }
  useEffect(() => {
    if (!onlineMode) return
    const hash = location.hash.match(/^#pair=([a-f0-9]{32,64})$/)
    if (hash) {
      window.history.replaceState(null, '', location.pathname)
      confirm(
        'Подключить устройство?',
        'Подтвердите вход в аккаунт @' +
          session.person(me).handle +
          ' только если вы открыли этот QR-код на своём устройстве. Новый сеанс получит доступ к перепискам.',
        async () => {
          try {
            await api('pair/approve', { id: hash[1] })
            toast('Новое устройство подключено')
          } catch (e) {
            toast((e as Error).message)
          }
        },
        'Подключить',
      )
    }
  }, [])
  const seen = useRef<Record<string, string | undefined>>({})
  useEffect(() => {
    for (const r of data.rooms) {
      const m = r.msgs.at(-1)
      if (
        m &&
        m.by !== me &&
        seen.current[r.id] !== m.id &&
        (r.id in seen.current || (onlineMode && m.at > Date.now() - 5000)) &&
        !prefs.muted.includes(r.id)
      ) {
        if (nav.id !== r.id && prefs.notify) toast(label(data, r, me) + ' · ' + preview(m).slice(0, 68))
        if (prefs.sound)
          try {
            const ctx = new AudioContext(),
              o = ctx.createOscillator(),
              g = ctx.createGain()
            g.gain.value = 0.04
            o.frequency.value = 680
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.19)
            o.connect(g)
            g.connect(ctx.destination)
            o.start()
            o.stop(ctx.currentTime + 0.21)
            o.onended = () => ctx.close()
          } catch {}
      }
      seen.current[r.id] = m?.id
    }
  }, [data])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape') {
        if (!document.querySelector('.calldialog')) back()
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        select('all')
        setTimeout(() => document.querySelector<HTMLInputElement>('.sidesearch input')?.focus(), 50)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const opts = {
    ...session,
    prefs,
    nav,
    update,
    go,
    section,
    select,
    open,
    toast,
    back,
    dm,
    call: (person: string, video = false) => dial.current({ person, video }),
    confirm,
    logout,
    show,
    history,
  }
  const content = () => {
    switch (nav.page) {
      case 'chat':
        if (room) return <Chat key={room.id + (nav.topic === 'find' ? 'find' : '')} r={room} />
        break
      case 'info':
        if (!room) break
        return <Details key={room.id + topic} room={room} />
      case 'user':
        return <Details key={nav.id} />
      case 'settings':
        return <Settings key={topic} />
      case 'new-dm':
        return <NewChat />
      case 'edit-room':
      case 'add':
        if (!room) break
        return <RoomEditor key={nav.page + nav.id} room={room} />
      case 'new-channel':
      case 'new-group':
        return <RoomEditor key={nav.page} />
    }
    return (
      <div className="blank">
        <span>{tr('Выберите чат или начните новый')}</span>
      </div>
    )
  }
  return (
    <AppContext.Provider value={opts}>
      <div
        className={
          'app ' +
          (nav.page !== 'list' ? 'show-main ' : '') +
          (prefs.light ? 'light ' : '') +
          (!prefs.motion ? 'no-motion ' : '') +
          (prefs.wallpaper ? 'wall ' : '')
        }
        style={{ '--size': prefs.size + 'px' } as React.CSSProperties}
      >
        <Sidebar />
        <main
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0]
            if (
              small() &&
              touch.current.x < 32 &&
              t.clientX - touch.current.x > 69 &&
              Math.abs(t.clientY - touch.current.y) < 60
            )
              back()
          }}
        >
          {content()}
        </main>
        <Calls bind={(fn) => (dial.current = fn)} log={() => {}} />
        {modal && (
          <Dialog title={modal.title} close={() => ask(undefined)}>
            <p>{modal.body}</p>
            <div className="choice">
              <button className="cta neutral" onClick={() => ask(undefined)}>
                {tr('Отмена')}
              </button>
              <button
                className="cta"
                onClick={() => {
                  ask(undefined)
                  modal.op()
                }}
              >
                {modal.ok}
              </button>
            </div>
          </Dialog>
        )}
        {media && (
          <div className="viewer" onClick={() => show(undefined)}>
            <div className="viewerbar">
              <span>{media.name}</span>
              <a
                className="icon"
                title={tr('Скачать')}
                href={media.url}
                download={media.name}
                onClick={(e) => e.stopPropagation()}
              >
                <ArrowDownToLine />
              </a>
              <Icon title={tr('Закрыть')} onClick={() => show(undefined)}>
                <X />
              </Icon>
            </div>
            {media.kind === 'video' ? (
              <video autoPlay controls src={media.url} onClick={(e) => e.stopPropagation()} />
            ) : (
              <img src={media.url} alt={media.name} />
            )}
          </div>
        )}
        {note && (
          <div role="status" className="toast" key={note}>
            {note}
          </div>
        )}
      </div>
    </AppContext.Provider>
  )
}
function Root() {
  const [initial, put] = useState<UserState | null>(),
    [error, fail] = useState('')
  function load() {
    fail('')
    loadUser()
      .then(put)
      .catch((e) =>
        fail(
          e instanceof Error && /^[А-ЯЁ]/.test(e.message) ? e.message : tr('Не удалось подключиться к Share'),
        ),
      )
  }
  useEffect(load, [])
  if (error)
    return (
      <div className="loading">
        <Brand />
        <p style={{ maxWidth: 'min(90vw,420px)', textAlign: 'center', lineHeight: 1.55 }} role="alert">
          {error}
        </p>
        <button className="link" onClick={load}>
          {tr('Повторить')}
        </button>
      </div>
    )
  if (initial === undefined)
    return (
      <div className="loading">
        <Bird size={80} />
      </div>
    )
  return initial ? <App initial={initial} exit={() => put(null)} /> : <SignIn finish={load} />
}
createRoot(document.getElementById('root')!).render(<Root />)
