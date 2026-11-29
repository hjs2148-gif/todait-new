// 다시 풀기: 틀렸거나 찍었거나 막힌 문제·답안을 며칠 뒤 다시 시도하게 한다 (16번).
// 문제를 옮겨 적지 않고 교재 위치(번호·사례 이름)와 이유 하나만 남긴다.
// 처음 남기면 3일 뒤(시험이 일주일 안이면 1~2일 뒤). 결과에 따라
//   혼자 풂(쟁점 다 잡음): 한 칸 위 3 → 7 → 14 → 30일 → 졸업
//   힌트 보고 풂(일부 빠짐): 그 칸 그대로
//   또 막힘: 해설·예제 먼저 보고 2일 뒤, 사다리 맨 아래로
// 단원 떠올리기(recall.ts)처럼 다음 날짜는 저장하지 않고 기록에서 계산한다. 숫자는 써 보며 고칠 제품 가설값.
import { addDays, diffDays } from './date.ts'
import { secPerUnit, type Recs, type Task } from './logic.ts'

export type RetryWhy = 'wrong' | 'guess' | 'slow' | 'miss' | 'weak'
export type RetryRes = 'solo' | 'hint' | 'stuck'
export type RetryKind = 'problem' | 'essay'

export interface RetryTry { d: string; r: RetryRes }
export interface Retry {
  id: string
  taskId: string
  /** 교재 위치: 문제 번호('312') 또는 사례 이름('사례 3 · 통상임금') */
  where: string
  why: RetryWhy
  /** 놓친 것 한 줄 (다시 풀 때는 가려 둔다) */
  note?: string
  /** 남긴 날 */
  made: string
  /** 처음 다시 풀 날 */
  first: string
  tries: RetryTry[]
  /** 그만 보기로 한 날 */
  gone?: string
}

export const R_STEPS = [3, 7, 14, 30] as const
/** 또 막혔을 때 해설을 보고 다시 풀기까지 */
export const STUCK_GAP = 2

export const WHYS: Record<RetryKind, RetryWhy[]> = { problem: ['wrong', 'guess', 'slow'], essay: ['miss', 'weak', 'slow'] }
export const WHY_WORD: Record<RetryWhy, string> = { wrong: '틀림', guess: '찍음', slow: '시간 초과', miss: '쟁점 누락', weak: '근거 부족' }
export const RES_WORD: Record<RetryKind, Record<RetryRes, string>> = {
  problem: { solo: '혼자 풂', hint: '힌트 보고 풂', stuck: '또 막힘' },
  essay: { solo: '쟁점 다 잡음', hint: '일부 빠짐', stuck: '또 막힘' },
}

/** 이 계획의 다시 풀기는 문제형인지 답안형인지 (이름에 사례·답안·논술·서술이 있으면 답안형) */
export const kindOf = (t: Pick<Task, 'name' | 'retryKind'>): RetryKind =>
  t.retryKind ?? (/사례|답안|논술|서술/.test(t.name) ? 'essay' : 'problem')

/** 화면에 보일 위치: 숫자만 적었으면 '312번' */
export const whereText = (r: Pick<Retry, 'where'>) => (/^\d+$/.test(r.where.trim()) ? `${r.where.trim()}번` : r.where.trim())

/** 처음 다시 풀 날까지 며칠: 기본 3일, 시험이 일주일 안이면 1~2일 */
export function firstGap(made: string, exam?: string | null): number {
  if (!exam || exam <= made) return R_STEPS[0]
  const left = diffDays(made, exam)
  return left > 7 ? R_STEPS[0] : left >= 3 ? 2 : 1
}

export interface RetryLadder { step: number; graduated: boolean; last: string | null; lastRes: RetryRes | null; stuckRun: number; count: number }

export const triesOf = (r: Retry) => [...r.tries].sort((a, b) => a.d.localeCompare(b.d))

export function retryLadder(r: Retry): RetryLadder {
  let step = 0
  let graduated = false
  let stuckRun = 0
  for (const x of triesOf(r)) {
    if (x.r === 'solo') { if (step >= R_STEPS.length - 1) graduated = true; else step++; stuckRun = 0 }
    else if (x.r === 'stuck') { step = 0; graduated = false; stuckRun++ }
    else stuckRun = 0
  }
  const ts = triesOf(r)
  const last = ts[ts.length - 1]
  return { step, graduated, last: last?.d ?? null, lastRes: last?.r ?? null, stuckRun, count: ts.length }
}

