// 진도 탭·진도 자세히가 쓰는 계산. React·IndexedDB와 무관해 node 테스트에서 바로 쓴다.
// 원칙: %에는 늘 이름을 붙인다. 여기 숫자는 모두 "범위 진도"(분량 기준, 계획끼리는 예상 공부 시간 비중).
import { ladder, nextDue, reviewParts } from './recall.ts'
import { nextRetry, retryLadder, retryMin, type Retry } from './retry.ts'
import { addDays, diffDays, dow } from './date.ts'
import { doneInRange, futurePlan, secPerUnit, sumDone, type Chapter, type Grade, type OffFn, type Recs, type Task } from './logic.ts'
import { offFor, scopeNeed, scopeOf, type Exam, type State } from './model.ts'

/** 진도 탭에 나오는 계획: 끝이 있는 책·인강 */
export const isProgressTask = (t: Task) => t.type === 'amount' && (t.kind === 'book' || t.kind === 'lecture')

/** 그 날 이 계획을 공부하는 날인지 (요일·쉬는 날·분량 0으로 바꾼 날 반영) */
export function isStudyDay(t: Task, d: string, off?: OffFn) {
  if (d < t.startDate) return false
  if (t.custom[d] !== undefined) return t.custom[d] > 0
  if (off?.(d)) return false
  return t.week[dow(d)] && dow(d) !== t.supplementDow
}

/** 오늘 전까지 예정된 양 (지난 날의 고정된 목표 합) */
export function plannedBefore(recs: Recs, today: string) {
  let p = 0
  for (const d in recs) if (d < today) p += recs[d].expect ?? 0
  return p
}

/** 계획대로 하면 끝나는 날. 이미 끝났으면 끝난 날 */
export function planEnd(t: Task, recs: Recs, today: string, off?: OffFn): string | null {
  if (t.completed) return t.completedDate
  if (sumDone(recs) >= t.amount) return today
  const plan = futurePlan(t, recs, today, off)
  let last: string | null = null
  let acc = sumDone(recs)
  for (const d of Object.keys(plan).sort()) {
    if (plan[d] > 0) { last = d; acc += plan[d] }
  }
  return acc >= t.amount ? last : null
}

/** 계획대로 하면 처음부터 need만큼 끝나는 날. 이미 했으면 오늘, 계획 안에 못 끝나면 null */
export function reachDate(t: Task, recs: Recs, need: number, today: string, off?: OffFn): string | null {
  let acc = sumDone(recs)
  if (acc >= need) return today
  const plan = futurePlan(t, recs, today, off)
  for (const d of Object.keys(plan).sort()) {
    acc += plan[d]
    if (plan[d] > 0 && acc >= need) return d
  }
  return null
}

/** 최근 7일(오늘 제외) 공부일 하루 평균 */
export function recentPace(t: Task, recs: Recs, today: string, off?: OffFn) {
  let done = 0
  let days = 0
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, -i)
    if (d < t.startDate) break
    done += recs[d]?.done ?? 0
    if (isStudyDay(t, d, off) || (recs[d]?.done ?? 0) > 0) days++
  }
  return days > 0 ? done / days : null
}

/** 하루 perDay씩 공부일마다 하면 언제 끝나는지 (오늘 포함). 2년 안에 안 끝나면 null */
export function projectEnd(t: Task, remaining: number, perDay: number, today: string, off?: OffFn): string | null {
  if (remaining <= 0) return today
  if (perDay <= 0) return null
  let left = remaining
  for (let i = 0, d = today; i < 730; i++, d = addDays(d, 1)) {
    if (!isStudyDay(t, d, off)) continue
    left -= perDay
    if (left <= 1e-9) return d
  }
  return null
}

/** from~to(포함) 사이 공부일 수 */
export function studyDaysBetween(t: Task, from: string, to: string, off?: OffFn) {
  let n = 0
  for (let d = from; d <= to; d = addDays(d, 1)) if (isStudyDay(t, d, off)) n++
  return n
}

/** 시험 범위를 끝내야 하는 마지막 날 (비워 둘 날 전날) */
export const examDeadline = (e: Exam) => addDays(e.date, -(e.blankDays + 1))

