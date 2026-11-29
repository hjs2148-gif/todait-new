// 오늘 탭 맨 위 '지금 할 한 가지' (16번 3단계): 시작 · 한 것 기록. 보이는 동안 아래 '다음 공부' 바는 숨는다
import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { nowPick } from './now.ts'
import { todayReviews } from './progress.ts'
import { RetryRun } from './RetryUI.tsx'
import { setNowCardVisible } from './Stopwatch.tsx'
import { actions, type State } from './store.ts'
import { colorOf } from './view.ts'

export function NowCard({ s, today, onLog }: { s: State; today: string; onLog: (taskId: string) => void }) {
  const ref = useRef<HTMLElement>(null)
  const [run, setRun] = useState(false)
  const d = new Date()
  const pick = nowPick(s, today, d.getHours() * 60 + d.getMinutes())
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setNowCardVisible(!!el); return () => setNowCardVisible(false) }
    const io = new IntersectionObserver(([e]) => setNowCardVisible(e.isIntersecting), { threshold: 0.3 })
    io.observe(el)
    return () => { io.disconnect(); setNowCardVisible(false) }
  }, [!!pick])
  if (!pick) return null
  const color = pick.kind === 'study' ? colorOf(s, pick.item.task) : 'var(--s-y)'
  return (
    <section ref={ref} className="tcard now-card" aria-label="지금 할 한 가지">
      <div className="now-k"><i className="dot" style={{ background: color }} /><span>지금 할 한 가지</span><small>· {pick.why}</small></div>
      <b className="now-h">{pick.head}</b>
      <small className="now-s">{pick.sub}</small>
      {pick.kind === 'study' ? (
        <div className="now-b">
          <button className="chip dark" onClick={() => actions.startTimer(pick.item.task.id, today)}><Icon name="play" size={16} />시작</button>
          <button className="chip" onClick={() => onLog(pick.item.task.id)}><Icon name="pencil" size={16} />한 것 기록</button>
        </div>
      ) : (
        <div className="now-b">
          <button className="chip dark" onClick={() => setRun(true)}><Icon name="repeat" size={16} />다시 풀기 시작</button>
        </div>
      )}
      {run && <RetryRun s={s} list={todayReviews(s, today).retry.list} today={today} onClose={() => setRun(false)} />}
    </section>
  )
}
