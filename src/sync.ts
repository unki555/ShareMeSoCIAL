type Schedule = ReturnType<typeof setTimeout>
type SyncOptions = {
  run: () => Promise<boolean>
  visible: () => boolean
  online: () => boolean
  now?: () => number
  setTimer?: (fn: () => void, delay: number) => Schedule
  clearTimer?: (timer: Schedule) => void
}

export function syncDelay(rtt: number, active: boolean, failures: number) {
  if (failures) return Math.min(15000, 750 * 2 ** Math.min(failures - 1, 5))
  return Math.max(active ? 150 : 300, (active ? 400 : 750) - rtt, Math.min(1200, rtt * 0.3))
}

export function createSyncLoop(opts: SyncOptions) {
  const now = opts.now ?? Date.now
  const setTimer = opts.setTimer ?? setTimeout
  const clearTimer = opts.clearTimer ?? clearTimeout
  let timer: Schedule | undefined
  let running = false, disposed = false, pending = false, failures = 0, activeUntil = now() + 15000
  function cancel() {
    if (timer !== undefined) clearTimer(timer)
    timer = undefined
  }
  function schedule(delay: number) {
    cancel()
    if (!disposed && opts.visible() && opts.online()) timer = setTimer(tick, delay)
  }
  async function tick() {
    cancel()
    if (disposed || !opts.visible() || !opts.online()) return
    if (running) { pending = true; return }
    running = true
    const start = now()
    try {
      if (await opts.run()) {
        failures = 0
      } else {
        failures++
      }
    } catch {
      failures++
    } finally {
      running = false
      if (pending && !failures) {
        pending = false
        schedule(0)
      } else {
        pending = false
        schedule(syncDelay(now() - start, now() < activeUntil, failures))
      }
    }
  }
  function wake() {
    activeUntil = now() + 15000
    cancel()
    if (!disposed && opts.visible() && opts.online()) {
      if (running) pending = true
      else schedule(0)
    }
  }
  return {
    wake,
    activity: () => { activeUntil = now() + 15000 },
    stop: () => { disposed = true; cancel() },
  }
}
