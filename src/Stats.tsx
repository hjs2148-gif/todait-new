// 통계 (RStats) 와 자세한 통계 (RStatsMore)
import { histSec } from './model.ts'
import { Dur } from './ui.tsx'
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { addDays, diffDays, dow, todayISO, DOW_KO } from './date.ts'
import { isProgressTask, planProgress } from './progress.ts'
import { subjectVar, useStore, type State } from './store.ts'
import {
  bestStreak, bestWindow, datesBetween, finishedChapters, firstRecord, goalTotals, grassLevel, hourHeat, longestFocus, periodOf, planTotals,
  prevPeriod, secByDaySubject, secOn, subjectSplit, totalSec, weekdayAvg, weeklyGoalTrend, type Period, type PeriodKind,
} from './stats.ts'
import { dayStats, hm, streakInfo } from './todayData.ts'
import { reviewParts } from './recall.ts'
import { todayReviews } from './progress.ts'
import { PracticeStatsCards } from './PracticeUI.tsx'
import { MultiRing } from './Charts.tsx'
import { colorOf } from './view.ts'

const md = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}월 ${Number(d)}일` }
const mdS = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}.${Number(d)}` }
const pctS = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}`)
const GRADE_KO = { high: '잘', mid: '절반', low: '흐릿' } as Record<string, string>

// 이름은 실제로 세는 범위 그대로: 오늘까지 7일 · 30일 · 첫 기록부터
const KINDS: [PeriodKind, string][] = [['week', '최근 7일'], ['month', '최근 30일'], ['exam', '처음부터']]
const hourName = (h: number) => (h === 24 ? '자정' : h < 12 ? `오전 ${h}시` : h === 12 ? '낮 12시' : `${h < 18 ? '오후' : '저녁'} ${h - 12}시`)

/** 날짜별 공부 시간 막대: 과목색으로 쌓되(순서는 과목 순서 고정) 고른 날만 진하게, 나머지는 연하게.
 * 막대를 누르면 그날을 고르고 아래에 과목별 시간을 보여 준다. 31일이 넘으면 주 단위로 묶는다 */
function DayBars({ s, p }: { s: State; p: Period }) {
  const dates = datesBetween(p.from, p.to)
  const weekly = dates.length > 31
  const groups = weekly
    ? Array.from({ length: Math.ceil(dates.length / 7) }, (_, i) => dates.slice(i * 7, i * 7 + 7))
    : dates.map((d) => [d])
  const order = (k: string) => { const i = s.categories.findIndex((c) => c.id === k); return i < 0 ? 999 : i }
  const today = todayISO()
  const data = groups.map((g) => {
    const by: Record<string, number> = {}
    for (const d of g) for (const [k, v] of Object.entries(secByDaySubject(s, d))) by[k] = (by[k] ?? 0) + v
    const plan = g.reduce((a, d) => a + dayStats(s, d, today).target, 0)
    return { g, plan, by: Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => order(a[0]) - order(b[0])), sum: Object.values(by).reduce((a, b) => a + b, 0) }
  })
  const rawMax = Math.max(...data.map((x) => Math.max(x.sum, x.plan)), 1)
  const stepH = Math.max(1, Math.ceil(rawMax / 3600 / 2))
  const max = Math.max(stepH * 2 * 3600, rawMax)
  const todayIdx = data.findIndex((x) => x.g.includes(today))
  const [pick, setPick] = useState<number | null>(null)
  const sel = pick ?? (todayIdx >= 0 ? todayIdx : data.length - 1)
  const cat = (k: string) => s.categories.find((c) => c.id === k)
  const colorFor = (k: string) => subjectVar(cat(k)?.color)
  const label = (x: (typeof data)[number], i: number) => weekly ? (i % 2 === 0 ? mdS(x.g[0]) : '') : dates.length <= 7 ? DOW_KO[dow(x.g[0])] : Number(x.g[0].slice(8)) % 5 === 0 ? Number(x.g[0].slice(8)) : ''
  const cur = data[sel]
  return (
    <>
      <div className="sbars" role="img" aria-label={`공부 시간 합계 ${hm(data.reduce((a, x) => a + x.sum, 0))}`}>
        {[1, 2].map((k) => <span key={k} className="ax" style={{ bottom: `${((stepH * k * 3600) / max) * 100}%` }}><b>{stepH * k}시간</b></span>)}
        {data.map((x, i) => (
          <button key={x.g[0]} className={`sb${i === sel ? ' on' : ''}`} aria-label={`${mdS(x.g[0])} ${hm(x.sum)}`} aria-pressed={i === sel} onClick={() => setPick(i)}>
            {i === sel && x.sum > 0 && !weekly && dates.length <= 14 && <small className="sv" style={{ bottom: `calc(${(Math.max(x.sum, x.plan) / max) * 100}% + 4px)` }}>{hm(x.sum)}</small>}
            {x.plan > 0 && <span className={`pl${x.sum >= x.plan ? ' met' : ''}`} style={{ height: `${(x.plan / max) * 100}%` }} aria-hidden="true" />}
            <span className="stk" style={{ height: `${(x.sum / max) * 100}%` }}>
              {x.by.map(([k, v]) => <i key={k} style={{ flexGrow: v, background: colorFor(k) }} />)}
            </span>
          </button>
        ))}
      </div>
      <div className="wlab sbl">
        {data.map((x, i) => <span key={x.g[0]} className={i === sel ? 'on' : ''}>{label(x, i)}</span>)}
      </div>
      {data.some((x) => x.plan > 0) && <div className="sb-leg" aria-hidden="true"><span><i className="pl" />계획 (예상 시간)</span><span><i className="ac" />실제</span></div>}
      {cur && (
        <div className="sb-day">
          <b>{weekly ? `${mdS(cur.g[0])} 주` : cur.g[0] === today ? '오늘' : mdS(cur.g[0])}</b>
          {cur.plan > 0 && <span className="mu">예상 계획 {hm(cur.plan)} 중 {Math.round((cur.sum / cur.plan) * 100)}%</span>}
          {cur.by.length === 0 ? <span className="mu">공부 기록 없음</span> : cur.by.map(([k, v]) => <span key={k}><i style={{ background: colorFor(k) }} />{cat(k)?.name ?? '기타'} <b>{hm(v)}</b></span>)}
        </div>
      )}
    </>
  )
}

/** 기간 요약: 시간 · 목표 · 복습을 링 세 개로 (Apple 피트니스 방식). 바깥부터 시간, 목표, 복습 */
function PeriodRings({ s, p, today, total, goals }: { s: State; p: Period; today: string; total: number; goals: { done: number; total: number; rate: number | null } }) {
  const days = datesBetween(p.from, p.to < today ? p.to : today)
  const planSec = days.reduce((a, d) => a + dayStats(s, d, today).target, 0)
  let recalled = 0
  for (const t of s.tasks) for (const c of reviewParts(t)) for (const r of c.recalls ?? []) if (r.d >= p.from && r.d <= p.to) recalled++
  const due = p.to >= today ? todayReviews(s, today).list.length : 0
  const rows = [
    { k: '시간', c: 'var(--s-m)', f: planSec ? total / planSec : null, v: planSec ? `${hm(total)} / 예상 ${hm(planSec)}` : '계획 시간 없음' },
    { k: '목표', c: 'var(--s-k)', f: goals.rate, v: goals.total ? `${goals.done} / ${goals.total}개` : '목표 없음' },
    { k: '복습', c: 'var(--heat)', f: recalled + due ? recalled / (recalled + due) : null, v: recalled + due ? `${recalled}번 함 · 남은 ${due}단원` : '복습할 단원 없음' },
  ]
  return (
    <section className="tcard pr-card" aria-label="기간 요약">
      <MultiRing rings={rows.map((x) => ({ frac: x.f ?? 0, color: x.c }))} label={rows.map((x) => `${x.k} ${x.f === null ? '없음' : `${Math.round(x.f * 100)}%`}`).join(', ')} />
      <ul className="pr-list">
        {rows.map((x) => (
          <li key={x.k}><i style={{ background: x.c }} /><span className="k">{x.k}</span><b>{x.f === null ? '—' : `${Math.round(x.f * 100)}%`}</b><small>{x.v}</small></li>
        ))}
      </ul>
    </section>
  )
}

export function Stats() {
  const s = useStore()
  const today = todayISO()
  const [kind, setKind] = useState<PeriodKind>('week')
  const [more, setMore] = useState(false)
  const [back, setBack] = useState(0)
  if (more) return <StatsMore s={s} today={today} onBack={() => setMore(false)} />

  const first = firstRecord(s, today)
  const p0 = periodOf(kind, today, first)
  const p: Period = kind === 'exam' || back === 0 ? p0 : { from: addDays(p0.from, -p0.days * back), to: addDays(p0.to, -p0.days * back), days: p0.days }
  const prev = prevPeriod(p)
  const total = totalSec(s, p)
  const diff = kind === 'exam' ? null : total - totalSec(s, prev)
  const goals = goalTotals(s, p, today)
  const focus = s.histories.filter((h) => h.date >= p.from && h.date <= p.to && h.endedAt > h.startedAt)
  const avgFocus = focus.length ? focus.reduce((a, h) => a + histSec(h), 0) / focus.length : 0
  const longest = longestFocus(s, p, 1)[0]
  const chs = finishedChapters(s, p)
  const st = streakInfo(s, today, s.settings.streakMinSec)
  const best = bestStreak(s, today, s.settings.streakMinSec)
  const split = subjectSplit(s, p)
  const heat = hourHeat(s, p)
  const bins = [6, 9, 12, 15, 18, 21]
  const bw = bestWindow(heat)
  const cell = (d: number, h: number) => heat[d].slice(h, h + 3).reduce((a, b) => a + b, 0)
  const maxCell = Math.max(...[0, 1, 2, 3, 4, 5, 6].flatMap((d) => bins.map((h) => cell(d, h))), 1)
  const plans = planTotals(s, p, today)
  const studied = datesBetween(p.from, p.to).filter((d) => secOn(s, d) >= 60).length
  const rowOrder = [1, 2, 3, 4, 5, 6, 0]
  const R = 22
  const C = 2 * Math.PI * R

  return (
    <div className="page today">
      <header className="th">
        <h1>통계</h1>
        <div className="th-r"><button className="chip" onClick={() => setMore(true)}>자세히</button></div>
      </header>
      <div className="tbody">
        <div role="tablist" aria-label="기간" className="segs">
          {KINDS.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setBack(0) }}>{l}</button>)}
        </div>
        <div className="pnav">
          <button className="arrow" aria-label="이전 기간" disabled={kind === 'exam'} onClick={() => setBack(back + 1)}><Icon name="left" size={20} /></button>
          <b>{md(p.from)} ~ {p.from.slice(0, 7) === p.to.slice(0, 7) ? `${Number(p.to.slice(8))}일` : md(p.to)}</b>
          <button className="arrow" aria-label="다음 기간" disabled={back === 0} onClick={() => setBack(back - 1)}><Icon name="right" size={20} /></button>
        </div>
        <section className="tcard" aria-label="공부 시간">
          <div className="wd-t">{back > 0 ? '이 기간 공부' : kind === 'week' ? '최근 7일 공부' : kind === 'month' ? '최근 30일 공부' : '첫 기록부터 공부'}</div>
          <div className="st-big"><b><Dur sec={total} /></b>{diff !== null && <span>{diff >= 0 ? '↑' : '↓'} {kind === 'week' ? '지난주' : '지난달'}보다 {hm(Math.abs(diff))}</span>}</div>
          <DayBars key={p.from + p.to} s={s} p={p} />
        </section>
        <PeriodRings s={s} p={p} today={today} total={total} goals={goals} />
        <PracticeStatsCards s={s} today={today} />
        <div className="wd-grid">
          <section className="wd" aria-label="하루 평균">
            <div className="wd-t">하루 평균</div>
            <div className="wd-num">{studied ? <Dur sec={total / studied} /> : '—'}</div>
            <div className="wd-sub">공부한 날 {studied}일 기준</div>
          </section>
          <section className="wd" aria-label="한 번에 집중">
            <div className="wd-t">한 번에 집중</div>
            <div className="wd-num">{focus.length ? Math.round(avgFocus / 60) : '—'}<small> 분</small></div>
            <div className="wd-sub">{longest ? `가장 길게 ${hm(longest.sec)} · ${longest.task?.name ?? ''}` : '스톱워치 기록이 쌓이면 보여요'}</div>
          </section>
          <section className="wd" aria-label="끝낸 단원">
            <div className="wd-t">끝낸 단원</div>
            <div className="wd-num">{chs.length}<small> 개</small></div>
            <div className="wd-sub">{chs[0] ? `${chs[0].name}${chs[0].grade ? ` · 떠올리기 ${GRADE_KO[chs[0].grade]}` : ''}` : '아직 없어요'}</div>
          </section>
          <section className="wd" aria-label="연속 공부">
            <div className="wd-t">연속 공부</div>
            <div className="wd-num">{st.count}<small> 일</small></div>
            <div className="wd-sub">최고 기록 {best}일</div>
          </section>
        </div>
        <section className="tcard" aria-label="과목 비중">
          <div className="tc-meta"><b className="big16">과목 비중</b><span>{hm(total)}</span></div>
          {split.length === 0 ? <p className="tc-sub">이 기간에 스톱워치 기록이 없어요.</p> : (
            <>
              <div className="split" role="img" aria-label={split.map((x) => `${x.name} ${Math.round((x.sec / total) * 100)}%`).join(', ')}>
                {split.map((x) => <i key={x.key} style={{ flexGrow: x.sec, background: subjectVar(x.color) }} />)}
              </div>
              <div className="splist">
                {split.map((x) => <div key={x.key}><i className="dot" style={{ background: subjectVar(x.color) }} /><span className="grow">{x.name}</span><span className="mu">{hm(x.sec)}</span><b>{Math.round((x.sec / total) * 100)}%</b></div>)}
              </div>
            </>
          )}
        </section>
        <section className="tcard" aria-label="집중 시간대">
          <div className="tc-meta"><b className="big16">집중 시간대</b><span>진할수록 오래</span></div>
          <div className="heat">
            <span />{bins.map((h) => <small key={h}>{h}시</small>)}
            {rowOrder.map((d) => (
              <span key={d} style={{ display: 'contents' }}>
                <small className="hl">{DOW_KO[d]}</small>
                {bins.map((h) => <i key={h} style={{ background: `color-mix(in srgb, var(--heat) ${Math.round((cell(d, h) / maxCell) * 90)}%, var(--trk))` }} />)}
              </span>
            ))}
          </div>
          {bw !== null && <div className="tc-meta"><span>가장 집중하는 때</span><b>{hourName(bw)} ~ {hourName(bw + 3)}</b></div>}
        </section>
        {plans.length > 0 && (
          <section className="tcard" aria-label="계획별">
            <div className="tc-meta"><b className="big16">계획별 {kind === 'week' ? '최근 7일' : kind === 'month' ? '최근 30일' : '처음부터'}</b><span>한 양 / 목표</span></div>
            {plans.map((x) => {
              const isTime = x.task.type === 'time'
              return (
                <div key={x.task.id} className="plrow">
                  <div className="pc-1"><span className="pc-name"><i className="dot" style={{ background: colorOf(s, x.task) }} /><span>{x.task.name}</span></span><b>{isTime ? `${hm(x.got)} / ${hm(x.goal)}` : `${x.got} / ${x.goal}${x.task.unit}`}</b></div>
                  <div className="track"><div style={{ width: `${Math.min(x.goal ? x.got / x.goal : 0, 1) * 100}%`, background: colorOf(s, x.task) }} /></div>
                </div>
              )
            })}
          </section>
        )}
      </div>
    </div>
  )
}

function StatsMore({ s, today, onBack }: { s: State; today: string; onBack: () => void }) {
  const [range, setRange] = useState<'4' | '12' | 'all'>('12')
  const first = firstRecord(s, today)
  const days = range === '4' ? 28 : range === '12' ? 84 : Math.max(diffDays(first, today) + 1, 1)
  const p: Period = { from: addDays(today, -(days - 1)), to: today, days }
  const secs = datesBetween(p.from, p.to).map((d) => secOn(s, d))
  const total = secs.reduce((a, b) => a + b, 0)
  const studied = secs.filter((v) => v > 0).length
  const best = bestStreak(s, today, s.settings.streakMinSec)
  const max = Math.max(...secs, 1)
  const avg = weekdayAvg(s, p)
  const maxAvg = Math.max(...avg, 1)
  const topDay = avg.indexOf(Math.max(...avg))
  const longest = longestFocus(s, p, 5)
  const weeks = range === '4' ? 4 : 8
  const trend = weeklyGoalTrend(s, today, weeks)
  const exam = s.exams.find((e) => e.selected) ?? null
  const plans = s.tasks.filter((t) => isProgressTask(t) && !t.archived && !t.completed).map((t) => planProgress(s, t, today, exam))

  // 잔디: 12주 고정 (오래된 주 → 최근 주, 열=주, 행=월~일)
  const gridWeeks = 12
  const monday = addDays(today, -((dow(today) + 6) % 7))
  const start = addDays(monday, -7 * (gridWeeks - 1))
  const grassMax = Math.max(...datesBetween(start, today).map((d) => secOn(s, d)), 1)
  const grass = datesBetween(start, addDays(monday, 6))
  const studied12 = grass.filter((d) => d <= today && secOn(s, d) > 0).length
  const past12 = grass.filter((d) => d <= today).length

  // 목표 달성 추이 꺾은선
  const W = 300, H = 90
  const pts = trend.map((v, i) => (v === null ? null : [(i / Math.max(weeks - 1, 1)) * W, H - v * H] as const))
  const valid = pts.filter((x): x is readonly [number, number] => x !== null)
  const avgTrend = valid.length ? valid.reduce((a, x) => a + (H - x[1]) / H, 0) / valid.length : null

  return (
    <div className="page">
      <header className="nav-h">
        <button className="back" onClick={onBack}><Icon name="left" size={20} />통계</button>
        <h1 className="nav-t">자세한 통계</h1>
        <span style={{ width: 56 }} />
      </header>
      <div className="tbody">
        <div role="tablist" aria-label="기간" className="segs">
          {([['4', '최근 4주'], ['12', '최근 12주'], ['all', '전체']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>)}
        </div>
        <section className="tcard" aria-label="공부 잔디">
          <div className="tc-meta"><b className="big16">공부 잔디</b><span>{past12}일 중 {studied12}일</span></div>
          <div className="grass" role="img" aria-label={`최근 12주 ${past12}일 중 ${studied12}일 공부`} style={{ gridTemplateColumns: `repeat(${gridWeeks}, minmax(0, 1fr))` }}>
            {Array.from({ length: gridWeeks * 7 }, (_, i) => {
              const d = grass[(i % gridWeeks) * 7 + Math.floor(i / gridWeeks)]
              const future = d > today
              const lv = future ? -1 : grassLevel(secOn(s, d), grassMax)
              return <i key={d} className={d === today ? 'gnow' : ''} style={{ background: lv < 0 ? 'transparent' : `color-mix(in srgb, var(--heat) ${[0, 25, 50, 75, 100][lv]}%, var(--trk))` }} />
            })}
          </div>
          <div className="tc-meta small"><span>{md(start)}</span><span>적게 → 많이</span><span>오늘</span></div>
        </section>
        <div className="trio3">
          <section className="tcard"><b><Dur sec={total} /></b><small>{range === 'all' ? '전체' : range === '4' ? '4주' : '12주'} 공부</small></section>
          <section className="tcard"><b><Dur sec={studied ? total / studied : 0} /></b><small>하루 평균</small></section>
          <section className="tcard"><b>{best}일</b><small>최고 연속</small></section>
        </div>
        <section className="tcard" aria-label="요일별 평균">
          <div className="tc-meta"><b className="big16">요일별 평균</b><span>{total > 0 ? `${DOW_KO[topDay]}요일에 가장 많이` : ''}</span></div>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <div key={d} className="wkrow"><span>{DOW_KO[d]}</span><div className="track"><div style={{ width: `${(avg[d] / maxAvg) * 100}%`, background: d === topDay && total > 0 ? 'var(--heat)' : 'var(--mu)' }} /></div><b>{hm(avg[d])}</b></div>
          ))}
        </section>
        <section className="tcard" aria-label="목표 달성 추이">
          <div className="tc-meta"><b className="big16">목표 달성 추이 · 개수</b><span>{avgTrend === null ? '' : `${weeks}주 평균 ${Math.round(avgTrend * 100)}%`}</span></div>
          <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} width="100%" role="img" aria-label="주별 목표 달성 추이" className="trend">
            <line x1="0" x2={W} y1={H * 0.2} y2={H * 0.2} stroke="var(--mu)" strokeDasharray="4 4" strokeWidth="1.2" />
            {valid.length > 1 && <polyline points={valid.map((x) => x.join(',')).join(' ')} fill="none" stroke="var(--heat)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
            {valid.map((x, i) => <circle key={i} cx={x[0]} cy={x[1]} r={i === valid.length - 1 ? 5 : 3.5} fill={i === valid.length - 1 ? 'var(--heat)' : 'var(--sf)'} stroke="var(--heat)" strokeWidth="2" />)}
          </svg>
          <div className="tc-meta small"><span>{weeks - 1}주 전</span><span>목표 80%</span><span>이번 주 {pctS(trend[trend.length - 1])}%</span></div>
        </section>
        <section className="tcard tight" aria-label="가장 오래 집중한 기록">
          <div className="tc-meta pad"><b className="big16">가장 오래 집중한 기록</b><span>한 번에</span></div>
          {longest.length === 0 && <p className="tc-sub">스톱워치 기록이 쌓이면 보여요.</p>}
          {longest.map((x, i) => (
            <div key={x.h.id} className="rv">
              <b className="rank">{i + 1}</b>
              <span className="grow ell">{x.task?.name ?? ''}</span>
              <b>{hm(x.sec)}</b>
              <small className="dt">{mdS(x.h.date)}</small>
            </div>
          ))}
        </section>
        {plans.length > 0 && (
          <section className="tcard" aria-label="언제 끝날까">
            <div className="tc-meta"><b className="big16">언제 끝날까</b><span>{exam ? `시험 ${mdS(exam.date)}` : ''}</span></div>
            <div className="endrow head"><span /><small>계획대로</small><small>지금 속도</small></div>
            {plans.map((x) => {
              const lateEnd = exam && x.vsExam && x.paceExamEnd && x.paceExamEnd > exam.date // 책 일부가 범위면 범위 끝나는 날로
              return (
                <div key={x.task.id} className="endrow">
                  <span className="grow ell"><i className="dot" style={{ background: colorOf(s, x.task) }} /> {x.task.name}</span>
                  <b>{x.planEnd ? mdS(x.planEnd) : '—'}</b>
                  <b className={lateEnd ? 'bad' : ''}>{x.paceEnd ? mdS(x.paceEnd) : '—'}{lateEnd ? ' 시험 뒤' : ''}</b>
                </div>
              )
            })}
          </section>
        )}
      </div>
    </div>
  )
}
