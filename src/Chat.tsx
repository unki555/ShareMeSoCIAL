import { t, t as tr } from './lang'
import { Post } from './Social'
import {
  Archive, ArchiveRestore, ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Copy,
  EllipsisVertical,
  ExternalLink,
  MessageCircle,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Reply,
  Search,
  Send,
  Trash2,
  UserRound,
  Video,
  X,
} from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Draft } from './Composer'
import { Composer } from './Composer'
import type { Msg, Room } from './model'
import { allowed, day, label, peer, preview, reactions, time, uid, unread, who } from './model'
import {
  Avatar,
  Checks,
  colors,
  Dialog,
  FileView,
  Finder,
  Icon,
  personFor,
  pick,
  RichText,
  Row,
  status,
  titleFor,
  useApp,
  Verify,
} from './ui'
type Menu = { x: number; y: number; msg: Msg }
export function Chat({ r }: { r: Room }) {
  const { me, data, run, prefs, back, go, call, toast, nav, typing, confirm, update, open } = useApp()
  const [draft, setDraft] = useState<Draft | null>(null),
    [menu, setMenu] = useState<Menu>(),
    [more, options] = useState(false),
    [search, find] = useState(nav.topic === 'find'),
    [query, q] = useState(''),
    [index, select] = useState(0),
    [bottom, notBottom] = useState(false),
    [forward, share] = useState<Msg>(),
    [searchHit, setSearchHit] = useState('')
  const conversationRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = conversationRef.current
    if (!element) return
    const measure = () => {
      const nodes = [...element.children] as HTMLElement[]
      const top = nodes.filter(n=>n.matches('.chathead,.pinned,.searchbar'))
      const footer = nodes.find(n=>n.matches('.composer,.channelMute'))
      const size = (n:HTMLElement) => {
        const c = getComputedStyle(n)
        return n.offsetHeight + (parseFloat(c.marginTop)||0) + (parseFloat(c.marginBottom)||0)
      }
      element.style.setProperty('--top-glass-space',top.reduce((sum,n)=>sum+size(n),0)+'px')
      element.style.setProperty('--bottom-glass-space', (footer ? size(footer) : 0)+'px')
    }
    const observer = new ResizeObserver(measure)
    for (const n of element.children) if(n.matches('.chathead,.pinned,.searchbar,.composer,.channelMute')) observer.observe(n)
    measure()
    return () => observer.disconnect()
  })
  const scroller = useRef<HTMLDivElement>(null),
    area = useRef<HTMLDivElement>(null),
    flight = useRef<{ id: string; rect: DOMRect } | undefined>(undefined),
    previous = useRef(''),
    read = useRef(''),
    timer = useRef(0),
    touch = useRef({ x: 0, y: 0 }),
    firstNew = useRef(unread(r, me) ? r.msgs.at(-unread(r, me))?.id : '')
  const title = label(data, r, me),
    write = allowed(r, me),
    mute = prefs.muted.includes(r.id),
    dm = r.kind === 'dm',
    group = r.kind === 'group',
    sys = r.kind === 'service',
    channel = r.kind === 'channel'
  const toggleMute = () => {
    update({ muted: mute ? prefs.muted.filter((id) => id !== r.id) : [...prefs.muted, r.id] })
    options(false)
    toast(mute ? 'Уведомления включены' : 'Уведомления выключены')
  }
  const results = query.trim()
    ? r.msgs.filter((m) => preview(m).toLowerCase().includes(query.trim().toLowerCase())).reverse()
    : []
  const pin = r.msgs.find((m) => m.id === r.pin),
    tail = r.msgs.at(-1),
    typingId = typing[r.id]
  function jump(id?: string, instant = false) {
    const el = document.getElementById('b-' + id)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: instant || !prefs.motion ? 'instant' : 'smooth' })
    if (prefs.motion)
      el.animate([{ boxShadow: '0 0 0 3px #68b7ff99' }, { boxShadow: '0 0 0 3px transparent' }], {
        duration: 1400,
      })
  }
  useEffect(() => {
    if (results[index]) jump(results[index].id)
  }, [query, index])
  useEffect(() => {
    if (!searchHit) return
    const timeout = window.setTimeout(() => setSearchHit(''), 1800)
    return () => clearTimeout(timeout)
  }, [searchHit])
  function pickSearch(id: string) {
    find(false)
    q('')
    select(0)
    setSearchHit(id)
    requestAnimationFrame(() => jump(id, true))
  }
  useEffect(() => {
    if (!menu && !more) return
    const off = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.pop,.morebutton')) {
        setMenu(undefined)
        options(false)
      }
    }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [menu, more])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && (menu || more || draft || search)) {
        e.preventDefault()
        setMenu(undefined)
        options(false)
        setDraft(null)
        find(false)
      }
      if (e.key === 'f' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        find(true)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (!tail || !unread(r, me)) return
    function see() {
      if (!document.hidden && tail && read.current !== tail.id && !bottom) {
        read.current = tail.id
        run({ op: 'seen', room: r.id, id: tail.id })
      }
    }
    see()
    document.addEventListener('visibilitychange', see)
    return () => document.removeEventListener('visibilitychange', see)
  }, [tail?.id, bottom])
  useLayoutEffect(() => {
    const scroll = scroller.current!,
      f = flight.current,
      initial = !previous.current
    const outgoing = tail && f?.id === tail.id
    if (initial || outgoing || !bottom) scroll.scrollTop = scroll.scrollHeight
    if (tail && previous.current !== tail.id && !initial && prefs.motion) {
      const t = document.getElementById('b-' + tail.id)!
      if (outgoing && f) {
        const target = t.getBoundingClientRect()
        const dx = f.rect.left - target.left + Math.max(0, Math.min(f.rect.width - target.width, 0) / 2)
        const dy = f.rect.top - target.top + f.rect.height / 2 - target.height / 2
        const scale = Math.min(1, Math.max(0.35, (f.rect.width * 0.84) / target.width))
        const half = Math.min(0.91, 35 / target.height)
        const layer = document.createElement('div')
        layer.className = 'msg mine last first fly-copy'
        layer.setAttribute('aria-hidden', 'true')
        const copy = t.cloneNode(true) as HTMLElement
        copy.removeAttribute('id')
        layer.appendChild(copy)
        Object.assign(layer.style, {
          position: 'fixed',
          zIndex: '25',
          margin: '0',
          left: target.left + 'px',
          top: target.top + 'px',
          width: target.width + 'px',
          height: target.height + 'px',
          pointerEvents: 'none',
        })
        copy.style.width = '100%'
        t.closest('.app')!.appendChild(layer)
        t.style.visibility = 'hidden'
        const animation = copy.animate(
          [
            {
              transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ',' + half + ')',
              opacity: 0.56,
              borderRadius: '28px',
              offset: 0,
            },
            {
              transform: 'translate(' + dx * 0.39 + 'px,' + dy * 0.68 + 'px) scale(.96,.88)',
              opacity: 1,
              borderRadius: '24px',
              offset: 0.46,
            },
            { transform: 'translate(2px,-3px) scale(1.018)', borderRadius: '17px', offset: 0.8 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 440, easing: 'cubic-bezier(.24,.44,.28,1)' },
        )
        const finish = () => {
          t.style.visibility = ''
          layer.remove()
        }
        animation.onfinish = finish
        animation.oncancel = finish
        const dist = Math.min(target.height + 8, 116)
        area.current?.querySelectorAll<HTMLElement>('.msg:not(:last-child),.date').forEach((node) => {
          if (!node.contains(t))
            node.animate([{ transform: 'translateY(' + dist + 'px)' }, { transform: 'none' }], {
              duration: 360,
              easing: 'cubic-bezier(.21,.76,.25,1)',
            })
        })
      } else if (!bottom)
        t.animate(
          [
            { opacity: 0, transform: 'translateY(16px) scale(.85)', transformOrigin: 'left bottom' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 310, easing: 'cubic-bezier(.12,.75,.32,1)' },
        )
    }
    previous.current = tail?.id || 'empty'
    if (outgoing) flight.current = undefined
  }, [tail?.id])
  useLayoutEffect(() => {
    const scroll = scroller.current!,
      thread = area.current!
    let follow = true
    const remember = () => {
      follow = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 60
    }
    const resize = new ResizeObserver(() => {
      if (follow) scroll.scrollTop = scroll.scrollHeight
    })
    scroll.addEventListener('scroll', remember)
    resize.observe(thread)
    resize.observe(scroll)
    return () => {
      resize.disconnect()
      scroll.removeEventListener('scroll', remember)
      clearTimeout(timer.current)
    }
  }, [])
  useLayoutEffect(() => {
    if (nav.topic && nav.topic !== 'find') jump(nav.topic, true)
  }, [nav.topic])
  function contextual(m: Msg, x: number, y: number) {
    if (sys) return
    const h =
      180 + (write ? 91 : 0) + (m.by === me ? 88 : 0) + (r.owner === me && m.by !== me && group ? 44 : 0) + 48
    setMenu({
      x: Math.min(innerWidth - Math.min(304, innerWidth - 24) - 12, Math.max(12, x - 32)),
      y: Math.max(10, Math.min(innerHeight - h - 12, y - 50)),
      msg: m,
    })
  }
  function react(m: Msg, value: string) {
    run({ op: 'react', room: r.id, id: m.id, value })
    setMenu(undefined)
  }
  async function copy(m: Msg) {
    try {
      await navigator.clipboard.writeText(preview(m))
      toast('Сообщение скопировано')
    } catch {
      toast('Не удалось скопировать текст')
    }
  }
  async function sendTo(room: string, m: Msg) {
    if (
      await run({ op: 'send', room, msg: { id: uid(), text: m.text, file: m.file, at: Date.now(), by: me } })
    ) {
      share(undefined)
      toast('Сообщение отправлено')
      if (room !== r.id) open(room)
    }
  }
  function callFromChat(video = false) {
    if (dm) call(peer(r, me), video)
    else go('info', r.id, video ? 'video' : 'phone')
  }
  const action = (cb: () => void) => () => {
    setMenu(undefined)
    options(false)
    cb()
  }
  const m = menu?.msg
  return (
    <section className={'conversation enter kind-'+r.kind} ref={conversationRef}>
      <header className="chathead">
        <Icon className="headback" title={tr('Назад')} onClick={back}>
          <ArrowLeft />
        </Icon>
        <button className="headperson" onClick={() => go('info', r.id)}>
          <Avatar p={personFor(data, r, me)} size={40} />
          <span>
            <b>
              {r.kind === 'saved' || sys ? t(title) : title}
              {(personFor(data, r, me).verified || sys) && <Verify />}
              {mute && <BellOff size={16} />}
            </b>
            {typingId ? (
              <small className="typing">
                {group ? who(data, typingId).name.split(' ')[0] + ' ' : ''}печатает<span>...</span>
              </small>
            ) : (
              <small className={dm && who(data, peer(r, me)).online ? 'blue' : ''}>
                {status(data, r, me)}
              </small>
            )}
          </span>
        </button>
        <div className="head-actions">
        {(dm || group) && (
          <>
            <Icon title={tr('Аудиозвонок')} onClick={() => callFromChat()}>
              <Phone size={21} />
            </Icon>
            <Icon className="videoaction" title={tr('Видеозвонок')} onClick={() => callFromChat(true)}>
              <Video size={23} />
            </Icon>
          </>
        )}
        <Icon title={tr('Найти в чате')} onClick={() => find(!search)}>
          <Search />
        </Icon>
        <Icon className="morebutton" title={tr('Меню чата')} onClick={() => options(!more)}>
          <EllipsisVertical size={21} />
        </Icon>
        </div>
        {more && (
          <div className="pop chatpop">
            <Row title={prefs.archived.includes(r.id) ? 'Вернуть из архива' : 'В архив'}
              icon={prefs.archived.includes(r.id) ? <ArchiveRestore /> : <Archive />}
              extra={null}
              onClick={action(() => {
                const was = prefs.archived.includes(r.id)
                update({ archived: was ? prefs.archived.filter((id) => id !== r.id) : [...prefs.archived, r.id] })
                toast(was ? 'Чат возвращён' : 'Чат в архиве')
                if (!was) back()
              })} />
            <Row
              title={tr('Информация')}
              icon={<UserRound />}
              onClick={action(() => go('info', r.id))}
              extra={null}
            />
            <Row
              title={mute ? 'Включить звук' : 'Выключить звук'}
              icon={mute ? <Bell /> : <BellOff />}
              onClick={toggleMute}
              extra={null}
            />
            <Row
              title={tr('Найти в чате')}
              icon={<Search />}
              onClick={action(() => find(true))}
              extra={null}
            />
          </div>
        )}
      </header>
      {search ? (
        <div className="searchbar">
          <Finder
            value={query}
            autoFocus
            onInput={(s) => {
              q(s)
              select(0)
            }}
            placeholder={tr('Найти в чате')}
          />
          <small>{query && (results.length ? index + 1 + ' из ' + results.length : 'Не найдено')}</small>
          <Icon
            title={tr('Раньше')}
            disabled={!results.length}
            onClick={() => select((index + 1) % results.length)}
          >
            <ChevronUp />
          </Icon>
          <Icon
            title={tr('Позже')}
            disabled={!results.length}
            onClick={() => select((index - 1 + results.length) % results.length)}
          >
            <ChevronDown />
          </Icon>
          <Icon
            title={tr('Закрыть поиск')}
            onClick={() => {
              find(false)
              q('')
            }}
          >
            <X />
          </Icon>
        </div>
      ) : (
        pin && (
          <div className="pinned">
            <button onClick={() => jump(pin.id)}>
              <b>{tr('Закреплённое сообщение')}</b>
              <span>{preview(pin)}</span>
            </button>
            {write && (
              <Icon title={tr('Открепить')} onClick={() => run({ op: 'pin', room: r.id })}>
                <PinOff size={19} />
              </Icon>
            )}
          </div>
        )
      )}
      <div className="stage">
        <div
          className="timeline"
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget
            notBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 120)
            if (menu) setMenu(undefined)
          }}
        >
          <div className="thread" ref={area}>
            {!r.msgs.length && (
              <div className="dayblank">
                {r.kind==='saved'?<Bookmark/>:channel?<Avatar p={personFor(data,r,me)} size={70}/>:<MessageCircle/>}
                <strong>
                  {r.kind === 'saved' ? 'Избранное' : channel ? 'Пока нет публикаций' : 'Пока нет сообщений'}
                </strong>
                <span>
                  {r.kind === 'saved'
                    ? 'Здесь можно хранить свои заметки и файлы'
                    : channel
                      ? 'Здесь будут появляться записи канала'
                      : 'Отправьте первое сообщение'}
                </span>
              </div>
            )}
            {r.msgs.map((a, i) => {
              const prev = r.msgs[i - 1],
                next = r.msgs[i + 1],
                mine = a.by === me && r.kind !== 'service',
                p = who(data, a.by)
              const date = !prev || day(prev.at) !== day(a.at),
                first = date || prev.by !== a.by || a.at - prev.at > 240000
              const last = !next || day(next.at) !== day(a.at) || next.by !== a.by || next.at - a.at > 240000
              const reply = a.reply ? r.msgs.find((z) => z.id === a.reply) : null
              const hasImage = a.file && ['image', 'video'].includes(a.file.kind)
              const seen =
                r.kind === 'saved' || Object.entries(r.seen).some(([id, t]) => id !== me && t >= a.at)
              const name = group && !mine && first
              const emojis =
                !a.file &&
                !a.reply &&
                /^(?:(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Regional_Indicator})[\uFE0F\u200D\p{Emoji_Modifier}\s]*)+$/u.test(
                  a.text,
                )
                  ? Array.from(
                      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(a.text.trim()),
                    )
                      .map((s) => s.segment)
                      .filter((s) => s.trim())
                  : []
              const jumbo = emojis.length > 0 && emojis.length <= 3
              const stamp = (
                <span className="stamp">
                  {a.updated ? 'ред. ' : ''}
                  {time(a.at)}
                  {mine && <Checks read={seen} />}
                </span>
              )
              const rs = Object.entries(a.react || {}).filter(([, v]) => v.length)
              return (
                <Fragment key={a.id}>
                  {date && (
                    <div className="date">
                      <span>{t(day(a.at))}</span>
                    </div>
                  )}
                  {a.id === firstNew.current && <div className="unreadLine">{tr('Новые сообщения')}</div>}
                  <div
                    className={[
                      'msg',
                      mine ? 'mine' : '',
                      first ? 'first' : '',
                      last ? 'last' : '',
                      group ? 'group' : '',
                      sys ? 'system' : '',
                    ].join(' ')}
                  >
                    {group && !mine && (
                      <div className="sender">
                        {first && (
                          <button onClick={() => go('user', a.by)}>
                            <Avatar p={p} size={33} />
                          </button>
                        )}
                      </div>
                    )}
                    <div className="bubblewrap">
                      <article
                        id={'b-' + a.id}
                        className={
                          'bubble ' +
                          (menu?.msg.id===a.id?'menu-active ':'') +
                          (hasImage ? 'hasphoto ' : '') +
                          (a.file?.round ? 'round-message ' : '') +
                          (jumbo ? 'jumbo ' : '') +
                          (r.id === 'share-news' ? 'official ' : '') +
                          (results[index]?.id === a.id || searchHit === a.id ? 'highlight' : '')
                        }
                        onDoubleClick={() => {
                          if (!sys && !window.getSelection()?.toString()) react(a, '❤️')
                        }}
                        onContextMenu={(e) => {
                          if (!sys && !window.getSelection()?.toString()) {
                            e.preventDefault()
                            contextual(a, e.clientX, e.clientY)
                          }
                        }}
                        onTouchStart={(e) => {
                          const { clientX: x, clientY: y } = e.touches[0]
                          touch.current = { x, y }
                          if (r.id !== 'share-news')
                            timer.current = window.setTimeout(() => contextual(a, x, y), 480)
                        }}
                        onTouchMove={(e) => {
                          if (
                            Math.abs(e.touches[0].clientX - touch.current.x) +
                              Math.abs(e.touches[0].clientY - touch.current.y) >
                            9
                          )
                            clearTimeout(timer.current)
                        }}
                        onTouchEnd={(e) => {
                          clearTimeout(timer.current)
                          if (
                            write &&
                            touch.current.x - e.changedTouches[0].clientX > 70 &&
                            Math.abs(touch.current.y - e.changedTouches[0].clientY) < 38
                          )
                            setDraft({ msg: a, edit: false })
                        }}
                      >
                        {name && (
                          <button
                            className="sendername"
                            style={{ color: colors[pick(p.id)] }}
                            onClick={() => go('user', p.id)}
                          >
                            {p.name}
                            {p.verified && <Verify />}
                          </button>
                        )}
                        {a.reply && (
                          <button
                            className="quote"
                            onClick={() => jump(a.reply)}
                            style={{ borderColor: reply ? colors[pick(reply.by)] : undefined }}
                          >
                            <b style={{ color: reply ? colors[pick(reply.by)] : undefined }}>
                              {reply ? titleFor(reply, data, r, me) : 'Сообщение удалено'}
                            </b>
                            <span>{reply && preview(reply)}</span>
                          </button>
                        )}
                        {a.file && <FileView f={a.file} />}
                        <div className={'contentline'+(a.text?' has-caption':' no-caption')}>
                          {sys ? (
                            <>
                              <strong>{a.text.split('\n')[0]}</strong>
                              {a.text.substring(a.text.indexOf('\n'))}
                            </>
                          ) : jumbo ? (
                            <span className="animatedemojis">
                              {emojis.map((symbol, i) => (
                                <span
                                  key={i}
                                  style={{ animationDelay: i * 110 + 'ms' }}
                                  data-emotion={
                                    /[❤️💜💙💚😍🥰]/u.test(symbol)
                                      ? 'heart'
                                      : /[🔥🚀🎉⚡]/u.test(symbol)
                                        ? 'fire'
                                        : 'face'
                                  }
                                >
                                  {symbol}
                                </span>
                              ))}
                            </span>
                          ) : r.id === 'share-news' && a.text ? (
                            <Post msg={a} />
                          ) : (
                            <RichText text={a.text} />
                          )}
                          {!rs.length && stamp}
                        </div>
                        {!!rs.length && (
                          <div className="reactions">
                            {rs.map(([e, ids]) => (
                              <button
                                key={e + ids.length}
                                onDoubleClick={(e) => e.stopPropagation()}
                                className={ids.includes(me) ? 'reacted' : ''}
                                title={ids.map((id) => who(data, id).name).join(', ')}
                                onClick={() => react(a, e)}
                              >
                                <span>{e}</span>
                                {ids.length}
                              </button>
                            ))}
                            {stamp}
                          </div>
                        )}
                      </article>
                      {sys && (
                        <button className="service-link" onClick={() => go('settings', undefined, 'devices')}>
                          {tr('Проверить устройства')} <ExternalLink size={16} />
                        </button>
                      )}
                      {!sys && (
                        <Icon
                          className="bubbleopts"
                          title={tr('Действия с сообщением')}
                          onClick={(e) => contextual(a, e.clientX - 120, e.clientY)}
                        >
                          <EllipsisVertical size={18} />
                        </Icon>
                      )}
                    </div>
                  </div>
                </Fragment>
              )
            })}
          </div>
        </div>
        {bottom && (
          <Icon
            className="down"
            title={tr('К последним сообщениям')}
            onClick={() =>
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: prefs.motion ? 'smooth' : 'instant',
              })
            }
          >
            <ArrowDown />
          </Icon>
        )}
      </div>
      {write ? (
        <Composer
          r={r}
          draft={draft}
          setDraft={setDraft}
          fly={(id, rect) => {
            flight.current = { id, rect }
          }}
        />
      ) : (
        !sys && (
          <button className="channelMute" onClick={toggleMute}>
            {mute ? 'Включить уведомления' : 'Выключить уведомления'}
          </button>
        )
      )}
      {search && !!query.trim() && <section className="search-results" aria-label="Результаты поиска в переписке">
        <h4>{results.length ? 'Найдено сообщений: '+results.length : 'Сообщений не найдено'}</h4>
        <div className="search-result-list">
          {results.map(item=><Row key={item.id} icon={<Avatar p={who(data,item.by)} size={42}/>} title={who(data,item.by).name} sub={<span>{(() => {const text=preview(item);const at=text.toLowerCase().indexOf(query.trim().toLowerCase());return at<0?text:<>{text.slice(0,at)}<mark>{text.slice(at,at+query.trim().length)}</mark>{text.slice(at+query.trim().length)}</>})()}</span>} extra={<small>{time(item.at)}</small>} onClick={()=>pickSearch(item.id)}/>)}
        </div>
      </section>}
      {m && menu && <div className="message-scrim" aria-hidden="true" onClick={()=>setMenu(undefined)}/>}
      {m && menu && (
        <div className="pop messagepop" style={{ left: menu.x, top: menu.y }}>
          <div className="reactbar">
            {reactions.map((e) => (
              <button key={e} onClick={() => react(m, e)}>
                {e}
              </button>
            ))}
          </div>
          {write && (
            <Row
              icon={<Reply />}
              title={tr('Ответить')}
              onClick={action(() => setDraft({ msg: m, edit: false }))}
              extra={null}
            />
          )}
          {r.kind!=='saved' && data.rooms.some(a=>a.kind==='saved') && <Row icon={<Bookmark/>} title="В избранное" onClick={action(async()=>{
            const saved=data.rooms.find(a=>a.kind==='saved')!
            if(await run({op:'send',room:saved.id,msg:{id:uid(),text:m.text,file:m.file,at:Date.now(),by:me}})) toast('Добавлено в избранное')
          })} extra={null}/>}
          <Row icon={<Copy />} title={tr('Копировать')} onClick={action(() => copy(m))} extra={null} />
          <Row icon={<Send />} title={tr('Переслать')} onClick={action(() => share(m))} extra={null} />
          {write && (
            <Row
              icon={m.id === r.pin ? <PinOff /> : <Pin />}
              title={m.id === r.pin ? 'Открепить' : 'Закрепить'}
              onClick={action(() => run({ op: 'pin', room: r.id, id: m.id === r.pin ? undefined : m.id }))}
              extra={null}
            />
          )}
          {m.by === me && m.text && (
            <Row
              icon={<Pencil />}
              title={tr('Изменить')}
              onClick={action(() => setDraft({ msg: m, edit: true }))}
              extra={null}
            />
          )}
          {(m.by === me || (r.owner === me && (group || channel))) && (
            <Row
              icon={<Trash2 />}
              className="danger"
              title={tr('Удалить')}
              onClick={action(() =>
                confirm(
                  'Удалить сообщение?',
                  'Оно исчезнет у всех участников чата.',
                  () => run({ op: 'delete', room: r.id, id: m.id }),
                  'Удалить',
                ),
              )}
              extra={null}
            />
          )}
        </div>
      )}
      {forward && (
        <Dialog title={tr('Переслать в чат')} variant="sheet" close={() => share(undefined)}>
          <div className="forwardlist">
            {data.rooms
              .filter((a) => allowed(a, me))
              .sort((a, b) => Number(b.kind === 'saved') - Number(a.kind === 'saved'))
              .map((a) => (
                <Row
                  key={a.id}
                  title={label(data, a, me)}
                  icon={<Avatar p={personFor(data, a, me)} />}
                  onClick={() => sendTo(a.id, forward)}
                />
              ))}
          </div>
        </Dialog>
      )}
    </section>
  )
}