/** 이 결과를 고르면 다음은 며칠 뒤인지 (졸업이면 null) */
export function retryGapAfter(r: Retry, res: RetryRes): number | null {
  const l = retryLadder(r)
  if (res === 'stuck') return STUCK_GAP
  if (res === 'hint') return l.count ? R_STEPS[l.step] : R_STEPS[0]
  if (!l.count) return R_STEPS[1]
  return l.step >= R_STEPS.length - 1 ? null : R_STEPS[l.step + 1]
}

/** 다음에 다시 풀 날. 그만 봤거나 졸업했으면 null.
 *  시험일을 주면 다음 날짜가 시험을 넘길 때 시험 이틀 전으로 당기고, 졸업한 것도 시험 전 일주일 안에 한 번 다시 (단원 복습과 같은 규칙) */
export function nextRetry(r: Retry, exam?: string | null): string | null {
  if (r.gone) return null
  const l = retryLadder(r)
  if (!l.last) return r.first
  let due: string | null = l.lastRes === 'stuck' ? addDays(l.last, STUCK_GAP) : l.graduated ? null : addDays(l.last, R_STEPS[l.step])
  const before = exam ? addDays(exam, -2) : null
  if (before && l.last < before) {
    if (due !== null && due > before) due = before
    if (due === null && l.last < addDays(exam!, -7)) due = before
  }
  return due
}

/** 같은 날 두 번 고르면 마지막 것만 남긴다 */
export const addTry = (r: Retry, d: string, res: RetryRes): Retry => ({ ...r, tries: [...r.tries.filter((x) => x.d !== d), { d, r: res }] })

/** 다시 풀기 한 개 예상 분: 문제형은 그 계획의 한 문항 시간(2~15분), 답안형은 목차 잡기 10분 */
export function retryMin(t: Task, recs: Recs): number {
  if (kindOf(t) === 'essay') return 10
  return Math.max(2, Math.min(15, Math.round(secPerUnit(t, recs) / 60) || 5))
}

/** 번호가 든 단원 (목차가 있는 문제집에서 '4단원 적분'처럼 보여 주려고) */
export function chapterOfRetry(t: Pick<Task, 'chapters'>, r: Pick<Retry, 'where'>) {
  const n = Number(r.where.trim())
  if (!Number.isInteger(n) || !t.chapters?.length) return null
  const i = t.chapters.findIndex((c) => n >= c.from && n <= c.to)
  return i < 0 ? null : { no: i + 1, chapter: t.chapters[i] }
}

// ── 실력 카드 (16번 4단계): '공부함'과 따로, 며칠 뒤 다시 해서 혼자 해낸 것을 센다 ──

export interface RetryStats {
  /** 기간 안에 다시 풀어 본 횟수와 그중 혼자 해낸 횟수 */
  tries: number
  solo: number
  /** 기다리는 것(다음 날짜가 오늘 뒤)과 그중 7일 안 */
  waiting: number
  week: number
  /** 남긴 이유별 개수 (기간 안에 남긴 것) */
  whys: Partial<Record<RetryWhy, number>>
  /** 또 막힌 횟수가 많은 곳: 목차가 있으면 단원, 없으면 계획 */
  hot: { key: string; taskId: string; label: string; stuck: number; ids: string[] }[]
}

export function retryStats(retries: Retry[], tasks: Task[], today: string, days = 30, exam?: string | null): RetryStats {
  const from = addDays(today, -(days - 1))
  const out: RetryStats = { tries: 0, solo: 0, waiting: 0, week: 0, whys: {}, hot: [] }
  const hot = new Map<string, RetryStats['hot'][number]>()
  for (const r of retries) {
    const t = tasks.find((x) => x.id === r.taskId)
    if (!t) continue
    for (const x of r.tries) if (x.d >= from && x.d <= today) { out.tries++; if (x.r === 'solo') out.solo++ }
    if (r.made >= from && r.made <= today) out.whys[r.why] = (out.whys[r.why] ?? 0) + 1
    const due = nextRetry(r, exam)
    if (due && due > today) { out.waiting++; if (due <= addDays(today, 7)) out.week++ }
    const stuck = r.tries.filter((x) => x.r === 'stuck' && x.d >= from).length
    if (!stuck) continue
    const ch = chapterOfRetry(t, r)
    const key = ch ? `${t.id}:${ch.chapter.id}` : t.id
    const cur = hot.get(key) ?? { key, taskId: t.id, label: ch ? `${t.name} · ${ch.no}단원 ${ch.chapter.name}` : t.name, stuck: 0, ids: [] }
    cur.stuck += stuck
    cur.ids.push(r.id)
    hot.set(key, cur)
  }
  out.hot = [...hot.values()].filter((h) => h.stuck >= 2).sort((a, b) => b.stuck - a.stuck).slice(0, 3)
  return out
}
