// 기능 소개 카드(오늘 탭)와 코치 화면. 규칙은 intro.ts·coach.ts, 여기는 화면만 (design/DECISIONS.md 13번).
import { useState } from 'react'
import { CatchupSheet } from './Catchup.tsx'
import { ExamEdit } from './ExamEdit.tsx'
import { coachRecs, ENERGY_WORD, PHASES, phaseOf, shouldAsk, type CoachFacts, type Rec } from './coach.ts'
import { addDays, diffDays } from './date.ts'
import { Icon, type IconName } from './Icon.tsx'
import { ALL_FEATURES, introState, pickIntro, snoozeValue, type IntroId } from './intro.ts'
import { startTimer } from './LearnWidgets.tsx'
import { openProgressView } from './Progress.tsx'
import { todayReviews } from './progress.ts'
import { actions, type State } from './store.ts'
import { behindOf, catchupItems, dayStats, hm, remainSec, streakInfo } from './todayData.ts'
import { daySec, type Item } from './view.ts'
import { PRESETS, recommendPreset, sameLayout } from './widgetPresets.ts'

export interface CoachNav { goProgress: () => void; editWidgets: () => void }

const ICON: Record<IntroId, IconName> = { examPreset: 'grid', recall: 'repeat', wrong: 'pencil', exam: 'flag', catchup: 'list', streak: 'target', widgets: 'grid' }
const setIntro = (s: State, id: IntroId, v: string) => actions.setSettings({ intros: { ...s.settings.intros, [id]: v } })

/** 소개의 '하기' 버튼이 하는 일 */
export function runIntro(s: State, id: IntroId, nav: CoachNav) {
  if (id === 'examPreset') actions.setSettings({ widgets: PRESETS.find((p) => p.id === 'exam')!.slots.map((x) => ({ ...x })), myWidgets: s.settings.widgets })
  else if (id === 'recall') { openProgressView('review'); nav.goProgress() }
  else if (id === 'wrong') actions.setSettings({ widgets: [...s.settings.widgets, { id: 'wrong', size: 's1' }] })
  else if (id === 'catchup') actions.setSettings({ autoSpread: true })
  else if (id === 'widgets') nav.editWidgets()
}

/** 오늘 탭: 쓸 때가 된 기능 하나를 한 번만 소개 */
export function IntroCard({ s, today, nav }: { s: State; today: string; nav: CoachNav }) {
  const [exam, setExam] = useState(false)
  const streak = streakInfo(s, today, s.settings.streakMinSec).count
  const it = pickIntro(s, today, streak)
  if (exam) return <ExamEdit examId={null} onClose={() => setExam(false)} />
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
          <button className="chip dark" onClick={() => { setIntro(s, it.id, 'done'); if (it.id === 'exam') setExam(true); else runIntro(s, it.id, nav) }}>{it.act}</button>
          {!only && <button className="chip" onClick={() => setIntro(s, it.id, snoozeValue(today))}>나중에</button>}
          {!only && <button className="chip" onClick={() => setIntro(s, it.id, 'off')}>안 쓸래요</button>}
        </div>
      </div>
    </section>
  )
}

// ── 코치 화면 ──
const left = (i: Item) => i.task.type === 'time' ? hm(Math.max(i.expect - (i.rec?.sec ?? 0), 0)) : `${Math.max(i.expect - (i.rec?.done ?? 0), 0)}${i.task.unit}`
const sumDays = (s: State, end: string, n: number) => Array.from({ length: n }, (_, i) => daySec(s, addDays(end, -i))).reduce((a, b) => a + b, 0)

