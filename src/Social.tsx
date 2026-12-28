import { Camera, ChevronLeft, Eye, Heart, Languages, MessageCircle, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Avatar, Brand, Dialog, Icon, Row, Verify, useApp, RichText } from './ui'
import { normalize, time, validHandle } from './model'
import type { Msg } from './model'
import { lang, languages, t } from './lang'
import { api } from './store'

export function Stories({ variant = 'header' }: { variant?: 'header' | 'strip' | 'profile' } = {}) {
  const { me, data, person, dm, toast, request, confirm, prefs } = useApp()
  const [view, set] = useState(''),
    [image, pic] = useState(''),
    [caption, write] = useState(''),
    [busy, wait] = useState(false),
    [views, list] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const stories = (data.stories || []).filter((s) => s.at > Date.now() - 86400000)
  const mine = stories.find((s) => s.by === me),
    story = stories.find((s) => s.id === view)
  const self = person(me)
  function open(id: string) {
    list(false)
    set(id)
    const story = stories.find((s) => s.id === id)
    if (story && story.by !== me && !story.viewed) void request('story', { mode: 'view', id, by: story.by })
  }
  useEffect(() => {
    if (!view) return
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        open('')
      }
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [view])
  async function choose(f?: File) {
    if (!f) return
    try {
      if (f.size > 15000000) throw Error()
      const img = await createImageBitmap(f),
        canvas = document.createElement('canvas'),
        ratio = Math.min(1, 1080 / Math.max(img.height, img.width))
      canvas.width = Math.max(1, img.width * ratio)
      canvas.height = Math.max(1, img.height * ratio)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      img.close()
      let quality = 0.86,
        url = canvas.toDataURL('image/jpeg', quality)
      while (url.length > 518000 && quality > 0.24) {
        quality -= 0.1
        url = canvas.toDataURL('image/jpeg', quality)
      }
      if (url.length > 518000) throw Error()
      pic(url)
    } catch {
      toast('Выберите другое фото')
    }
  }
  async function publish() {
    wait(true)
    if (await request('story', { mode: 'post', image, caption })) {
      open('')
      pic('')
      write('')
    }
    wait(false)
  }
  return (
    <>
      {variant === 'profile' ? (
        <Row title={t('Мои истории')} icon={<Camera />} className="setting-row tone-rose" onClick={() => open(mine?.id || 'create')} />
      ) : <div className={'story-list story-' + variant} aria-label={t('Истории')}>
        <button className="story-item" title={t('Моя история')} aria-label={t('Моя история')} onClick={() => open(mine?.id || 'create')}>
          <span className={'myphoto ' + (mine ? 'hasstory' : '')}>
            <Avatar p={self} size={variant === 'strip' ? 52 : 29} />
            {!mine && <i><Plus size={12}/></i>}
          </span>
          {variant === 'strip' && <small>{t('Моя')}</small>}
        </button>
        {stories.filter(s => s.by !== me).slice(0, variant === 'strip' ? 12 : 3).map(s => (
          <button key={s.id} className="story-item" title={person(s.by).name} onClick={() => open(s.id)}>
            <span className={'myphoto friend ' + (s.viewed ? 'watched' : '')}><Avatar p={person(s.by)} size={variant === 'strip' ? 52 : 29}/></span>
            {variant === 'strip' && <small>{person(s.by).name.split(' ')[0]}</small>}
          </button>
        ))}
        {stories.length > (variant==='strip'?12:3) && <button className="storyall" onClick={() => open('all')}>…</button>}
      </div>}
      {view &&
        createPortal(
          <>
            {view === 'all' && (
              <Dialog title={t('Истории')} close={() => open('')}>
                <Row title={t('Добавить историю')} onClick={() => open('create')} icon={<Plus />} />
                {stories.map((s) => (
                  <Row
                    key={s.id}
                    onClick={() => open(s.id)}
                    icon={<Avatar p={person(s.by)} />}
                    title={s.by === me ? t('Моя история') : person(s.by).name}
                    sub={time(s.at)}
                  />
                ))}
              </Dialog>
            )}
            {view === 'create' && (
              <Dialog title={t('Добавить историю')} variant="sheet" close={() => open('')}>
                <div className="storymake">
                  <button className="storypic" onClick={() => file.current?.click()}>
                    {image ? <img alt="" src={image} /> : <Camera size={35} />}
                  </button>
                  <input
                    hidden
                    ref={file}
                    type="file"
                    accept="image/*"
                    onChange={(e) => choose(e.target.files?.[0])}
                  />
                  <textarea
                    className="field"
                    placeholder={t('Текст')}
                    value={caption}
                    maxLength={240}
                    onChange={(e) => write(e.target.value)}
                  />
                  <small>
                    {t('Видна собеседникам 24 часа')}
                    {mine ? ' · ' + t('Заменит текущую историю') : ''}
                  </small>
                  <button className="cta" disabled={busy || !(caption.trim() || image)} onClick={publish}>
                    {t('Опубликовать')}
                  </button>
                </div>
              </Dialog>
            )}
            {story && (
              <div
                className={'veil storyveil'+(prefs.light?' light':'')}
                onClick={(e) => {
                  if (e.currentTarget === e.target) open('')
                }}
              >
                <section className="storycard" role="dialog" aria-label={t('Истории')}>
                  {story.image && <img className="storyimage" src={story.image} alt="" />}
                  <div className="story-progress" aria-hidden="true"/>
                  <header>
                    <Icon title={t('Назад')} onClick={() => open('all')}>
                      <ChevronLeft />
                    </Icon>
                    <Avatar p={person(story.by)} size={36} />
                    <b>{person(story.by).name}</b>
                    <small>{time(story.at)}</small>
                    <Icon title={t('Закрыть')} onClick={() => open('')}>
                      <X />
                    </Icon>
                  </header>
                  <div className={'caption ' + (!story.image ? 'typeonly' : '')}>{story.caption}</div>
                  <footer>
                    {story.by === me ? (
                      <>
                        <button onClick={() => list(!views)}>
                          <Eye />
                          {story.views.length}
                          <Heart size={20} />
                          {story.likes.length}
                        </button>
                        <Icon title={t('Добавить историю')} onClick={() => open('create')}>
                          <Plus />
                        </Icon>
                        <Icon
                          title={t('Удалить')}
                          onClick={() => {
                            open('')
                            confirm(
                              'Удалить историю?',
                              'История исчезнет у всех зрителей.',
                              () => {
                                void request('story', { mode: 'delete', by: me, id: story.id })
                              },
                              'Удалить',
                            )
                          }}
                        >
                          <Trash2 size={20} />
                        </Icon>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            open('')
                            dm(story.by)
                          }}
                        >
                          <MessageCircle />
                          {t('Сообщение')}
                        </button>
                        <Icon
                          title={t('Нравится')}
                          className={story.liked ? 'liked' : ''}
                          onClick={() => request('story', { mode: 'like', by: story.by, id: story.id })}
                        >
                          <Heart key={String(story.liked)} fill={story.liked ? 'currentColor' : 'none'} />
                        </Icon>
                      </>
                    )}
                  </footer>
                  {views && story.by === me && (
                    <div className="viewers">
                      <div className="viewers-head"><strong>{t('Просмотры')} · {story.views.length}</strong><Icon title={t('Закрыть')} onClick={()=>list(false)}><X size={20}/></Icon></div>
                      {story.views.map((id) => (
                        <Row
                          key={id}
                          title={person(id).name}
                          sub={'@' + person(id).handle}
                          icon={<Avatar p={person(id)} />}
                          extra={
                            story.likes.includes(id) ? (
                              <Heart fill="#fd4876" stroke="none" />
                            ) : (
                              <MessageCircle size={18} />
                            )
                          }
                          onClick={() => {
                            open('')
                            dm(id)
                          }}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>,
          document.body,
        )}
    </>
  )
}
export function About() {
  const { data, prefs, request, go, toast, open } = useApp()
  const taps = useRef({ at: 0, count: 0 })
  const [storage, setStorage] = useState('')
  const [visible, show] = useState(false)
  useEffect(() => {
    if (!visible || !data.admin) return
    let active = true
    api('database')
      .then((v) => {
        if (active) setStorage(v.storage)
      })
      .catch(() => {
        if (active) setStorage('Нет связи')
      })
    return () => {
      active = false
    }
  }, [visible, data.admin])
  const [handle, input] = useState(''),
    [busy, wait] = useState(false)
  function tap() {
    const now = Date.now()
    if (now - taps.current.at > 1400) taps.current.count = 0
    taps.current.at = now
    if (++taps.current.count === 5 && data.admin) {
      show(true)
      taps.current.count = 0
    }
  }
  async function apply(verified: boolean) {
    wait(true)
    if (await request('admin', { mode: 'badge', handle, verified }))
      toast(verified ? 'Значок выдан · @' + handle : 'Значок снят · @' + handle)
    wait(false)
  }
  return (
    <div className="aboutpage">
      <button onClick={tap}>
        <Brand motion={prefs.motion} />
      </button>
      <h3>Share 2.1</h3>
      <p>{t('Личные переписки, группы и каналы.')}</p>
      <button className="link" onClick={() => go('settings', undefined, 'help')}>
        {t('Помощь')}
      </button>
      {visible && data.admin && (
        <Dialog title="Управление Share" close={() => show(false)}>
          <div className="adminarea">
            <p>База данных · {storage || 'Подключение…'}</p>
            <Row
              icon={<Verify />}
              title="Официальный канал"
              sub="Передать моему аккаунту и открыть"
              onClick={async () => {
                if (await request('admin', { mode: 'claim' })) {
                  show(false)
                  open('share-news')
                }
              }}
            />
            <input
              className="field"
              placeholder="@username"
              value={handle}
              onChange={(e) => input(normalize(e.target.value))}
            />
            <div className="choice">
              <button disabled={busy || !validHandle(handle)} className="cta" onClick={() => apply(true)}>
                Выдать значок
              </button>
              <button
                className="cta neutral"
                disabled={busy || !validHandle(handle)}
                onClick={() => apply(false)}
              >
                Снять
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
export function Post({ msg }: { msg: Msg }) {
  const [target, select] = useState(lang === 'ru' ? 'en' : lang),
    [translated, set] = useState(''),
    [busy, wait] = useState(false)
  const { toast } = useApp()
  useEffect(() => {
    set('')
  }, [msg.text, target])
  async function translate() {
    if (translated) {
      set('')
      return
    }
    if (busy) return
    const ready = t(msg.text, target)
    if (ready !== msg.text || (target === 'ru' && t(msg.text, 'en') !== msg.text)) {
      set(ready)
      return
    }
    wait(true)
    try {
      const Translator = (window as any).Translator
      const sourceLanguage = /[а-яё]/i.test(msg.text) ? 'ru' : 'en'
      if (Translator && sourceLanguage !== target) {
        try {
          const tr = await Translator.create({ sourceLanguage, targetLanguage: target })
          const text = await tr.translate(msg.text)
          tr.destroy()
          set(text)
          return
        } catch {}
      }
      const result = await api('translate', { id: msg.id, lang: target })
      set(result.text)
    } catch {
      toast(t('Перевод недоступен на этом устройстве'))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <span className="posttext">
        <RichText text={translated || msg.text} />
      </span>
      <span className="translate" onDoubleClick={(e) => e.stopPropagation()}>
        <button disabled={busy} onClick={translate}>
          <Languages size={15} />
          {busy ? '…' : t(translated ? 'Оригинал' : 'Перевести')}
        </button>
        <select
          aria-label={t('Язык приложения')}
          value={target}
          disabled={busy}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(languages).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </span>
    </>
  )
}
