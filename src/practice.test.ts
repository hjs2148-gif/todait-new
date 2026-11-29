import assert from 'node:assert/strict'
import { liveExpect, practiceOn, type Task } from './logic.ts'
import { practiceStats, overSec, type PracticeLog } from './practice.ts'

const base: Task = {
  id: 'p', name: '수학 모의고사', type: 'check', kind: 'practice', unit: '회', startPoint: null, amount: 0, perDay: 0,
  startDate: '2026-11-01', endDate: null, week: [true, true, true, true, true, true, true], repeatEvery: null, supplementDow: null, custom: {},
  categoryId: null, notifyTime: null, completed: false, completedDate: null, archived: false, order: 0, createdAt: 0,
  practice: { min: 100, perWeek: 2, fixed: false, at: null, items: 30, result: 'score' },
}
const rec = (checked: boolean) => ({ done: 0, sec: 0, checked })
// 2026-11-02(월) ~ 11-08(일). 주 2회: 월(7일 남음, 2회 → 3일 간격)에 하나
const week = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08']
assert.equal(practiceOn(base, {}, '2026-11-02'), 1)
// 놓치면 그 주 남은 날에 다시 나눠 놓는다 (아무것도 안 했으면 수·금·토·일)
assert.deepEqual(week.map((d) => practiceOn(base, {}, d)), [1, 0, 1, 0, 1, 1, 1])
// 월·목에 했으면 그 사이엔 하나도 없음
assert.deepEqual(week.map((d) => practiceOn(base, d === '2026-11-02' ? {} : { '2026-11-02': rec(true) }, d)), [1, 0, 0, 0, 0, 0, 1])
// 월요일에 했으면: 화(6일 남음, 1회 → 6일 간격)부터는 일요일에
assert.deepEqual(week.slice(1).map((d) => practiceOn(base, { '2026-11-02': rec(true) }, d)), [0, 0, 0, 0, 0, 1])
// 두 번 다 했으면 그 주는 더 없음, 다음 주는 다시 2회 (못 한 회차를 넘기지 않음)
const two = { '2026-11-02': rec(true), '2026-11-05': rec(true) }
assert.equal(practiceOn(base, two, '2026-11-08'), 0)
assert.equal(practiceOn(base, {}, '2026-11-09'), 1)
// 한 날은 1로 남는다
assert.equal(practiceOn(base, two, '2026-11-05'), 1)
// 요일 고정이면 그 요일만
const fixed = { ...base, week: [false, false, false, false, false, false, true], practice: { ...base.practice!, fixed: true, at: 600 } }
assert.equal(liveExpect(fixed, {}, '2026-11-07'), 1)
assert.equal(liveExpect(fixed, {}, '2026-11-06'), 0)
assert.equal(liveExpect(base, {}, '2026-11-02'), 1)

// 통계: 시간 안에 끝낸 회, 점수, 제안(3회 이상)
const L = (date: string, finish: PracticeLog['finish'], score?: number, whys?: PracticeLog['whys']): PracticeLog => ({ id: date, taskId: 'p', date, sec: 6000, limit: 100, finish, score, whys })
const logs = [L('2026-11-02', 'all', 72), L('2026-11-05', 'some', 76), L('2026-11-09', 'many', 74)]
const st = practiceStats(base, logs, '2026-11-10', '2026-10-12')
assert.equal(st.n, 3)
assert.equal(st.inTime, 1)
assert.deepEqual(st.scores.map((x) => x.score), [72, 76, 74])
assert.match(st.tip!, /3회 중 2회/)
assert.equal(practiceStats(base, logs.slice(0, 2), '2026-11-10', '2026-10-12').tip, null)
const essay = { ...base, practice: { ...base.practice!, result: 'essay' as const } }
const st2 = practiceStats(essay, [L('2026-11-02', 'done', undefined, ['miss']), L('2026-11-03', 'done', undefined, ['miss', 'weak']), L('2026-11-04', 'noend')], '2026-11-10', '2026-10-12')
assert.deepEqual(st2.topWhy, ['miss', 2])
assert.match(st2.tip!, /쟁점 누락/)
assert.equal(overSec({ sec: 6270, limit: 100 }), 270)
console.log('practice ok')