export interface PlanProgress {
  task: Task
  done: number
  total: number
  rate: number
  /** 오늘 위치로 예정된 양 (지난 날 목표 합) */
  planned: number
  /** 예정보다 뒤처진 양 (음수면 앞섬) */
  behind: number
  planEnd: string | null
  pace: number | null
  paceEnd: string | null
  /** 지금 하고 있는 단원 */
  chapter: Chapter | null
  /** 시험 마감과 비교: 시험 전 끝남 / 늦어짐 / 시험 없음 */
  vsExam: 'ok' | 'late' | null
  /** 책 일부만 시험 범위일 때 범위 끝 위치(쪽·강 번호). 전체가 범위면 null */
  rangeTo: number | null
  /** 시험 범위를 다 했는지 (범위가 일부일 때만 의미) */
  rangeDone: boolean
  /** 시험과 비교하는 날: 범위가 일부면 범위 끝나는 날, 아니면 계획 끝나는 날 */
  examEnd: string | null
  /** 지금 속도로 시험 범위가 끝나는 날 (범위가 전체면 paceEnd와 같음) */
  paceExamEnd: string | null
  /** 늦어질 때: 시험 전에 범위를 끝내려면 하루에 얼마 (올림) */
  needPerDay: number | null
  /** 그 속도로 계획 전체가 끝나는 날 ('계획 바꾸기'가 넣는 종료일) */
  needEnd: string | null
  /** 그 속도로 시험 범위가 끝나는 날 */
  needRangeEnd: string | null
}

export function planProgress(s: Pick<State, 'exams' | 'settings' | 'recs'>, t: Task, today: string, exam?: Exam | null): PlanProgress {
  const recs = s.recs[t.id] ?? {}
  const off = offFor(s, t)
  const done = Math.min(sumDone(recs), t.amount)
  const planned = Math.min(plannedBefore(recs, today), t.amount)
  const end = planEnd(t, recs, today, off)
  const pace = recentPace(t, recs, today, off)
  const remaining = t.amount - done
  const paceEnd = pace ? projectEnd(t, remaining, pace, today, off) : null
  const pos = (t.startPoint ?? 1) + done
  const chapter = t.chapters?.find((c) => c.to >= pos) ?? null
  let vsExam: PlanProgress['vsExam'] = null
  let needPerDay: number | null = null
  let needEnd: string | null = null
  let needRangeEnd: string | null = null
  const sc = exam ? scopeOf(exam, t) : null
  const need = sc ? scopeNeed(t, sc) : null
  const rangeLeft = need === null ? remaining : Math.max(need - done, 0)
  const examEnd = need === null ? end : reachDate(t, recs, need, today, off)
  const paceExamEnd = need === null ? paceEnd : pace ? projectEnd(t, rangeLeft, pace, today, off) : rangeLeft <= 0 ? today : null
  if (exam && sc) {
    const dl = examDeadline(exam)
    vsExam = (examEnd && examEnd <= dl) || (need !== null && rangeLeft <= 0) ? 'ok' : 'late'
    if (vsExam === 'late' && rangeLeft > 0) {
      const days = studyDaysBetween(t, today, dl, off)
      if (days > 0) {
        needPerDay = Math.ceil(rangeLeft / days)
        needEnd = projectEnd(t, remaining, needPerDay, today, off)
        needRangeEnd = projectEnd(t, rangeLeft, needPerDay, today, off)
      }
    }
  }
  return {
    task: t, done, total: t.amount, rate: t.amount ? done / t.amount : 0, planned, behind: planned - done,
    planEnd: end, pace, paceEnd, chapter, vsExam,
    rangeTo: need === null ? null : (t.startPoint ?? 1) + need - 1, rangeDone: need !== null && rangeLeft <= 0,
    examEnd, paceExamEnd, needPerDay, needEnd, needRangeEnd,
  }
}

// ── 시험 범위 진도 ─────────────────────────────────────────

function overlap(start: number, n: number, from: number | null, to: number | null) {
  if (from === null || to === null) return n
  return Math.max(Math.min(start + n - 1, to) - Math.max(start, from) + 1, 0)
}

/** 시험 범위에 든 계획 (범위를 고르지 않았으면 진행 중인 책·인강 전부) */
export const examScope = (s: Pick<State, 'tasks'>, exam: Exam) =>
  exam.scope.length
    ? exam.scope
    : s.tasks.filter((t) => isProgressTask(t) && !t.archived && !t.completed).map((t) => ({ taskId: t.id, from: null, to: null }))

