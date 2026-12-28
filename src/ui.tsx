import { t, t as tr } from './lang'
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  Download,
  FileText,
  Pause,
  PenTool,
  Play,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Attachment, ChatFolder, Data, Msg, Person, Room } from './model'
import { clock, count, day, label, peer, time, who } from './model'
import type { useSession } from './store'
export type Page =
  | 'list'
  | 'chat'
  | 'info'
  | 'new-group'
  | 'new-channel'
  | 'edit-room'
  | 'settings'
  | 'user'
  | 'new-dm'
  | 'add'
export type Section = 'all' | 'new' | 'channels' | 'contacts' | 'calls' | 'settings'
export const prefsDefault = {
  motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  wallpaper: false,
  light: true,
  notify: true,
  sound: false,
  size: 16,
  enter: true,
  muted: [] as string[],
  archived: [] as string[],
  folders: [] as ChatFolder[],
}
export type Prefs = typeof prefsDefault
export type Nav = { page: Page; id?: string; topic?: string }
export type CallRecord = { person: string; at: number; incoming: boolean; video: boolean }
export type AppStore = ReturnType<typeof useSession> & {
  prefs: Prefs
  update: (s: Partial<Prefs>) => void
  nav: Nav
  go: (page: Page, id?: string, topic?: string) => void
  back: () => void
  toast: (msg: string) => void
  section: Section
  select: (s: Section) => void
  open: (id: string, focus?: string) => void
  dm: (id: string) => void
  call: (id: string, video?: boolean) => void
  show: (file: Attachment) => void
  logout: () => void
  history: CallRecord[]
  confirm: (title: string, body: string, op: () => void, ok?: string) => void
}
export const AppContext = createContext<AppStore>(null!)
export const useApp = () => useContext(AppContext)
export const colors = ['#ffad78', '#82c8ff', '#b9a2ff', '#ff9ebc', '#5fdad0', '#85dcac']
export const gradients = [
  'linear-gradient(145deg,#ffa674,#ed643d)',
  'linear-gradient(145deg,#55bdfa,#297df1)',
  'linear-gradient(145deg,#aa89fc,#6744ea)',
  'linear-gradient(145deg,#ff87b3,#d54593)',
  'linear-gradient(145deg,#53d9e3,#068eba)',
  'linear-gradient(145deg,#77e0a4,#11a577)',
]
export function pick(str: string) {
  return (
    ({ anna: 0, art: 1, lisa: 3 } as Record<string, number>)[str] ??
    Array.from(str).reduce((n, c) => n + c.charCodeAt(0), 0) % 6
  )
}
export function Bird({ size = 38, motion = true }: { size?: number; motion?: boolean }) {
  return (
    <span className="bird" style={{ width: size, height: size }}>
      <img src={motion ? '/Share.svg' : '/Share-static.svg'} alt="Share" />
    </span>
  )
}
export const Brand = ({ motion = true }: { motion?: boolean }) => (
  <span className="brand">
    <Bird size={44} motion={motion} />
    Share
  </span>
)
export const Verify = () => (
  <span className="seal" role="img" aria-label={tr('Подтверждённый аккаунт')}>
    <svg viewBox="0 0 32 32">
      <path
        fill="#158cff"
        d="M13.5 2q2.5-2.5 5 0l1 1q1 .7 2.5.4 3.5-.5 4.3 2.8l.4 1.7q.2 1.3 1.6 2 3.3 1.4 2.1 4.8-.7 1.3 0 2.7 1.2 3.4-2.1 4.8-1.4.7-1.6 2l-.4 1.7q-.8 3.3-4.3 2.8-1.5-.3-2.5.4l-1 1q-2.5 2.5-5 0l-1-1q-1-.7-2.5-.4-3.5.5-4.3-2.8l-.4-1.7q-.2-1.3-1.6-2-3.3-1.4-2.1-4.8.7-1.4 0-2.7-1.2-3.4 2.1-4.8 1.4-.7 1.6-2l.4-1.7Q6.5 2.9 10 3.4q1.5.3 2.5-.4Z"
      />
    </svg>
    <img src="/Share-static.svg" alt="" />
  </span>
)
export const Checks = ({ read }: { read: boolean }) => (
  <svg
    className="receipt"
    role="img"
    aria-label={read ? 'Прочитано' : 'Отправлено'}
    width={read ? 19 : 15}
    height="14"
    viewBox={read ? '0 0 21 15' : '0 0 16 15'}
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m1.4 7.8 4 4.1L14.2 3" />
    {read && <path d="m9.3 10.5 1.5 1.4L19.6 3" />}
  </svg>
)
export function personFor(d: Data, r: Room, me: string): Person {
  return r.kind === 'dm'
    ? who(d, peer(r, me))
    : { id: r.id, name: r.title, photo: r.photo, verified: r.verified, handle: r.handle }
}
export function status(d: Data, r: Room, me: string) {
  if (r.kind === 'service') return 'Сервисные уведомления'
  if (r.kind === 'saved') return 'Ваши сообщения'
  if (r.kind === 'dm') {
    const p = who(d, peer(r, me))
    return p.online ? t('в сети') : p.hide ? '@' + p.handle : t('не в сети')
  }
  if (r.kind === 'channel')
    return count(r.count ?? r.members.length, ['подписчик', 'подписчика', 'подписчиков'])
  const n = r.members.filter((id) => who(d, id).online).length
  return count(r.members.length, ['участник', 'участника', 'участников']) + (n ? ', ' + n + ' в сети' : '')
}
export function Avatar({ p, size = 44, dot = false }: { p: Person; size?: number; dot?: boolean }) {
  const { prefs } = useApp()
  const short = p.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join('')
    .toUpperCase()
  return (
    <span
      className={'avatar ' + (p.photo === 'bird' ? 'birdavatar' : p.photo === 'design' ? 'design' : '')}
      style={{ width: size, height: size, fontSize: size * 0.36, background: gradients[pick(p.id)] }}
    >
      {p.photo === 'bird' ? (
        <Bird size={size} motion={prefs.motion} />
      ) : p.photo === 'saved' ? (
        <span className="bookmark">
          <Bookmark size={size * 0.48} fill="white" />
        </span>
      ) : p.photo === 'lock' ? (
        <span className="security">
          <ShieldCheck size={size * 0.59} strokeWidth={2.6} />
        </span>
      ) : p.photo === 'design' ? (
        <span className="studio">
          <PenTool size={size * 0.51} />
        </span>
      ) : p.photo ? (
        <img alt="" src={p.photo} />
      ) : (
        short
      )}
      {dot && p.online && <i className="online" />}
    </span>
  )
}
export function Icon({
  title,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button type="button" className={'icon ' + className} title={title} aria-label={title} {...rest}>
      {children}
    </button>
  )
}
export function PageHead({ title, extra }: { title: string; extra?: ReactNode }) {
  const { back } = useApp()
  return (
    <header className="pagehead">
      <Icon title={tr('Назад')} onClick={back}>
        <ArrowLeft />
      </Icon>
      <strong>{t(title)}</strong>
      <div>{extra}</div>
    </header>
  )
}
export function Panel({
  title,
  extra,
  children,
  foot,
}: {
  title: string
  extra?: ReactNode
  children: ReactNode
  foot?: ReactNode
}) {
  return (
    <section className="panel enter">
      <PageHead title={title} extra={extra} />
      <div className="scroll">
        <div className="panelbody">{children}</div>
      </div>
      {foot}
    </section>
  )
}
export function Row({
  icon,
  title,
  sub,
  extra,
  onClick,
  className = '',
  active = false,
}: {
  icon?: ReactNode
  title: ReactNode
  sub?: ReactNode
  extra?: ReactNode
  onClick?: () => void
  className?: string
  active?: boolean
}) {
  return (
    <button
      type="button"
      className={'row ' + className + (active ? ' selected' : '')}
      onClick={onClick}
      disabled={!onClick}
    >
      {icon && <span className="rowicon">{icon}</span>}
      <span className="rowlabel">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {extra === undefined ? onClick && <ChevronRight size={18} className="faint" /> : extra}
    </button>
  )
}
export const Toggle = ({ on }: { on: boolean }) => (
  <span className={'toggle ' + (on ? 'on' : '')} role="switch" aria-checked={on}>
    <span />
  </span>
)
export function Finder({
  value,
  onInput,
  autoFocus = false,
  placeholder = 'Поиск',
  plain = false,
}: {
  value: string
  onInput: (v: string) => void
  autoFocus?: boolean
  placeholder?: string
  plain?: boolean
}) {
  return (
    <label className="finder">
      {!plain && <Search size={18} />}
      <input
        type="text"
        aria-label={placeholder}
        placeholder={t(placeholder)}
        value={value}
        onChange={(e) => onInput(e.target.value)}
        autoFocus={autoFocus}
      />
      {value && (
        <Icon title={tr('Очистить')} onClick={() => onInput('')}>
          <X size={17} />
        </Icon>
      )}
    </label>
  )
}
export function Empty({ title, sub, icon }: { title: string; sub?: string; icon?: ReactNode }) {
  return (
    <div className="empty">
      <div className="orb">{icon || <Search size={32} />}</div>
      <h3>{title}</h3>
      {sub && <span>{sub}</span>}
    </div>
  )
}
export function Dialog({
  title,
  children,
  close,
  variant = 'center',
}: {
  title: string
  children: ReactNode
  close: () => void
  variant?: 'center' | 'sheet'
}) {
  const app = useContext(AppContext)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
      }
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  })
  return (
    <div
      className={'veil'+(app?.prefs.light?' light':'')+(variant==='sheet'?' sheet-veil':'')}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialogHead">
          <strong>{title}</strong>
          <Icon title={tr('Закрыть')} onClick={close}>
            <X size={21} />
          </Icon>
        </div>
        {children}
      </div>
    </div>
  )
}
export function readFile(file: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const reader = new FileReader()
    reader.onload = () => ok(reader.result as string)
    reader.onerror = () => fail(Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
}
export function PhotoPicker({
  value,
  change,
  error,
}: {
  value?: string
  change: (url: string) => void
  error?: (s: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const context = useApp()
  const toast = error || context?.toast || (() => {})
  async function upload(f?: File) {
    if (!f) return
    try {
      if (f.size > 15000000) throw Error('Фото должно быть меньше 15 МБ')
      const bitmap = await createImageBitmap(f),
        n = Math.min(bitmap.width, bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 320
      canvas
        .getContext('2d')!
        .drawImage(bitmap, (bitmap.width - n) / 2, (bitmap.height - n) / 2, n, n, 0, 0, 320, 320)
      bitmap.close()
      change(canvas.toDataURL('image/jpeg', 0.84))
    } catch {
      toast('Выберите изображение размером до 15 МБ')
    }
  }
  return (
    <div className="photopick">
      <button type="button" onClick={() => input.current?.click()} aria-label={tr('Изменить фото')}>
        {value && value !== 'design' ? <img src={value} alt="" /> : <Camera size={35} />}
        <span>+</span>
      </button>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}
export function AudioClip({ file }: { file: Attachment }) {
  const a = useRef<HTMLAudioElement>(null),
    [playing, play] = useState(false),
    [now, at] = useState(0)
  const duration = Number.isFinite(a.current?.duration) ? a.current!.duration : file.seconds || 1
  return (
    <div className="audio">
      <audio
        src={file.url}
        ref={a}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onTimeUpdate={(e) => at(e.currentTarget.currentTime)}
        onEnded={() => at(0)}
      />
      <Icon
        title={playing ? 'Пауза' : 'Слушать'}
        onClick={() => {
          if (playing) a.current?.pause()
          else a.current?.play()
        }}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </Icon>
      <div>
        <button
          className="bars"
          aria-label={tr('Перемотать')}
          onClick={(e) => {
            if (a.current)
              a.current.currentTime =
                (duration * (e.clientX - e.currentTarget.getBoundingClientRect().left)) /
                e.currentTarget.clientWidth
          }}
        >
          {[...Array(36)].map((_, i) => (
            <i
              key={i}
              style={{
                opacity: i / 36 < now / duration ? 1 : 0.56,
                height: 4 + Math.abs(Math.sin(i * 9.3) * 15 + Math.cos(i * 0.8) * 7),
              }}
            />
          ))}
        </button>
        <small>{clock(now || duration)}</small>
      </div>
    </div>
  )
}
export function RoundVideo({ f }: { f: Attachment }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  return <button type="button" className="round-video" aria-label={playing ? 'Пауза' : 'Воспроизвести видеокружок'} onClick={(e) => {
    e.stopPropagation()
    const v = ref.current
    if (!v) return
    if (v.paused) void v.play().catch(() => setPlaying(false))
    else v.pause()
  }} onDoubleClick={e => e.stopPropagation()}>
    <video ref={ref} src={f.url} playsInline preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)} onTimeUpdate={() => { const v = ref.current; if (v && Number.isFinite(v.duration)) setProgress(v.currentTime / v.duration) }}/>
    <svg className="round-progress" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" strokeDasharray={301.6} strokeDashoffset={301.6*(1-progress)} /></svg>
    {!playing && <Play className="round-play" size={40} fill="white" />}
    <span className="round-time">{clock(f.seconds || 0)}</span>
  </button>
}
export function FileView({ f }: { f: Attachment }) {
  const { show } = useApp()
  if (f.kind === 'video' && f.round) return <RoundVideo f={f} />
  if (f.kind === 'image' || f.kind === 'video')
    return (
      <button className="photo" aria-label={tr('Открыть вложение')} onClick={() => show(f)}>
        {f.kind === 'image' ? (
          <img src={f.url} alt={f.name} draggable={false} />
        ) : (
          <>
            <video src={f.url} muted playsInline />
            <Play size={42} fill="white" />
          </>
        )}
      </button>
    )
  if (f.kind === 'voice') return <AudioClip file={f} />
  return (
    <a className="file" href={f.url} download={f.name}>
      <span className="file-symbol"><FileText size={23}/></span>
      <span>
        {f.name}
        <small>{Math.ceil(f.size / 1024)} КБ</small>
      </span>
      <Download size={18} />
    </a>
  )
}
export function Tag({ value, copy }: { value: string; copy?: string }) {
  const { toast } = useApp()
  return (
    <button
      className="tag"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(copy || value)
          toast('Скопировано')
        } catch {
          toast('Скопируйте текст вручную')
        }
      }}
    >
      {value}
    </button>
  )
}
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s]+)/gi).map((bit, i) =>
        i % 2 ? (
          <a key={i} href={bit} target="_blank" rel="noopener noreferrer">
            {bit}
          </a>
        ) : (
          bit
        ),
      )}
    </>
  )
}
export const moment = (n: number) => (day(n) === 'Сегодня' ? time(n) : day(n))
export const titleFor = (m: Msg, d: Data, r: Room, me: string) =>
  r.kind === 'channel' || r.kind === 'service' ? label(d, r, me) : m.by === me ? 'Вы' : who(d, m.by).name
