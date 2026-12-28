import { t, t as tr } from './lang'
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { clock, onlineMode, uid } from './model'
import { api } from './store'
import { Avatar, Icon, useApp } from './ui'
export type Dial = { person: string; video: boolean }
type Signal = {
  id: string
  person: string
  kind: 'offer' | 'answer' | 'end'
  sdp?: RTCSessionDescriptionInit
  video: boolean
}
type Call = Dial & { id: string; incoming: boolean; offer?: RTCSessionDescriptionInit }
export function Calls({ bind, log }: { bind: (cb: (d: Dial) => void) => void; log: (c: Call) => void }) {
  const { person, toast } = useApp()
  const [call, show] = useState<Call>(),
    [state, display] = useState(''),
    [seconds, tick] = useState(0),
    [mic, sound] = useState(true),
    [cam, video] = useState(true)
  const active = useRef<Call | null>(null),
    remote = useRef<HTMLVideoElement>(null),
    local = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null),
    peer = useRef<RTCPeerConnection | null>(null),
    timeout = useRef(0)
  function signal(c: Call, kind: string, sdp?: RTCSessionDescription | null) {
    if (onlineMode)
      return api('signal', { id: c.id, to: c.person, video: c.video, kind, sdp: sdp?.toJSON() }).catch(() => {
        toast('Не удалось передать вызов')
        end(false)
      })
  }
  function end(notify = true) {
    if (notify && active.current) signal(active.current, 'end')
    active.current = null
    clearTimeout(timeout.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    if (peer.current) {
      peer.current.onconnectionstatechange = null
      peer.current.close()
      peer.current = null
    }
    show(undefined)
    display('')
    tick(0)
    sound(true)
    video(true)
  }
  function begin(c: Call) {
    active.current = c
    show(c)
    log(c)
    display(c.incoming ? 'Входящий звонок' : 'Подключение…')
    timeout.current = window.setTimeout(() => {
      if (active.current?.id === c.id) {
        toast('Вызов завершён')
        end()
      }
    }, 60000)
    if (!c.incoming && onlineMode) connect(c)
  }
  async function connect(c: Call) {
    try {
      display('Подключение…')
      const s = await navigator.mediaDevices.getUserMedia({ video: c.video, audio: true })
      if (active.current !== c) {
        s.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = s
      if (local.current) local.current.srcObject = s
      const ice = await api('ice', {})
      if (active.current !== c) return
      const pc = new RTCPeerConnection(ice)
      peer.current = pc
      s.getTracks().forEach((t) => pc.addTrack(t, s))
      pc.ontrack = ({ streams }) => {
        if (remote.current) remote.current.srcObject = streams[0]
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          clearTimeout(timeout.current)
          display('Разговор')
        }
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
          end()
          toast('Соединение прервано')
        }
      }
      if (c.offer) await pc.setRemoteDescription(c.offer)
      await pc.setLocalDescription(c.offer ? await pc.createAnswer() : await pc.createOffer())
      if (pc.iceGatheringState !== 'complete')
        await new Promise<void>((ok) => {
          const t = setTimeout(ok, 6500)
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') {
              clearTimeout(t)
              ok()
            }
          }
        })
      if (active.current !== c) return
      await signal(c, c.offer ? 'answer' : 'offer', pc.localDescription)
      if (!c.offer && pc.connectionState !== 'connected') display('Звоним…')
    } catch {
      if (active.current !== c) return
      toast('Проверьте доступ к микрофону и камере')
      end()
    }
  }
  useEffect(() => {
    bind((d) => {
      if (!active.current) begin({ ...d, id: uid(), incoming: false })
    })
    let checking = false,
      alive = true
    async function check() {
      if (checking) return
      checking = true
      try {
        const { signals }: { signals: Signal[] } = await api('signals', {})
        if (!alive) return
        for (const sig of signals) {
          if (sig.kind === 'offer' && !active.current) begin({ ...sig, offer: sig.sdp, incoming: true })
          else if (active.current?.id === sig.id && sig.person === active.current.person) {
            if (sig.kind === 'answer' && sig.sdp && peer.current?.signalingState === 'have-local-offer')
              await peer.current.setRemoteDescription(sig.sdp)
            if (sig.kind === 'end') end(false)
          }
        }
      } catch {
      } finally {
        checking = false
      }
    }
    const i = onlineMode ? window.setInterval(check, 1600) : 0
    return () => {
      alive = false
      clearInterval(i)
      end()
    }
  }, [])
  useEffect(() => {
    if (state !== 'Разговор') return
    const id = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(id)
  }, [state])
  if (!call) return null
  const p = person(call.person)
  const waiting = state === 'Входящий звонок'
  return (
    <div className="veil call-veil">
      <div className={'calldialog'+(call.video&&state==='Разговор'?' active-video':'')}>
        <video ref={remote} autoPlay playsInline className="remotevideo" />
        <video
          ref={local}
          autoPlay
          playsInline
          muted
          className={'localvideo ' + (!call.video || !cam ? 'hidden' : '')}
        />
        <div className="callmain">
          {(!call.video || state !== 'Разговор') && <Avatar p={p} size={104} />}
          <h2>{p.name}</h2>
          <p>{state === 'Разговор' ? clock(seconds) : t(state)}</p>
        </div>
        <div className="callbar">
          {waiting ? (
            <Icon className="accept" title={tr('Принять')} onClick={() => connect(call)}>
              <Phone />
            </Icon>
          ) : (
            <>
              <Icon
                title={tr('Микрофон')}
                disabled={!stream.current}
                onClick={() => {
                  stream.current?.getAudioTracks().forEach((t) => (t.enabled = !mic))
                  sound(!mic)
                }}
              >
                {mic ? <Mic /> : <MicOff />}
              </Icon>
              {call.video && (
                <Icon
                  title={tr('Камера')}
                  disabled={!stream.current}
                  onClick={() => {
                    stream.current?.getVideoTracks().forEach((t) => (t.enabled = !cam))
                    video(!cam)
                  }}
                >
                  {cam ? <Video /> : <VideoOff />}
                </Icon>
              )}
            </>
          )}
          <Icon title={tr('Завершить')} className="hang" onClick={() => end()}>
            <PhoneOff />
          </Icon>
        </div>
      </div>
    </div>
  )
}
