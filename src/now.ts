// 오늘 탭 맨 위 '지금 할 한 가지' (16번 3단계).
// 다음 공부는 아래 바·코치와 같은 규칙(밀린 것부터, 그다음 계획 순서)으로 고르고,
// 오늘 남은 공부 가능 시간보다 길면 그 시간 안에 끝나는 만큼으로 줄여 권한다.
// 남은 시간이 아주 짧은데 다시 풀 문제가 있으면 그것을 먼저 권한다.
import { secPerUnit } from './logic.ts'
import { todayReviews } from './progress.ts'
import { whereText } from './retry.ts'
import { windowsFor, type State } from './store.ts'
import { behindOf, dayStats, remainSec } from './todayData.ts'
import type { Item } from './view.ts'

/** 지금 하면 좋은 다음 공부: 밀린 것부터, 그다음 계획 순서. 책·인강·시간 계획만 시작할 수 있다 */
export function nextStudy(s: State, today: string): { item: Item; label: string } | null {
  const { active } = dayStats(s, today, today)
  const cand = active
    .filter((i) => (i.task.kind === 'book' || i.task.kind === 'lecture' || i.task.kind === 'time' || i.task.kind === 'practice') && i.rate < 1)
    .sort((a, b) => behindOf(s, b.task, today) - behindOf(s, a.task, today) || a.task.order - b.task.order)[0]
  if (!cand) return null
  const { task, rec, expect } = cand
  const recs = s.recs[task.id] ?? {}
  let tail = ''
  if (task.kind === 'practice') tail = `제한 ${task.practice?.min ?? 0}분${task.practice?.at != null ? ` · ${String(Math.floor(task.practice.at / 60)).padStart(2, '0')}:${String(task.practice.at % 60).padStart(2, '0')}` : ''}`
  else if (task.kind === 'time') tail = `${Math.ceil(Math.max(expect - (rec?.sec ?? 0), 0) / 60)}분 남음`
  else if (task.kind === 'lecture') tail = `${(task.startPoint ?? 1) + Object.values(recs).reduce((a, r) => a + r.done, 0)}${task.unit || '강'}부터`
  else if (task.startPoint !== null && task.type === 'amount') tail = `${task.startPoint + Object.values(recs).reduce((a, r) => a + r.done, 0)}${task.unit}부터`
  else tail = `오늘 ${expect}${task.unit}`
  return { item: cand, label: `${task.name} · ${tail}` }
}

/** 오늘 남은 공부 가능 시간(분). 가능 시간을 정하지 않았으면 null */
export function leftWindowMin(s: State, today: string, nowMin: number): number | null {
  if (!s.settings.studyWindows && !s.settings.windowOverrides?.[today]) return null
  return windowsFor(s, today).reduce((a, [st, en]) => a + Math.max(0, en - Math.max(st, nowMin)), 0)
}

export type NowPick =
  | { kind: 'study'; item: Item; head: string; sub: string; why: string; min: number; fit: boolean }
  | { kind: 'retry'; head: string; sub: string; why: string; min: number }

/** 지금 할 한 가지. nowMin = 지금 시각(자정부터 분) */
export function nowPick(s: State, today: string, nowMin: number): NowPick | null {
  const next = nextStudy(s, today)
  const left = leftWindowMin(s, today, nowMin)
  const rt = todayReviews(s, today).retry
  const retryPick = (why: string): NowPick => ({
    kind: 'retry', head: `다시 풀기 ${rt.list.length}개`, sub: `약 ${rt.min}분 · ${whereText(rt.list[0].retry)}${rt.list.length > 1 ? ' 외' : ''}`, why, min: rt.min,
  })
  if (!next) return rt.list.length ? retryPick('오늘 목표는 다 했어요 · 막혔던 문제를 다시 풀어요') : null
  const { item } = next
  const { task } = item
  const need = Math.max(1, Math.round(remainSec(s, item) / 60))
  const behind = behindOf(s, task, today)
  const u = task.unit || ''
  const baseWhy = behind > 0 ? `밀린 것부터 · ${behind}${u} 밀렸어요` : '계획 순서대로'
  // 남은 가능 시간이 다음 공부보다 짧을 때
  if (left !== null && left < need) {
    if (left < 5) return null
    // 아주 짧으면(15분 미만) 다시 풀 문제가 있으면 그것부터
    if (left < 15 && rt.list.length && rt.min <= left) return retryPick(`남은 공부 시간 ${left}분 · 짧게 끝나는 것부터`)
    // 실전 연습은 쪼개지 않는다(제한 시간이 곧 연습 조건). 시간이 모자라면 다른 것을 권하지 않고 그대로 둔다
    if (task.kind === 'practice') return { kind: 'study', item, head: next.label.replace(' · ', ' '), sub: `약 ${need}분 · 오늘 남은 공부 시간 ${left}분`, why: '실전 연습은 끊지 않고 한 번에', min: need, fit: false }
    if (task.kind === 'time') return { kind: 'study', item, head: `${task.name} ${left}분만`, sub: `오늘 목표 중 ${left}분`, why: `남은 공부 시간 ${left}분에 맞췄어요`, min: left, fit: true }
    const spu = secPerUnit(task, s.recs[task.id] ?? {})
    const units = Math.floor((left * 60) / spu)
    const rest = Math.max(item.expect - (item.rec?.done ?? 0), 0)
    if (units >= 1 && units < rest) {
      const pos = task.type === 'amount' && task.startPoint !== null ? task.startPoint + Object.values(s.recs[task.id] ?? {}).reduce((a, r) => a + r.done, 0) : null
      const what = pos !== null ? `${pos}~${pos + units - 1}${u}` : `${units}${u}`
      return { kind: 'study', item, head: `${task.name} ${what}`, sub: `${units}${u} · 약 ${Math.round((units * spu) / 60)}분`, why: `남은 공부 시간 ${left}분에 맞췄어요`, min: Math.round((units * spu) / 60), fit: true }
    }
  }
  return { kind: 'study', item, head: next.label.replace(' · ', ' '), sub: `약 ${need}분`, why: baseWhy, min: need, fit: false }
}
