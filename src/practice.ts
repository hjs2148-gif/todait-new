// 실전 연습 (17번): 시험과 같은 조건(제한 시간, 처음 보는 문제)에서 되는지 본다.
// 계획은 '주 N회 · 한 번에 M분'. 한 회를 끝내면 결과(점수형/답안형)를 남기고, 틀린 번호·빠진 쟁점은 다시 풀기로 넘긴다.
import type { RetryWhy } from './retry.ts'
import type { Task } from './logic.ts'

/** 점수형: 다 풂 / 2~3문항 못 봄 / 많이 못 봄 · 답안형: 완성 / 결론 못 씀 / 목차만 */
export type Finish = 'all' | 'some' | 'many' | 'done' | 'noend' | 'outline'
export const FINISHES: Record<'score' | 'essay', Finish[]> = { score: ['all', 'some', 'many'], essay: ['done', 'noend', 'outline'] }
export const FINISH_WORD: Record<Finish, string> = { all: '다 풂', some: '2~3문항 못 봄', many: '많이 못 봄', done: '완성', noend: '결론 못 씀', outline: '목차만' }
/** 시간 안에 끝낸 것으로 치는 결과 */
export const inTime = (f: Finish) => f === 'all' || f === 'done'

export interface PracticeLog {
  id: string
  taskId: string
  date: string
  /** 실제로 쓴 시간(초)과 제한 시간(분) */
  sec: number
  limit: number
  finish: Finish
  score?: number
  right?: number
  total?: number
  /** 답안형: 해설·첨삭과 비교해서 고른 이유 */
  whys?: RetryWhy[]
  /** 해설·첨삭과 나중에 비교하기 */
  compare?: boolean
  note?: string
}

/** 시간을 넘긴 초 (넘기지 않았으면 0) */
export const overSec = (l: Pick<PracticeLog, 'sec' | 'limit'>) => Math.max(0, l.sec - l.limit * 60)

export interface PracticeStats {
  n: number
  /** 최근 5회 점수 (오래된 것부터, 점수 적은 회만) */
  scores: { date: string; score: number }[]
  inTime: number
  /** 가장 많이 고른 이유 */
  topWhy: [RetryWhy, number] | null
  /** 다음 주에 바꿔 볼 것 하나 (3회 이상부터) */
  tip: string | null
}

/** 계획 하나의 최근 기록(기본 30일)으로 실전 통계 */
export function practiceStats(t: Pick<Task, 'id' | 'practice'>, logs: PracticeLog[], today: string, from: string): PracticeStats {
  const mine = logs.filter((l) => l.taskId === t.id && l.date >= from && l.date <= today).sort((a, b) => a.date.localeCompare(b.date))
  const scores = mine.filter((l) => typeof l.score === 'number').slice(-5).map((l) => ({ date: l.date, score: l.score! }))
  const ok = mine.filter((l) => inTime(l.finish)).length
  const whys: Partial<Record<RetryWhy, number>> = {}
  for (const l of mine) for (const w of l.whys ?? []) whys[w] = (whys[w] ?? 0) + 1
  const top = (Object.entries(whys) as [RetryWhy, number][]).sort((a, b) => b[1] - a[1])[0] ?? null
  let tip: string | null = null
  if (mine.length >= 3) {
    const late = mine.length - ok
    const essay = t.practice?.result === 'essay'
    if (late * 2 >= mine.length) tip = essay
      ? `${mine.length}편 중 ${late}편을 시간 안에 못 끝냈어요. 다음 한 편은 목차를 10분에서 끊고 바로 써 볼까요?`
      : `${mine.length}회 중 ${late}회를 시간 안에 다 못 풀었어요. 다음 회는 3분 넘게 막히는 문제를 표시하고 넘어가 볼까요?`
    else if (top && top[1] >= 2) tip = top[0] === 'miss' ? '쟁점 누락이 가장 많아요. 쓰기 전에 쟁점 목차를 먼저 적고 해설과 맞춰 보세요.'
      : top[0] === 'slow' ? '시간 초과가 가장 많아요. 다음 회는 문항당 시간을 정해 두고 풀어 보세요.'
      : `${top[0] === 'guess' ? '찍은' : '틀린'} 문제가 쌓였어요. 다시 풀기를 먼저 끝내고 다음 회를 보세요.`
    else if (scores.length >= 3 && scores[scores.length - 1].score > scores[0].score) tip = '점수가 오르고 있어요. 지금 방식대로 이어 가요.'
  }
  return { n: mine.length, scores, inTime: ok, topWhy: top, tip }
}
