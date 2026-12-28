import {
  ArrowLeft,
  AtSign,
  Check,
  CircleHelp,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LoaderCircle,
  QrCode,
  RefreshCw,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { normalize, validHandle } from './model'
import { api } from './store'
import { Bird, Brand, Dialog, Icon, PhotoPicker, Row } from './ui'
import { lang, languages, t } from './lang'

export function QR({ value }: { value: string }) {
  return (
    <div className="qr">
      <QRCodeSVG size={220} level="H" value={value} marginSize={3} bgColor="#ffffff" fgColor="#10141c" />
      <Bird size={39} />
    </div>
  )
}
export function Languages() {
  return (
    <div className="language-list">
      {Object.entries(languages).map(([code, name]) => (
        <Row
          key={code}
          title={name}
          onClick={() => {
            localStorage.setItem('share-lang', code)
            location.reload()
          }}
          extra={lang === code ? <Check className="blue" size={20} /> : null}
        />
      ))}
    </div>
  )
}
export function HandleField({
  value,
  onChange,
  original = '',
  optional = false,
  locked = false,
}: {
  value: string
  onChange: (s: string) => void
  original?: string
  optional?: boolean
  locked?: boolean
}) {
  const [status, set] = useState('')
  useEffect(() => {
    let alive = true
    if (value === original || (!value && optional)) {
      set('')
      return
    }
    if (!validHandle(value)) {
      set('От 3 до 24 символов. Начните с латинской буквы.')
      return
    }
    set('Проверяем…')
    const timer = setTimeout(
      () =>
        api('check', { id: value })
          .then((a) => {
            if (alive) set(a.type === 'free' && !a.owner ? 'Свободно' : 'Имя уже занято')
          })
          .catch(() => {
            if (alive) set('Ошибка соединения')
          }),
      330,
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [value, original, optional])
  return (
    <div className="editname">
      <div className="field userfield">
        <AtSign size={17} />
        <input
          aria-label={t('Имя пользователя')}
          disabled={locked}
          placeholder={t('Имя пользователя')}
          autoCapitalize="none"
          spellCheck={false}
          autoCorrect="off"
          maxLength={25}
          value={value}
          onChange={(e) => onChange(normalize(e.target.value))}
        />
      </div>
      {status && <small className={status === 'Свободно' ? 'good' : 'muted'}>{t(status)}</small>}
    </div>
  )
}
type Step = 'user' | 'pass' | 'profile' | 'qr'
export function SignIn({ finish }: { finish: () => void }) {
  const [step, go] = useState<Step>('user'),
    [dialog, modal] = useState(''),
    [id, user] = useState(''),
    [pass, password] = useState(''),
    [code, owner] = useState(''),
    [name, display] = useState(''),
    [photo, pick] = useState(''),
    [bio, about] = useState(''),
    [reg, signup] = useState(false),
    [error, fail] = useState(''),
    [visible, show] = useState(false),
    [busy, wait] = useState(false),
    [success, setSuccess] = useState(false),
    [pair, link] = useState(''),
    [refresh, retry] = useState(0),
    [expired, expire] = useState(false)
  const reserved = id === 'crown' && reg
  const check = validHandle(id)
  const disabled =
    step === 'user' ? !check : step === 'pass' ? pass.length < 8 || (reserved && !code.trim()) : !name.trim()
  function back() {
    fail('')
    show(false)
    if (step === 'profile') go('pass')
    else {
      go('user')
      password('')
      owner('')
    }
  }
  useEffect(() => {
    if (step !== 'qr') return
    let active = true,
      timer = 0
    link('')
    expire(false)
    fail('')
    api('pair/start', {})
      .then(async (pair) => {
        if (!active) return
        link(location.origin + location.pathname + '#pair=' + pair.id)
        const poll = async () => {
          if (!active) return
          try {
            const result = await api('pair/poll', pair)
            if (!active) return
            if (result.done) finish()
            else timer = window.setTimeout(poll, 1800)
          } catch {
            if (active) expire(true)
          }
        }
        timer = window.setTimeout(poll, 1800)
      })
      .catch(() => {
        if (active) expire(true)
      })
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [step, refresh])
  async function next(e: React.FormEvent) {
    e.preventDefault()
    if (disabled || busy) return
    fail('')
    wait(true)
    try {
      if (step === 'user') {
        const info = await api('check', { id })
        if (info.type === 'room') throw Error('Это имя канала или группы')
        if (info.type === 'free' && info.limited) throw Error('На этом устройстве уже создан аккаунт')
        signup(info.type === 'free')
        go('pass')
      } else if (step === 'pass' && reg) {
        show(false)
        go('profile')
      } else {
        await api(reg ? 'register' : 'login', { id, pass, ...(reg ? { name, bio, photo, code } : {}) })
        password('')
        owner('')
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setSuccess(true)
          await new Promise(resolve => setTimeout(resolve, 420))
        }
        finish()
      }
    } catch (err) {
      const msg = (err as Error).message
      fail(msg)
      if (msg.includes('код владельца')) go('pass')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="authview">
      <div className="silk" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className={'authcard step-' + step + (success?' auth-success':'')}>
        {success && <div className="auth-success-layer" role="status" aria-label="Вход выполнен"><Brand motion={false}/><span><Check size={44} strokeWidth={3}/></span></div>}
        <div className="authcorner">
          {step === 'user' ? (
            <button className="languagepick" onClick={() => modal('language')} title={t('Язык приложения')}>
              <Globe size={20} />
              {lang.toUpperCase()}
            </button>
          ) : (
            <Icon title={t('Назад')} onClick={back}>
              <ArrowLeft />
            </Icon>
          )}
          <Icon title={t('Помощь')} onClick={() => modal('help')}>
            <CircleHelp size={21} />
          </Icon>
        </div>
        {step === 'qr' ? (
          <div className="authform qrbox enter">
            {expired ? (
              <button className="qrrefresh" onClick={() => retry(refresh + 1)}>
                <RefreshCw />
                {t('Обновить код')}
              </button>
            ) : pair ? (
              <QR value={pair} />
            ) : (
              <div className="qrrefresh">
                <LoaderCircle className="spin" />
              </div>
            )}
            <h2>{t('Вход по QR-коду')}</h2>
            <p>{t('Отсканируйте код на устройстве, где уже открыт Share, и подтвердите вход.')}</p>
          </div>
        ) : (
          <form className="authform enter" key={step} onSubmit={next}>
            {step !== 'profile' ? (
              <Brand motion={!matchMedia('(prefers-reduced-motion: reduce)').matches} />
            ) : (
              <PhotoPicker value={photo} change={pick} error={fail} />
            )}
            <div className="authbox">
            {step === 'user' ? (
              <>
                <h2>{t('Ваш юзернейм')}</h2>
                <p>{t('Для входа или создания аккаунта')}</p>
                <label className="authinput">
                  <AtSign size={20} />
                  <input
                    autoFocus
                    aria-label={t('Имя пользователя')}
                    autoComplete="username"
                    placeholder="username"
                    value={id}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={25}
                    onChange={(e) => {
                      user(normalize(e.target.value))
                      fail('')
                    }}
                  />
                  {check && <Check className="good" size={19} />}
                </label>
                {id && !check && (
                  <p className="note">{t('От 3 до 24 символов. Начните с латинской буквы.')}</p>
                )}
              </>
            ) : step === 'pass' ? (
              <>
                <h2>{t(reg ? 'Придумайте пароль' : 'Введите пароль')}</h2>
                <p>@{id}</p>
                <input hidden readOnly autoComplete="username" value={id} />
                <label className="authinput">
                  <KeyRound size={20} />
                  <input
                    aria-label={t('Пароль')}
                    autoFocus
                    type={visible ? 'text' : 'password'}
                    autoComplete={reg ? 'new-password' : 'current-password'}
                    placeholder={t('Пароль')}
                    value={pass}
                    maxLength={128}
                    onChange={(e) => {
                      password(e.target.value)
                      fail('')
                    }}
                  />
                  <Icon title={t(visible ? 'Скрыть' : 'Показать')} onClick={() => show(!visible)}>
                    {visible ? <EyeOff size={20} /> : <Eye size={20} />}
                  </Icon>
                </label>
                {reg && <p className="note">{t('Не менее 8 символов')}</p>}
                {reserved && (
                  <input
                    className="field"
                    placeholder={t('Код владельца')}
                    type="password"
                    autoComplete="off"
                    value={code}
                    onChange={(e) => owner(e.target.value)}
                  />
                )}
              </>
            ) : (
              <>
                <h2>{t('Ваш профиль')}</h2>
                <p>@{id}</p>
                <input
                  className="field"
                  autoFocus
                  autoComplete="name"
                  maxLength={48}
                  aria-label={t('Имя')}
                  placeholder={t('Имя')}
                  value={name}
                  onChange={(e) => display(e.target.value)}
                />
                <textarea
                  className="field"
                  placeholder={t('О себе')}
                  maxLength={220}
                  value={bio}
                  onChange={(e) => about(e.target.value)}
                />
              </>
            )}
            {error && (
              <p role="alert" className="loginerror">
                {t(error)}
              </p>
            )}
            <button type="submit" className="cta" disabled={disabled || busy}>
              {busy ? (
                <LoaderCircle className="spin" />
              ) : (
                t(step === 'profile' ? 'Создать аккаунт' : step === 'pass' && !reg ? 'Войти' : 'Продолжить')
              )}
            </button>
            </div>
          </form>
        )}
        <div className="authfoot">
          {step === 'user' && (
            <button className="link" onClick={() => go('qr')}>
              <QrCode size={19} />
              {t('Войти по QR-коду')}
            </button>
          )}
          {step === 'qr' && (
            <button className="link" onClick={back}>
              {t('Войти по имени')}
            </button>
          )}
          {step === 'pass' && (
            <button className="link" onClick={back}>
              {t('Изменить имя пользователя')}
            </button>
          )}
        </div>
      </div>
      {dialog && (
        <Dialog close={() => modal('')} title={t(dialog === 'help' ? 'Помощь' : 'Язык приложения')}>
          {dialog === 'language' ? (
            <Languages />
          ) : (
            <>
              <p>{t('Введите имя пользователя. Если оно свободно, задайте пароль и оформите профиль.')}</p>
              <p>{t('От 3 до 24 символов. Начните с латинской буквы.')}</p>
              <p>
                {t(
                  'В этом браузере можно создать один аккаунт. Войти в существующий можно с другого устройства.',
                )}
              </p>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
