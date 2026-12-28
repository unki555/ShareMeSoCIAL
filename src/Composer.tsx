import { t, t as tr } from './lang'
import {
  Camera, Video,
  Check,
  File,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pencil,
  Reply,
  SendHorizontal,
  Smile,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Attachment, Msg, Room } from './model'
import { clock, onlineMode, preview, uid } from './model'
import { api, local, save } from './store'
import { Dialog, Icon, readFile, Row, titleFor, useApp } from './ui'
const emoji =
  '😀 😁 😂 🤣 😊 😇 🥰 😍 🤩 😘 😋 😎 🥹 🧐 🤓 😌 😭 🥲 😮 🤯 😅 😴 🤔 🫡 😏 🤗 🫠 😁 😶 😬 😢 😱 👍 👎 👏 🙌 🤝 🤟 👌 ✌️ 👋 💪 🙏 🫶 👀 ❤️ 💙 💜 💔 💫 ✨ 🔥 💥 🌈 ☀️ ❄️ 🌙 ⭐ 🥳 🐾 🐱 🐶 🏔️ ⛷️ 🏂 🏕️ 🎵 🚀 🎉 📸 🎁 ☕ 🍕 🍓 🥑 🌊 🌲 🌸 🌻'.split(
    ' ',
  )
export type Draft = { msg: Msg; edit: boolean }
export function Composer({
  r,
  draft,
  setDraft,
  fly,
}: {
  r: Room
  draft: Draft | null
  setDraft: (d: Draft | null) => void
  fly: (id: string, rect: DOMRect) => void
}) {
  const { me, prefs, run, toast, data } = useApp()
  const key = 'draft-' + me + '-' + r.id
  const [value, set] = useState(() => local(key, '')),
    [pending, sending] = useState(false),
    [menu, pop] = useState(''),
    [file, attach] = useState<Attachment>(),
    [rec, recording] = useState(false),
    [secs, seconds] = useState(0),
    [round, setRound] = useState(false),
    [streamPreview, setStreamPreview] = useState<MediaStream>()
  const previewVideo = useRef<HTMLVideoElement>(null), starting = useRef(false)
  useEffect(() => { if (previewVideo.current && streamPreview) previewVideo.current.srcObject = streamPreview }, [streamPreview])
  const box = useRef<HTMLTextAreaElement>(null),
    input = useRef<HTMLInputElement>(null),
    bar = useRef<HTMLDivElement>(null)
  const time = useRef(0),
    recorder = useRef<MediaRecorder | null>(null),
    abort = useRef(false),
    mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abort.current = true
      if (recorder.current?.state === 'recording') recorder.current.stop()
      recorder.current?.stream.getTracks().forEach((t) => t.stop())
    }
  }, [])
  useEffect(() => {
    if (!rec) return
    const tick = setInterval(() => seconds((x) => x + 1), 1000)
    return () => clearInterval(tick)
  }, [rec])
  useEffect(() => {
    if (secs >= (round ? 45 : 90) && recorder.current?.state === 'recording') recorder.current.stop()
  }, [secs, round])
  useLayoutEffect(() => {
    const t = box.current
    if (t) {
      t.style.height = 'auto'
      t.style.height = Math.min(138, t.scrollHeight) + 'px'
    }
  }, [value, rec])
  useEffect(() => {
    if (!draft) return
    if (draft.edit) set(draft.msg.text)
    box.current?.focus()
  }, [draft])
  useEffect(() => {
    if (!menu) return
    const off = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) pop('')
    }
    window.addEventListener('pointerdown', off)
    return () => window.removeEventListener('pointerdown', off)
  }, [menu])
  function write(v: string) {
    if (pending) return
    set(v)
    if (!draft?.edit) save(key, v)
    if (onlineMode && v && Date.now() - time.current > 2400) {
      time.current = Date.now()
      api('typing', { room: r.id }).catch(() => {})
    }
  }
  function cancel() {
    if (draft?.edit) set(local(key, ''))
    setDraft(null)
  }
  async function send(f = file) {
    const text = value.trim()
    if (pending || (!text && !f)) return
    pop('')
    if (draft?.edit) {
      if (!text) return
      sending(true)
      if (await run({ op: 'edit', room: r.id, id: draft.msg.id, value: text })) cancel()
      sending(false)
      return
    }
    const msg: Msg = { id: uid(), text, by: me, at: Date.now(), file: f, reply: draft?.msg.id }
    const rect = box.current?.getBoundingClientRect() || bar.current!.getBoundingClientRect()
    fly(msg.id, rect)
    sending(true)
    set('')
    attach(undefined)
    setDraft(null)
    const result = await run({ op: 'send', room: r.id, msg })
    if (result) save(key, '')
    else {
      set(text)
      attach(f)
      setDraft(draft)
    }
    sending(false)
    if (window.innerWidth > 760) box.current?.focus()
  }
  async function pick(f?: File) {
    if (!f) return
    if (f.size > 4 * 1024 * 1024 || !f.size) {
      toast('Выберите непустой файл до 4 МБ')
      return
    }
    const img = /^image\/(png|jpeg|gif|webp)$/.test(f.type)
    const video = /^video\/(mp4|webm)$/.test(f.type)
    const url = await readFile(img || video ? f : new Blob([f], { type: 'application/octet-stream' }))
    attach({ url, kind: img ? 'image' : video ? 'video' : 'file', size: f.size, name: f.name })
  }
  function choose(accept: string, camera = false) {
    pop('')
    const i = input.current!
    i.accept = accept
    if (camera) i.setAttribute('capture', 'environment')
    else i.removeAttribute('capture')
    i.click()
  }
  async function start(video = false) {
    if (starting.current || recorder.current?.state === 'recording') return
    starting.current = true
    pop('')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia(video ? { audio: true, video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } } : { audio: true })
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const chunks: Blob[] = []
      const options: MediaRecorderOptions = video
        ? { videoBitsPerSecond: 450000, audioBitsPerSecond: 48000 }
        : { audioBitsPerSecond: 64000 }
      if (video) {
        const mime = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t))
        if (mime) options.mimeType = mime
      }
      const media = new MediaRecorder(stream, options)
      const start = Date.now()
      recorder.current = media
      abort.current = false
      let bytes = 0
      media.ondataavailable = (e) => {
        if (e.data.size) { chunks.push(e.data); bytes += e.data.size }
        if (bytes >= 3600000 && media.state === 'recording') media.stop()
      }
      media.onstop = async () => {
        stream!.getTracks().forEach((t) => t.stop())
        if (!mounted.current) return
        recording(false)
        setStreamPreview(undefined)
        setRound(false)
        seconds(0)
        if (abort.current || !chunks.length) return
        const type = media.mimeType.split(';')[0]
        const b = new Blob(chunks, { type })
        if (!b.size || b.size > 4194304) { toast('Запись превышает 4 МБ'); return }
        if (video && !/^video\/(mp4|webm)$/.test(type)) { toast('Формат записи не поддерживается'); return }
        const url = await readFile(b)
        if (mounted.current)
          await send({
            kind: video ? 'video' : 'voice',
            ...(video ? { round: true } : {}),
            url,
            name: (video ? 'Видеокружок.' : 'Голосовое.') + type.split('/')[1],
            seconds: Math.max(1, (Date.now() - start) / 1000),
            size: b.size,
          })
      }
      setRound(video)
      if (video) setStreamPreview(stream)
      media.start(1000)
      recording(true)
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      toast(video ? 'Разрешите доступ к камере и микрофону' : 'Для записи разрешите доступ к микрофону в браузере')
    } finally { starting.current = false }
  }
  function insert(e: string) {
    const b = box.current!
    const i = b.selectionStart
    const v = value.slice(0, i) + e + value.slice(b.selectionEnd)
    if (v.length <= 4000) write(v)
    b.focus()
    requestAnimationFrame(() => b.setSelectionRange(i + e.length, i + e.length))
  }
  return (
    <div className="composer" ref={bar}>
      {menu === 'emoji' && (
        <div className="pop emojibox">
          {emoji.map((e, i) => (
            <button type="button" key={i} onClick={() => insert(e)}>
              {e}
            </button>
          ))}
        </div>
      )}
      {menu === 'paper' && (
        <div className="pop attaches">
          <Row
            title={tr('Фото или видео')}
            className="attachment-option tone-blue"
            icon={<ImageIcon />}
            extra={null}
            onClick={() => choose('image/*,video/*')}
          />
          <Row title="Видеокружок" className="attachment-option tone-purple" icon={<Video />} extra={null} onClick={()=>start(true)} />
          <Row title='Снять фото' className="attachment-option tone-green" icon={<Camera />} extra={null} onClick={() => choose('image/*', true)} />
          <Row title={tr('Файл')} className="attachment-option tone-purple" icon={<File />} extra={null} onClick={() => choose('*/*')} />
        </div>
      )}
      {draft && (
        <div className="replybar">
          {draft.edit ? <Pencil /> : <Reply />}
          <span>
            <b>{draft.edit ? 'Изменить сообщение' : titleFor(draft.msg, data, r, me)}</b>
            <span>{preview(draft.msg)}</span>
          </span>
          <Icon title={tr('Отмена')} onClick={cancel}>
            <X />
          </Icon>
        </div>
      )}
      <input
        ref={input}
        hidden
        type="file"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {rec && round && <div className="round-record"><video ref={previewVideo} autoPlay muted playsInline /><span>● {clock(secs)}</span></div>}
      <div className="composebar">
        {rec ? (
          <>
            <Icon
              title={tr('Отменить запись')}
              onClick={() => {
                abort.current = true
                recorder.current?.stop()
              }}
            >
              <Trash2 />
            </Icon>
            <span className="recording">
              <i />
              {clock(secs)}
              <span className="recording-waves" aria-hidden="true">{Array.from({length:28},(_,i)=><i key={i} style={{height:5+Math.round(Math.abs(Math.sin(i*1.72))*18),animationDelay:-(i%10)*.075+'s'}}/>)}</span>
            </span>
            <Icon title={tr('Отправить запись')} className="send" onClick={() => recorder.current?.stop()}>
              <SendHorizontal />
            </Icon>
          </>
        ) : (
          <>
            {!draft?.edit && (
              <Icon className="compose-attach" title={tr('Прикрепить')} onClick={() => pop(menu === 'paper' ? '' : 'paper')}>
                <Paperclip size={22} />
              </Icon>
            )}
            <div className="messageglass">
            <textarea
              ref={box}
              rows={1}
              placeholder={t(r.kind === 'channel' ? 'Публикация' : 'Сообщение')}
              aria-label={tr('Сообщение')}
              maxLength={4000}
              value={value}
              onChange={(e) => write(e.target.value)}
              onFocus={() => pop('')}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  pop('')
                  cancel()
                }
                if (
                  e.key === 'Enter' &&
                  !e.nativeEvent.isComposing &&
                  !e.shiftKey &&
                  (e.ctrlKey || e.metaKey || (prefs.enter && window.innerWidth > 760))
                ) {
                  e.preventDefault()
                  send()
                }
              }}
              onPaste={(e) => {
                if (e.clipboardData.files[0] && !draft?.edit) {
                  e.preventDefault()
                  pick(e.clipboardData.files[0])
                }
              }}
            />
            <Icon
              title={tr('Эмодзи')}
              className={menu === 'emoji' ? 'blue' : ''}
              onClick={() => pop(menu === 'emoji' ? '' : 'emoji')}
            >
              <Smile />
            </Icon>
            </div>
            {value.trim() || draft?.edit || pending ? (
              <Icon
                key="send"
                title={draft?.edit ? 'Сохранить' : 'Отправить'}
                disabled={pending}
                className="send"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => send()}
              >
                {draft?.edit ? <Check /> : <SendHorizontal size={22} fill="currentColor" />}
              </Icon>
            ) : (
              <Icon className="compose-mic" key="mic" title={tr('Записать голосовое')} onClick={() => start()}>
                <Mic size={22} />
              </Icon>
            )}
          </>
        )}
      </div>
      {file && (
        <Dialog title={tr('Отправить вложение')} variant="sheet" close={() => attach(undefined)}>
          {file.kind === 'image' ? (
            <img src={file.url} className="filepreview" alt="" />
          ) : file.kind === 'video' ? (
            <video controls className="filepreview" src={file.url} />
          ) : (
            <p className="break">{file.name}</p>
          )}
          <input
            className="field"
            placeholder={tr('Подпись')}
            maxLength={4000}
            value={value}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send()
            }}
          />
          <button className="cta" onClick={() => send()}>
            {tr('Отправить')}
          </button>
        </Dialog>
      )}
    </div>
  )
}