/** 시험 범위의 진도와 예정 위치(0~1). 계획끼리는 예상 공부 시간(분량 × 한 단위 시간) 비중으로 합친다 */
export function examProgress(s: Pick<State, 'tasks' | 'recs'>, exam: Exam, today: string) {
  const scope = examScope(s, exam)
  let total = 0
  let done = 0
  let planned = 0
  let n = 0
  let firstDay: string | null = null
  for (const sc of scope) {
    const t = s.tasks.find((x) => x.id === sc.taskId)
    if (!t || t.type !== 'amount') continue
    const recs: Recs = s.recs[t.id] ?? {}
    const w = secPerUnit(t, recs)
    const start = t.startPoint ?? 1
    const len = overlap(start, t.amount, sc.from, sc.to)
    if (len <= 0) continue
    const past = plannedBefore(recs, today)
    const doneN = sc.from === null || sc.to === null ? Math.min(sumDone(recs), t.amount) : doneInRange(t, recs, sc.from, sc.to)
    const planN = sc.from === null ? Math.min(past, t.amount) : overlap(start, Math.min(past, t.amount), sc.from, sc.to)
    total += len * w
    done += Math.min(doneN, len) * w
    planned += Math.min(planN, len) * w
    n++
    if (!firstDay || t.startDate < firstDay) firstDay = t.startDate
  }
  // 흐른 날: 범위 계획 중 가장 먼저 시작한 날부터 시험일까지
  const span = firstDay ? Math.max(diffDays(firstDay, exam.date), 1) : null
  const gone = firstDay && span ? Math.min(Math.max(diffDays(firstDay, today), 0), span) : null
  return total > 0 ? { done: done / total, planned: planned / total, days: diffDays(today, exam.date), tasks: n, span, gone } : null
}

// ── 복습 ──────────────────────────────────────────────────

export interface ReviewItem { task: Task; chapter: Chapter; index: number; since: string; days: number; due: string; step: number; lastGrade: Grade | null; lowRun: number }

const LAST_ORDER: Record<Grade | 'none', number> = { low: 0, none: 1, mid: 2, high: 3 }

/** 오늘(까지) 복습할 단원: 떠올리기 사다리로 다음 복습일이 된 단원. 지난번 흐릿 → 처음 → 절반 → 잘, 같으면 오래 밀린 순 */
export function reviewDue(tasks: Task[], today: string, exam?: string | null): ReviewItem[] {
  const out: ReviewItem[] = []
  for (const t of tasks) {
    // 2회독 계획은 그 자체가 복습이라 따로 떠올리기를 묻지 않는다
    if (t.archived || t.roundOf) continue
    reviewParts(t).forEach((c, index) => {
      const due = nextDue(c, exam)
      if (!due || due > today) return
      const l = ladder(c)!
      out.push({ task: t, chapter: c, index, since: l.last, days: diffDays(l.last, today), due, step: l.step, lastGrade: l.lastGrade, lowRun: l.lowRun })
    })
  }
  return out.sort((a, b) => LAST_ORDER[a.lastGrade ?? 'none'] - LAST_ORDER[b.lastGrade ?? 'none'] || a.due.localeCompare(b.due))
}

/** 복습 한 단원 예상 분: 그 단원을 공부하는 데 걸리는 시간의 약 15% (5~12분). 제품 가설값 */
export function reviewMin(t: Task, c: Chapter, recs: Recs): number {
  const sec = (c.to - c.from + 1) * secPerUnit(t, recs) * 0.15
  return Math.max(5, Math.min(12, Math.round(sec / 60) || 8))
}

export type DueReview = ReviewItem & { min: number }

/** 복습 기준 시험일: 고른 시험(오늘 이후)이 있으면 그 날 */
export const reviewExam = (s: Pick<State, 'exams'>, today: string) => s.exams.find((e) => e.selected && e.date >= today)?.date ?? null

/** 하루 복습 상한(분). 시험 2주 전부터 조금씩 늘어 시험 직전엔 1.5배 (제품 가설값) */
export function reviewCap(s: Pick<State, 'exams' | 'settings'>, today: string) {
  const exam = reviewExam(s, today)
  const left = exam ? diffDays(today, exam) : 99
  const boost = left < 14 ? 1 + 0.5 * ((14 - left) / 14) : 1
  return Math.round(s.settings.reviewCapMin * boost)
}

