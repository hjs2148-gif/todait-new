// 코치: 지금 상태(시험 단계·밀린 양·복습·연속·공부할 힘)를 보고 오늘 할 일 세 가지를 고른다 (design/DECISIONS.md 13번).
// 화면에 필요한 사실은 Coach.tsx가 모아서 넘기고, 여기는 순수한 규칙만 (테스트: coach.test.ts).
import type { PresetId } from './widgetPresets.ts'

export type Phase = 'usual' | 'w3' | 'w1' | 'after'
export const PHASES: [Phase, string][] = [['usual', '평소'], ['w3', '시험 3주 전'], ['w1', '시험 1주 전'], ['after', '시험 끝']]
/** 시험까지 남은 날 → 단계. 끝난 지 7일 안이면 '시험 끝' */
export function phaseOf(dday: number | null, sinceExam: number | null): Phase {
  if (dday !== null && dday <= 7) return 'w1'
  if (dday !== null && dday <= 21) return 'w3'
  if (sinceExam !== null && sinceExam <= 7) return 'after'
  return 'usual'
}

/** 공부할 힘 다섯 칸: 고른 칸에 맞는 한 줄 */
export const ENERGY_WORD = ['바닥 · 10분만 해 볼까요', '조금 · 짧은 것부터', '보통 · 평소대로 해 볼게요', '좋아요 · 조금 더 해 볼까요', '가득 · 내일 분량도 당겨 볼까요']

/** 기록만으로 애매한지: 어제가 평소의 절반이 안 되거나, 이틀 넘게 쉬었으면 묻는다 */
export function shouldAsk(yesterdaySec: number, avgSec: number, idleDays: number) {
  return idleDays >= 2 || (avgSec >= 600 && yesterdaySec < avgSec * 0.5)
}

export interface TodoFact { taskId: string; name: string; left: string; remainSec: number; behind: number }
export interface CoachFacts {
  energy: number | null
  /** 오늘 남은 계획 (밀린 것부터) */
  todos: TodoFact[]
  /** 다 했을 때 내일 첫 공부 */
  tomorrow: { taskId: string; name: string } | null
  /** 밀린 분량 정리 시트에 나올 계획 수와 대표 이름 */
  catchup: { n: number; first: string } | null
  /** n: 떠올릴 단원 수, retry: 다시 풀 문제 수 */
  review: { n: number; retry?: number; min: number } | null
  preset: { id: PresetId; name: string; why: string } | null
  hasExam: boolean
  dday: number | null
  streak: number
  doneToday: boolean
  minMin: number
}
export type Rec =
  | { kind: 'start'; taskId: string; head: string; sub: string }
  | { kind: 'catchup'; head: string; sub: string }
  | { kind: 'review'; head: string; sub: string }
  | { kind: 'preset'; id: PresetId; head: string; sub: string }
  | { kind: 'exam'; head: string; sub: string }

const mins = (sec: number) => Math.max(5, Math.round(sec / 300) * 5)

/** 추천 세 개까지. 첫째는 늘 '지금 바로 할 것' */
export function coachRecs(f: CoachFacts): Rec[] {
  const out: Rec[] = []
  const low = f.energy !== null && f.energy <= 2
  const high = f.energy !== null && f.energy >= 4
  if (f.todos.length) {
    if (low) {
      const t = [...f.todos].sort((a, b) => a.remainSec - b.remainSec)[0]
      out.push({ kind: 'start', taskId: t.taskId, head: `${t.name} 10분만`, sub: f.doneToday || f.streak === 0 ? `${t.left} 남았어요. 시작만 해도 충분해요` : `${f.minMin}분이면 연속 ${f.streak + 1}일째예요` })
    } else {
      const t = f.todos[0]
      out.push({ kind: 'start', taskId: t.taskId, head: `${t.name}부터 ${high ? '끝까지' : `${Math.min(mins(t.remainSec), 60)}분`}`, sub: t.behind > 0 ? `밀린 것부터 · 오늘 ${t.left} 남았어요` : `오늘 ${t.left} 남았어요` })
    }
  } else if (f.tomorrow && high) {
    out.push({ kind: 'start', taskId: f.tomorrow.taskId, head: `내일 ${f.tomorrow.name} 미리 20분`, sub: '오늘 목표는 다 했어요. 당겨 두면 내일이 가벼워요' })
  }
  if (f.catchup) out.push({ kind: 'catchup', head: `밀린 분량, 남은 날에 나누기`, sub: f.catchup.n > 1 ? `${f.catchup.first} 외 ${f.catchup.n - 1}개` : f.catchup.first })
  if (f.review && !low) out.push({ kind: 'review', head: `${[f.review.retry ? `다시 풀기 ${f.review.retry}개` : '', f.review.n ? `복습 ${f.review.n}단원` : ''].filter(Boolean).join(' · ')} · ${f.review.min}분`, sub: f.review.retry ? '막혔던 문제를 책을 덮고 다시 풀어 봐요' : '떠올려 보고 잘 · 절반 · 흐릿으로 적어요' })
  if (f.preset) out.push({ kind: 'preset', id: f.preset.id, head: `위젯을 '${f.preset.name}'로`, sub: f.preset.why })
  if (!f.hasExam && !low) out.push({ kind: 'exam', head: '시험 날짜 넣기', sub: '계획마다 시험 전에 끝나는지 알려 줘요' })
  if (low && f.review) out.push({ kind: 'review', head: f.review.retry ? '다시 풀기 하나만' : '복습은 1단원만', sub: f.review.retry ? `${f.review.retry}개 중 하나만 다시 풀어 봐요` : `${f.review.n}단원 중 하나만 떠올려 봐요` })
  return out.slice(0, 3)
}
