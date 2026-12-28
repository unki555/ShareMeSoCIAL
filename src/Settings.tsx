import { pushStatus, enablePush, disablePush, pushSupported } from './push'
import { t, t as tr } from './lang'
import { HandleField, Languages } from './Auth'
import { About } from './Social'
import { Admin } from './Admin'
import { ChevronRight } from 'lucide-react'
import {
  Bell,
  Check,
  Film,
  KeyRound,
  Laptop,
  LogOut,
  MonitorSmartphone,
  Palette,
  Text,
  Volume2,
  Wallpaper,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { QR } from './Auth'
import { day, onlineMode, time } from './model'
import { settings } from './Sidebar'
import { api } from './store'
import { Brand, Dialog, Panel, PhotoPicker, Row, Toggle, useApp } from './ui'
type Session = { current: boolean; id: string; device: string; at: number }
export function Settings() {
  const { me, person, nav, run, prefs, update, toast, go, back, confirm, logout } = useApp()
  const id = nav.topic || 'profile'
  const self = person(me)
  const [handle, username] = useState(self.handle || ''),
    [name, set] = useState(self.name),
    [bio, about] = useState(self.bio || ''),
    [photo, change] = useState(self.photo || ''),
    [editing, edit] = useState(false),
    [old, prev] = useState(''),
    [next, pass] = useState(''),
    [sessions, list] = useState<Session[]>([])
  const [push, setPush] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  useEffect(() => {
    if (id !== 'notifications') return
    pushStatus().then(setPush).catch(() => setPush(false))
  }, [id])
  async function togglePush() {
    if (pushBusy) return
    setPushBusy(true)
    try {
      if (push) await disablePush()
      else await enablePush()
      setPush(!push)
      toast(push ? 'Push-уведомления отключены' : 'Push-уведомления включены')
    } catch (e) { toast((e as Error).message) }
    finally { setPushBusy(false) }
  }
  const url = location.origin + location.pathname
  function devices() {
    if (onlineMode)
      api('devices')
        .then((v) => list(v.devices))
        .catch((e) => toast((e as Error).message))
    else list([{ id: 'this', device: 'Этот браузер', at: Date.now(), current: true }])
  }
  useEffect(() => {
    if (id === 'devices') {
      devices()
      const i = window.setInterval(devices, 18000)
      return () => clearInterval(i)
    }
  }, [id])
  async function apply() {
    if (await run({ op: 'profile', handle, name, bio, photo, hide: self.hide, closed: self.closed })) {
      toast('Профиль сохранён')
      if (matchMedia('(max-width:760px)').matches) back()
    }
  }
  const invite = async () => {
    try {
      await navigator.clipboard.writeText('Мой профиль в Share — @' + self.handle + '\n' + url)
      toast('Приглашение скопировано')
    } catch {
      toast('Ваше имя в Share — @' + self.handle)
    }
  }
  const toggle = (k: 'hide' | 'closed') =>
    run({
      op: 'profile',
      name: self.name,
      bio: self.bio,
      photo: self.photo,
      hide: self.hide,
      closed: self.closed,
      [k]: !self[k],
    })
  const password = async () => {
    try {
      await api('password', { old, next })
      edit(false)
      prev('')
      pass('')
      toast('Пароль изменён')
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const revoke = (id: string) =>
    confirm(
      'Завершить сеанс?',
      id === 'others'
        ? 'На остальных устройствах нужно будет войти заново.'
        : 'На этом устройстве потребуется повторный вход.',
      async () => {
        try {
          await api('revoke', { id })
          devices()
        } catch (e) {
          toast((e as Error).message)
        }
      },
      'Завершить',
    )
  return (
    <Panel title={id === 'admin' ? 'Управление Share' : settings.find((s) => s.id === id)?.name || 'Настройки'} extra={id==='profile'?<button className="profile-done" disabled={!name.trim()} onClick={apply}>{tr('Готово')}</button>:undefined}>
      {id === 'admin' && <Admin />}
      {id === 'profile' && (
        <div className="profileedit">
          <PhotoPicker value={photo} change={change} />
          <div className="profile-fields">
            <label className="profile-field-line">
              <span>{tr('Имя')}</span>
              <input className="field" placeholder={tr('Имя')} maxLength={48} value={name} onChange={(e) => set(e.target.value)}/>
            </label>
            <label className="profile-field-line handle-line">
              <span>{t('Юзернейм')}</span>
              <HandleField value={handle} onChange={username} original={self.handle}/>
            </label>
          </div>
          <label className="profile-about">
            <span>{tr('О себе')}</span>
            <textarea className="field" value={bio} placeholder={tr('Расскажите о себе')} maxLength={220} onChange={e=>about(e.target.value)}/>
          </label>
          <button className="cta profile-save" disabled={!name.trim()} onClick={apply}>{tr('Сохранить')}</button>
        </div>
      )}
      {id === 'invite' && (
        <div className="aboutpage">
          <QR value={url} />
          <h2>{tr('Пригласить в Share')}</h2>
          <p>
            {tr('Откройте ссылку и найдите меня по имени')} <b>@{self.handle}</b>.
          </p>
          <p className="hint">{tr('Ссылка должна быть доступна собеседнику.')}</p>
          <button className="cta" onClick={invite}>
            {tr('Скопировать приглашение')}
          </button>
        </div>
      )}
      {id === 'notifications' && (
        <>
          <div className="card">
            <Row
              icon={<Bell />}
              title={tr('Уведомления в Share')}
              sub={tr('Показывать новые сообщения в других чатах')}
              onClick={() => update({ notify: !prefs.notify })}
              extra={<Toggle on={prefs.notify} />}
            />
            <Row
              icon={<Volume2 />}
              title={tr('Звук сообщения')}
              onClick={() => update({ sound: !prefs.sound })}
              extra={<Toggle on={prefs.sound} />}
            />
          </div>
          <div className="card">
            <Row
              icon={<Bell />}
              title="Push-уведомления на этом устройстве"
              sub={pushBusy ? 'Подключение…' : pushSupported() ? 'Уведомления даже при закрытом Share, без текста сообщений' : 'На iPhone добавьте Share на экран «Домой» через Safari'}
              onClick={togglePush}
              extra={<Toggle on={push} />}
            />
          </div>
          <div className="card">
            <Row
              title={tr('Чаты без звука')}
              sub={String(prefs.muted.length)}
              extra={prefs.muted.length ? <span className="blue">{tr('Включить все')}</span> : null}
              onClick={prefs.muted.length ? () => update({ muted: [] }) : undefined}
            />
          </div>
        </>
      )}
      {id === 'privacy' && (
        <>
          <div className="card">
            <Row
              icon={<KeyRound />}
              title={tr('Пароль для входа')}
              sub={tr('Изменить пароль')}
              onClick={onlineMode ? () => edit(true) : undefined}
            />
            <Row
              icon={<MonitorSmartphone />}
              title={tr('Устройства')}
              onClick={() => go('settings', undefined, 'devices')}
            />
          </div>
          <h4>{tr('Конфиденциальность')}</h4>
          <div className="card">
            <Row
              title={tr('Скрывать статус «в сети»')}
              extra={<Toggle on={!!self.hide} />}
              onClick={() => toggle('hide')}
            />
            <Row
              title={tr('Только знакомые')}
              sub={tr('Новые диалоги и приглашения только от тех, с кем уже есть личный чат')}
              extra={<Toggle on={!!self.closed} />}
              onClick={() => toggle('closed')}
            />
          </div>
          {editing && (
            <Dialog title={tr('Изменить пароль')} close={() => edit(false)}>
              <input
                className="field"
                placeholder={tr('Текущий пароль')}
                type="password"
                value={old}
                onChange={(e) => prev(e.target.value)}
              />
              <input
                className="field"
                type="password"
                placeholder={tr('Новый пароль, от 8 символов')}
                value={next}
                onChange={(e) => pass(e.target.value)}
              />
              <button className="cta" disabled={next.length < 8 || !old} onClick={password}>
                {tr('Сохранить')}
              </button>
            </Dialog>
          )}
        </>
      )}
      {id === 'devices' && (
        <>
          <h4>{tr('Активные сеансы')}</h4>
          <div className="card">
            {sessions.map((s) => (
              <Row
                key={s.id}
                icon={<Laptop />}
                title={s.device}
                sub={(s.current ? t('Это устройство') + ' · ' : '') + t(day(s.at)) + ' ' + time(s.at)}
                onClick={s.current ? undefined : () => revoke(s.id)}
                extra={s.current ? <Check className="blue" /> : <LogOut size={18} />}
              />
            ))}
          </div>
          {sessions.length > 1 && (
            <div className="card">
              <Row
                className="danger"
                title={tr('Завершить другие сеансы')}
                onClick={() => revoke('others')}
              />
            </div>
          )}
          <p className="hint">
            {tr(
              'Для входа на другом устройстве отсканируйте его QR-код камерой телефона с открытым аккаунтом Share.',
            )}
          </p>
        </>
      )}
      {id === 'appearance' && (
        <>
          <div className="card">
            <Row
              icon={<Palette />}
              title={tr('Светлая тема')}
              onClick={() => update({ light: !prefs.light })}
              extra={<Toggle on={prefs.light} />}
            />
            <Row
              icon={<Film />}
              title={tr('Анимации')}
              sub={tr('Логотип, отправка сообщений и переходы')}
              onClick={() => update({ motion: !prefs.motion })}
              extra={<Toggle on={prefs.motion} />}
            />
            <Row
              icon={<Wallpaper />}
              title={tr('Обои Share: Космос')}
              onClick={() => update({ wallpaper: !prefs.wallpaper })}
              extra={<Toggle on={prefs.wallpaper} />}
            />
            <Row
              icon={<Text />}
              title={tr('Текст')}
              sub={prefs.size + ' пкс'}
              extra={
                <input
                  type="range"
                  min="14"
                  max="22"
                  aria-label={tr('Размер текста')}
                  value={prefs.size}
                  onChange={(e) => update({ size: Number(e.target.value) })}
                />
              }
            />
          </div>
          <div className="appearance">
            <div className="bubble">{tr('Как тебе новый фон?')}</div>
            <div className="mine">
              <div className="bubble">{tr('Отлично! 💙')}</div>
            </div>
          </div>
        </>
      )}
      {id === 'keys' && (
        <>
          <div className="card">
            <Row
              title={tr('Отправлять по Enter')}
              sub={tr('На компьютере')}
              extra={<Toggle on={prefs.enter} />}
              onClick={() => update({ enter: !prefs.enter })}
            />
          </div>
          <div className="card">
            {[
              ['Поиск по чатам', 'Ctrl + K'],
              ['Поиск в переписке', 'Ctrl + F'],
              ['Новая строка', 'Shift + Enter'],
              ['Отправить', 'Ctrl + Enter'],
              ['Назад', 'Esc'],
            ].map(([s, k]) => (
              <Row key={k} title={s} extra={<kbd>{k}</kbd>} />
            ))}
          </div>
        </>
      )}
      {id === 'language' && (
        <div className="card">
          <Languages />
        </div>
      )}
      {id === 'about' && <About />}
      {id === 'help' && (
        <div className="card faq">
          {[
            [
              'Как начать переписку?',
              'Нажмите «+» над списком чатов и выберите «Новый чат». Введите имя собеседника без пробелов.',
            ],
            [
              'Как ответить или поставить реакцию?',
              'Нажмите правой кнопкой мыши на сообщение или удерживайте пузырёк на телефоне. Двойное нажатие ставит сердце. Чтобы ответить, смахните сообщение влево.',
            ],
            [
              'Как создать канал?',
              'Нажмите «+» и выберите «Создать канал». Введите название. Участников можно добавить на экране канала, нажав на его заголовок.',
            ],
            [
              'Как записать голосовое?',
              'Нажмите на микрофон и разрешите запись. Для отправки нажмите на значок отправки. Лимит записи — 90 секунд.',
            ],
            [
              'Где изменить анимации?',
              'В настройках откройте «Оформление». Там же можно изменить тему и размер текста.',
            ],
          ].map(([t, d]) => (
            <details key={t}>
              <summary>
                <ChevronRight size={19} />
                {tr(t)}
              </summary>
              <p>{tr(d)}</p>
            </details>
          ))}
        </div>
      )}
    </Panel>
  )
}