export interface DueRetry { retry: Retry; task: Task; due: string; days: number; min: number; step: number; stuckRun: number; lastRes: Retry['tries'][number]['r'] | null }

/** 오늘(까지) 다시 풀 것: 하루 복습 상한 안에서 먼저 넣는다(구체적인 문제라서). 또 막힌 것 → 처음 → 오래 밀린 순.
 *  단원 떠올리기를 꺼도 다시 풀기는 학생이 직접 남긴 것이라 그대로 나온다 */
export function todayRetries(s: Pick<State, 'tasks' | 'recs' | 'settings' | 'exams' | 'retries'>, today: string) {
  const exam = reviewExam(s, today)
  const list: DueRetry[] = []
  const later: DueRetry[] = []
  let doneToday = 0
  let doneMin = 0
  const all: DueRetry[] = []
  for (const r of s.retries ?? []) {
    const t = s.tasks.find((x) => x.id === r.taskId)
    if (!t || t.archived) continue
    const recs = s.recs[t.id] ?? {}
    if (r.tries.some((x) => x.d === today)) { doneToday++; doneMin += retryMin(t, recs) }
    const due = nextRetry(r, exam)
    if (!due || due > today) continue
    const l = retryLadder(r)
    all.push({ retry: r, task: t, due, days: diffDays(due, today), min: retryMin(t, recs), step: l.step, stuckRun: l.stuckRun, lastRes: l.lastRes })
  }
  const rank = (x: DueRetry) => (x.lastRes === 'stuck' ? 0 : x.lastRes === null ? 1 : 2)
  all.sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due) || a.retry.made.localeCompare(b.retry.made))
  const cap = Math.max(0, reviewCap(s, today) - doneMin)
  let sum = 0
  for (const x of all) {
    if ((list.length === 0 && doneToday === 0) || sum + x.min <= cap) { list.push(x); sum += x.min } else later.push(x)
  }
  return { list, later, min: sum, doneToday, doneMin }
}

/** 오늘 넣을 복습: 하루 상한(분)까지만. 다시 풀기를 먼저 넣고 남은 만큼 단원 떠올리기. 오늘 이미 한 복습 시간은 상한에서 뺀다. 넘치는 것은 later.
 *  min·list는 단원 떠올리기, retry는 다시 풀기, allMin은 둘을 합친 오늘 복습 분 */
export function todayReviews(s: Pick<State, 'tasks' | 'recs' | 'settings' | 'exams'> & { retries?: Retry[] }, today: string) {
  const retry = todayRetries({ ...s, retries: s.retries ?? [] }, today)
  const empty = { list: [] as DueReview[], later: [] as DueReview[], min: 0, doneToday: 0, doneMin: 0, retry, allMin: retry.min }
  if (!s.settings.reviewOn) return empty
  const tasks = s.tasks.filter((t) => !t.archived)
  let doneToday = 0
  let doneMin = 0
  for (const t of tasks) for (const c of reviewParts(t)) if (c.recalls?.some((r) => r.d === today)) { doneToday++; doneMin += reviewMin(t, c, s.recs[t.id] ?? {}) }
  const all = reviewDue(tasks, today, reviewExam(s, today)).map((r) => ({ ...r, min: reviewMin(r.task, r.chapter, s.recs[r.task.id] ?? {}) }))
  const cap = Math.max(0, reviewCap(s, today) - doneMin - retry.min - retry.doneMin)
  let sum = 0
  for (const r of all) {
    // 다시 풀기도 없고 오늘 한 것도 없으면 하나는 꼭 넣는다
    if ((empty.list.length === 0 && doneToday === 0 && retry.list.length === 0 && retry.doneToday === 0) || sum + r.min <= cap) { empty.list.push(r); sum += r.min } else empty.later.push(r)
  }
  return { ...empty, min: sum, doneToday, doneMin, allMin: sum + retry.min }
}