/** 코치에 필요한 사실 모으기 */
function factsOf(s: State, today: string) {
  const exam = s.exams.find((e) => e.selected && e.date >= today) ?? null
  const past = s.exams.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date))[0]
  const dday = exam ? diffDays(today, exam.date) : null
  const phase = phaseOf(dday, past ? diffDays(past.date, today) : null)
  const yest = addDays(today, -1)
  const last7 = sumDays(s, yest, 7)
  const prev7 = sumDays(s, addDays(yest, -7), 7)
  const pace = prev7 > 0 ? Math.round((last7 / prev7) * 100) : null
  let idle = 0
  while (idle < 7 && daySec(s, addDays(today, -1 - idle)) < 60) idle++
  const behindN = s.tasks.filter((t) => behindOf(s, t, today) > 0).length
  const st = streakInfo(s, today, s.settings.streakMinSec)
  const stats = dayStats(s, today, today)
  // '다음 공부' 바와 같은 규칙: 책·인강·시간 공부 중 밀린 것부터
  const todo = stats.active.filter((i) => i.rate < 1 && (i.task.kind === 'book' || i.task.kind === 'lecture' || i.task.kind === 'time'))
    .sort((a, b) => behindOf(s, b.task, today) - behindOf(s, a.task, today) || a.task.order - b.task.order)
  const tm = dayStats(s, addDays(today, 1), today).active.find((i) => i.task.type !== 'check')
  const cu = catchupItems(s, today)
  const rv = todayReviews(s, today)
  const rp = recommendPreset(s, today)
  const preset = PRESETS.find((p) => p.id === rp.id)!
  const energy = s.settings.energy?.date === today ? s.settings.energy.level : null
  const facts: CoachFacts = {
    energy, streak: st.count, doneToday: st.doneToday, minMin: Math.round(s.settings.streakMinSec / 60), hasExam: s.exams.length > 0, dday,
    todos: todo.map((i) => ({ taskId: i.task.id, name: i.task.name, left: left(i), remainSec: remainSec(s, i), behind: behindOf(s, i.task, today) })),
    tomorrow: tm ? { taskId: tm.task.id, name: tm.task.name } : null,
    catchup: cu.length ? { n: cu.length, first: cu[0].task.name } : null,
    review: rv.list.length + rv.retry.list.length ? { n: rv.list.length, retry: rv.retry.list.length, min: rv.allMin } : null,
    preset: sameLayout(s.settings.widgets, preset.slots) ? null : { id: preset.id, name: preset.name, why: rp.why },
  }
  return { exam, dday, phase, pace, behindN, streak: st.count, energy, ask: shouldAsk(daySec(s, yest), last7 / 7, idle), idle, cu, facts }
}

/** 오늘 탭 날짜 옆 '코치' 버튼. 오늘 아직 안 열어 봤으면 주황 점 */
export function CoachButton({ s, today, onOpen }: { s: State; today: string; onOpen: () => void }) {
  const fresh = s.settings.coachSeen !== today
  return <button className={`chip coach-b${fresh ? ' fresh' : ''}`} onClick={() => { if (fresh) actions.setSettings({ coachSeen: today }); onOpen() }} aria-label={fresh ? '코치 (새 추천 있음)' : '코치'}><Icon name="target" size={16} stroke={2} />코치</button>
}

