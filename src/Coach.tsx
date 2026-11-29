// 기능 소개 카드(오늘 탭)와 코치 화면. 규칙은 intro.ts·coach.ts, 여기는 화면만 (design/DECISIONS.md 13번).
import { Icon, type IconName } from './Icon.tsx'
import { pickIntro, snoozeValue, type IntroId } from './intro.ts'
import { openProgressView } from './Progress.tsx'
import { actions, type State } from './store.ts'
import { streakInfo } from './todayData.ts'
import { PRESETS } from './widgetPresets.ts'

export interface CoachNav { goProgress: () => void; editWidgets: () => void }

const ICON: Record<IntroId, IconName> = { examPreset: 'grid', recall: 'repeat', wrong: 'pencil', exam: 'flag', catchup: 'list', streak: 'target', widgets: 'grid' }
const setIntro = (s: State, id: IntroId, v: string) => actions.setSettings({ intros: { ...s.settings.intros, [id]: v } })

/** 소개의 '하기' 버튼이 하는 일 */
export function runIntro(s: State, id: IntroId, nav: CoachNav) {
  if (id === 'examPreset') actions.setSettings({ widgets: PRESETS.find((p) => p.id === 'exam')!.slots.map((x) => ({ ...x })), myWidgets: s.settings.widgets })
  else if (id === 'recall') { openProgressView('review'); nav.goProgress() }
  else if (id === 'wrong') actions.setSettings({ widgets: [...s.settings.widgets, { id: 'wrong', size: 's1' }] })
  else if (id === 'exam') nav.goProgress()
  else if (id === 'catchup') actions.setSettings({ autoSpread: true })
  else if (id === 'widgets') nav.editWidgets()
}

/** 오늘 탭: 쓸 때가 된 기능 하나를 한 번만 소개 */
export function IntroCard({ s, today, nav }: { s: State; today: string; nav: CoachNav }) {
  const streak = streakInfo(s, today, s.settings.streakMinSec).count
  const it = pickIntro(s, today, streak)
  if (!it) return null
  const only = it.id === 'streak'
  return (
    <section className="intro" role="region" aria-label={`새 기능 소개: ${it.name}`}>
      <span className="in-ic" aria-hidden="true"><Icon name={ICON[it.id]} size={18} stroke={2} /></span>
      <div className="in-b">
        <span className="in-tag">기능 소개 · {it.name}</span>
        <b>{it.head}</b>
        <p>{it.body}</p>
        <div className="in-acts">
          <button className="chip dark" onClick={() => { setIntro(s, it.id, 'done'); runIntro(s, it.id, nav) }}>{it.act}</button>
          {!only && <button className="chip" onClick={() => setIntro(s, it.id, snoozeValue(today))}>나중에</button>}
          {!only && <button className="chip" onClick={() => setIntro(s, it.id, 'off')}>안 쓸래요</button>}
        </div>
      </div>
    </section>
  )
}