/** 앞으로 n일 동안 날마다 복습할 단원 수 (오늘 넘친 것은 내일에 더한다) */
export function upcomingReviews(s: Pick<State, 'tasks' | 'recs' | 'settings' | 'exams'> & { retries?: Retry[] }, today: string, n = 7): { date: string; count: number }[] {
  const days = Array.from({ length: n }, (_, i) => ({ date: addDays(today, i + 1), count: 0 }))
  // 다시 풀기 (단원 떠올리기를 꺼도 나온다)
  for (const r of s.retries ?? []) {
    if (!s.tasks.some((t) => t.id === r.taskId && !t.archived)) continue
    const due = nextRetry(r, reviewExam(s, today))
    const d = due && due > today ? days.find((x) => x.date === due) : undefined
    if (d) d.count++
  }
  if (days.length) days[0].count += todayRetries({ ...s, retries: s.retries ?? [] }, today).later.length
  if (!s.settings.reviewOn) return days
  for (const t of s.tasks) {
    if (t.archived || t.roundOf) continue
    for (const c of reviewParts(t)) {
      const due = nextDue(c, reviewExam(s, today))
      if (!due || due <= today) continue
      const d = days.find((x) => x.date === due)
      if (d) d.count++
    }
  }
  if (days.length) days[0].count += todayReviews(s, today).later.length
  return days
}

/** 달력용 날짜별 복습 단원 수: 지난날은 떠올린 단원, 오늘은 한 것 + 남은 것, 앞날은 다음 복습일이 그 날인 단원(단원마다 다음 한 번만) */
export function reviewCounts(s: Pick<State, 'tasks' | 'recs' | 'settings' | 'exams'> & { retries?: Retry[] }, today: string, from: string, to: string): Record<string, number> {
  const out: Record<string, number> = {}
  const add = (d: string, n = 1) => { if (d >= from && d <= to) out[d] = (out[d] ?? 0) + n }
  for (const t of s.tasks) for (const c of reviewParts(t)) for (const r of c.recalls ?? []) if (r.d < today) add(r.d)
  for (const r of s.retries ?? []) for (const x of r.tries) if (x.d < today) add(x.d)
  const tr = todayReviews(s, today)
  add(today, tr.retry.doneToday + tr.retry.list.length)
  if (!s.settings.reviewOn) {
    for (const u of upcomingReviews(s, today, Math.max(0, diffDays(today, to)))) if (u.count) add(u.date, u.count)
    return out
  }
  add(today, tr.doneToday + tr.list.length)
  for (const u of upcomingReviews(s, today, Math.max(0, diffDays(today, to)))) if (u.count) add(u.date, u.count)
  return out
}

// ── 쌓은 것 ───────────────────────────────────────────────

/** 이번 달(1일~오늘)에 쌓은 양: 단위별 합 + 끝낸 단원 수 */
export function monthStack(s: Pick<State, 'tasks' | 'recs'>, today: string) {
  const first = today.slice(0, 8) + '01'
  const units = new Map<string, { unit: string; amount: number; taskId: string }>()
  let chapters = 0
  for (const t of s.tasks) {
    if (!isProgressTask(t)) continue
    const recs = s.recs[t.id] ?? {}
    let sum = 0
    for (const d in recs) if (d >= first && d <= today) sum += recs[d].done
    if (sum > 0) {
      const u = t.unit || '개'
      const cur = units.get(u) ?? { unit: u, amount: 0, taskId: t.id }
      cur.amount += sum
      units.set(u, cur)
    }
    chapters += t.chapters?.filter((c) => c.doneDate && c.doneDate >= first && c.doneDate <= today).length ?? 0
  }
  return { units: [...units.values()].sort((a, b) => b.amount - a.amount), chapters, days: Number(today.slice(8)) }
}

/** 계획에 쌓인 전체 공부 시간(초) */
export const taskSec = (recs: Recs) => Object.values(recs).reduce((a, r) => a + r.sec, 0)

/** 끝낸 단원의 평균 이해도 */
export function avgGrade(t: Task): Grade | null {
  const g = (t.chapters ?? []).map((c) => c.grade).filter((x): x is Grade => !!x)
  if (!g.length) return null
  const v = g.reduce((a, x) => a + (x === 'high' ? 3 : x === 'mid' ? 2 : 1), 0) / g.length
  return v >= 2.5 ? 'high' : v >= 1.5 ? 'mid' : 'low'
}

// ── 단원 지도 ─────────────────────────────────────────────