export function CoachPage({ s, today, nav, onClose }: { s: State; today: string; nav: CoachNav; onClose: () => void }) {
  const f = factsOf(s, today)
  const recs = coachRecs(f.facts)
  const [askOpen, setAskOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [feat, setFeat] = useState<string | null>(null)
  const [examOpen, setExamOpen] = useState(false)
  const pi = PHASES.findIndex(([p]) => p === f.phase)
  const go = (r: Rec) => {
    if (r.kind === 'start') { const t = s.tasks.find((x) => x.id === r.taskId); if (t) startTimer(s, t, today); onClose() }
    else if (r.kind === 'catchup') setSheet(true)
    else if (r.kind === 'review') { openProgressView('review'); nav.goProgress(); onClose() }
    else if (r.kind === 'preset') actions.setSettings({ widgets: PRESETS.find((p) => p.id === r.id)!.slots.map((x) => ({ ...x })), myWidgets: s.settings.widgets })
    else if (r.kind === 'exam') setExamOpen(true)
  }
  const actText = (r: Rec) => r.kind === 'start' ? '▶ 시작' : r.kind === 'catchup' ? '나누기' : r.kind === 'review' ? '복습' : r.kind === 'preset' ? '바꾸기' : '넣기'
  const showAsk = f.ask || f.energy !== null || askOpen
  return (
    <div className="fullpage" role="dialog" aria-label="코치">
      <header className="fp-h">
        <button className="fp-b" onClick={onClose} aria-label="닫기"><Icon name="left" size={22} /></button>
        <h1>코치</h1>
        <span />
      </header>
      <div className="fp-body">
        <section className="tcard co">
          <div className="tc-meta"><b className="big16">지금 나는</b><span>{f.exam ? `${f.exam.name} D-${f.dday}` : '시험 없음'}</span></div>
          <div className="co-phase" role="list" aria-label="시험 단계">
            {PHASES.map(([p, l], i) => <span key={p} role="listitem" className={i === pi ? 'on' : i < pi && f.phase !== 'usual' ? 'past' : ''} aria-current={i === pi ? 'step' : undefined}>{l}</span>)}
          </div>
          <div className="co-state">
            <div><small>지난주 대비</small><b>{f.pace === null ? '—' : `${f.pace}%`}</b></div>
            <div><small>밀린 계획</small><b>{f.behindN ? `${f.behindN}개` : '없음'}</b></div>
            <div><small>연속 공부</small><b>{f.streak}일</b></div>
          </div>
        </section>

        {showAsk ? (
          <section className="tcard co">
            <div className="tc-meta"><b className="big16">오늘 공부할 힘은?</b><span>{f.energy !== null ? '바꿔도 돼요' : '하루 한 번'}</span></div>
            <div className="co-lvl" role="radiogroup" aria-label="오늘 공부할 힘">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={f.energy === n} aria-label={ENERGY_WORD[n - 1]}
                  className={`${f.energy !== null && n <= f.energy ? 'f' : ''}${f.energy === n ? ' cur' : ''}`}
                  onClick={() => actions.setSettings({ energy: { date: today, level: n } })} />
              ))}
            </div>
            <div className="co-lvl-l"><span>바닥</span><b>{f.energy !== null ? ENERGY_WORD[f.energy - 1] : '칸을 눌러 골라요'}</b><span>가득</span></div>
            {f.ask && f.energy === null && <p className="co-why">{f.idle >= 2 ? `${f.idle}일 쉬어서` : '어제 공부가 평소의 절반이 안 돼서'} 물어봤어요. 고르면 추천이 바뀌어요.</p>}
          </section>
        ) : (
          <button className="co-askbtn" onClick={() => setAskOpen(true)}>오늘 공부할 힘 적기 <Icon name="right" size={16} /></button>
        )}

        <section className="tcard co recs">
          <div className="tc-meta co-pad"><b className="big16">오늘 추천</b><span>{recs.length}개</span></div>
          {recs.length === 0 && <p className="empty tight">오늘은 더 할 게 없어요. 푹 쉬어요.</p>}
          {recs.map((r, i) => (
            <div key={r.kind + i} className={`co-rec${i === 0 ? ' first' : ''}`}>
              <span className="n">{i + 1}</span>
              <div className="t"><b>{r.head}</b><small>{r.sub}</small></div>
              <button className={`chip${i === 0 ? ' dark' : ''}`} onClick={() => go(r)}>{actText(r)}</button>
            </div>
          ))}
        </section>

        <section className="tcard co">
          <div className="tc-meta"><b className="big16">이런 기능도 있어요</b><span>눌러서 짧은 소개</span></div>
          <div className="co-feat">
            {ALL_FEATURES.map((x) => {
              const fresh = (['wrong', 'recall', 'exam'] as string[]).includes(x.id) && introState(s, x.id as IntroId, today) === 'new'
              return <button key={x.id} className={`${fresh ? 'new' : ''}${feat === x.id ? ' on' : ''}`} aria-expanded={feat === x.id} onClick={() => setFeat(feat === x.id ? null : x.id)}>{x.name}</button>
            })}
          </div>
          {feat && <p className="co-desc">{ALL_FEATURES.find((x) => x.id === feat)!.desc}</p>}
        </section>
      </div>
      {sheet && <CatchupSheet s={s} items={f.cu} onClose={() => setSheet(false)} />}
      {examOpen && <ExamEdit examId={null} onClose={() => setExamOpen(false)} />}
    </div>
  )
}