export interface ChapterSpan { chapter: Chapter; start: string | null; end: string | null; days: number | null; planned: boolean; doneIn: number }

/** 단원마다 실제로(또는 계획상) 시작한 날·끝난 날 */
export function chapterSpans(t: Task, recs: Recs, today: string, off?: OffFn): ChapterSpan[] {
  if (!t.chapters?.length) return []
  const start = t.startPoint ?? 1
  const past = Object.keys(recs).filter((d) => recs[d].done > 0).sort()
  const plan = futurePlan(t, recs, today, off)
  // 날짜별 누적 위치 (지난 기록 + 앞으로의 계획)
  const steps: { d: string; to: number; planned: boolean }[] = []
  let acc = 0
  for (const d of past) { if (d >= today) continue; acc += recs[d].done; steps.push({ d, to: start + acc - 1, planned: false }) }
  const todayDone = recs[today]?.done ?? 0
  if (todayDone > 0) { acc += todayDone; steps.push({ d: today, to: start + acc - 1, planned: false }) }
  for (const d of Object.keys(plan).sort()) {
    const add = d === today ? Math.max(plan[d] - todayDone, 0) : plan[d]
    if (add <= 0) continue
    acc += add
    steps.push({ d, to: start + acc - 1, planned: true })
  }
  const doneTo = start + sumDone(recs) - 1
  return t.chapters.map((c) => {
    let s: (typeof steps)[number] | undefined
    let e: (typeof steps)[number] | undefined
    let prevTo = start - 1
    for (const st of steps) {
      if (!s && st.to >= c.from && prevTo < c.to) s = st
      if (!e && st.to >= c.to) { e = st; break }
      prevTo = st.to
    }
    const end = c.doneDate ?? e?.d ?? null
    const begin = s?.d ?? null
    return {
      chapter: c, start: begin, end,
      days: begin && end ? diffDays(begin, end) + 1 : null,
      planned: !c.doneDate && (!e || e.planned),
      doneIn: Math.max(Math.min(doneTo, c.to) - c.from + 1, 0),
    }
  })
}


/** "끝나는 날을 비워 둘 날 전으로 맞추기": 범위에 든 책·인강마다 새 끝나는 날과 하루 분량 변화 */
export function fitPreview(s: Pick<State, 'tasks' | 'recs' | 'exams' | 'settings'>, exam: Exam, today: string) {
  const dl = examDeadline(exam)
  const out: { task: Task; end: string | null; newEnd: string; perDayNow: number; perDayNew: number; same: boolean }[] = []
  for (const sc of examScope(s, exam)) {
    const t = s.tasks.find((x) => x.id === sc.taskId)
    if (!t || !isProgressTask(t) || t.completed) continue
    const recs = s.recs[t.id] ?? {}
    const off = offFor(s, t)
    const left = Math.max(t.amount - sumDone(recs), 0)
    const now = t.endDate ? studyDaysBetween(t, today, t.endDate, off) : 0
    const next = studyDaysBetween(t, today, dl, off)
    const need = scopeNeed(t, sc)
    if (need === null) {
      out.push({
        // 이미 마감 전에 끝나는 계획은 그대로 둔다 (늦게 끝나는 것만 당긴다)
        task: t, end: t.endDate, newEnd: dl, same: t.endDate !== null && t.endDate <= dl,
        perDayNow: now > 0 ? Math.ceil(left / now) : 0, perDayNew: next > 0 ? Math.ceil(left / next) : 0,
      })
      continue
    }
    // 책 일부가 범위: 범위가 마감 전에 끝나는 속도로 나누고, 그 속도로 책 끝나는 날을 종료일로
    const rangeLeft = Math.max(need - sumDone(recs), 0)
    const reach = reachDate(t, recs, need, today, off)
    const perDayNew = next > 0 ? Math.ceil(rangeLeft / next) : 0
    const newEnd = perDayNew > 0 ? projectEnd(t, left, perDayNew, today, off) : null
    const same = rangeLeft <= 0 || (reach !== null && reach <= dl) || !newEnd
    out.push({ task: t, end: t.endDate, newEnd: same ? (t.endDate ?? dl) : newEnd!, same, perDayNow: now > 0 ? Math.ceil(left / now) : 0, perDayNew })
  }
  return out
}
