import assert from 'node:assert/strict'
import type { Task } from './logic.ts'
import { emptyState } from './model.ts'
import { todayRetries, todayReviews } from './progress.ts'
import { addTry, chapterOfRetry, retryStats, firstGap, kindOf, nextRetry, retryGapAfter, retryLadder, retryMin, whereText, type Retry } from './retry.ts'

const r0: Retry = { id: 'r', taskId: 'w', where: '312', why: 'guess', made: '2026-11-02', first: '2026-11-05', tries: [] }

// 처음: 남긴 날 + 3일, 시험이 일주일 안이면 1~2일
assert.equal(firstGap('2026-11-02'), 3)
assert.equal(firstGap('2026-11-02', '2026-11-20'), 3)
assert.equal(firstGap('2026-11-02', '2026-11-07'), 2)
assert.equal(firstGap('2026-11-02', '2026-11-04'), 1)
assert.equal(nextRetry(r0), '2026-11-05')

// 혼자 풂: 3 → 7 → 14 → 30 → 졸업 (처음 혼자 풀면 7일 뒤)
let r = addTry(r0, '2026-11-05', 'solo')
assert.equal(nextRetry(r), '2026-11-12')
assert.equal(retryGapAfter(r0, 'solo'), 7)
r = addTry(r, '2026-11-12', 'solo')
assert.equal(nextRetry(r), '2026-11-26')
r = addTry(addTry(r, '2026-11-26', 'solo'), '2026-12-26', 'solo')
assert.equal(retryLadder(r).graduated, true)
assert.equal(nextRetry(r), null)

// 힌트 보고 풂: 그 칸 그대로 · 또 막힘: 2일 뒤, 맨 아래로
const h = addTry(addTry(r0, '2026-11-05', 'solo'), '2026-11-12', 'hint')
assert.equal(nextRetry(h), '2026-11-19')
const st = addTry(h, '2026-11-19', 'stuck')
assert.equal(nextRetry(st), '2026-11-21')
assert.equal(retryLadder(st).step, 0)
assert.equal(retryLadder(addTry(st, '2026-11-21', 'stuck')).stuckRun, 2)
assert.equal(retryGapAfter(st, 'stuck'), 2)
// 같은 날 두 번 고르면 마지막 것만
assert.equal(addTry(addTry(r0, '2026-11-05', 'stuck'), '2026-11-05', 'solo').tries.length, 1)

// 시험 전: 시험을 넘기면 이틀 전으로, 그만 보면 null
assert.equal(nextRetry(addTry(r0, '2026-11-05', 'solo'), '2026-11-10'), '2026-11-08')
assert.equal(nextRetry({ ...r0, gone: '2026-11-03' }), null)

// 표시와 종류
assert.equal(whereText(r0), '312번')
assert.equal(whereText({ where: '사례 3 · 통상임금' }), '사례 3 · 통상임금')
assert.equal(kindOf({ name: '노동법 사례 답안' }), 'essay')
assert.equal(kindOf({ name: '쎈 수학Ⅱ' }), 'problem')
assert.equal(kindOf({ name: '쎈 수학Ⅱ', retryKind: 'essay' }), 'essay')

const wb: Task = {
  id: 'w', name: '쎈 수학Ⅱ', type: 'amount', kind: 'book', bookMode: 'workbook', unit: '문항', startPoint: 1, amount: 480, perDay: 0,
  startDate: '2026-11-01', endDate: '2026-12-01', week: [true, true, true, true, true, true, true], repeatEvery: null, supplementDow: null, custom: {},
  categoryId: null, notifyTime: null, completed: false, completedDate: null, archived: false, order: 0, createdAt: 0,
  chapters: [{ id: 'c1', name: '극한', from: 1, to: 200 }, { id: 'c2', name: '적분', from: 201, to: 480 }],
}
assert.equal(retryMin(wb, {}), 2) // 문제집 기본 2분/문항
assert.equal(retryMin({ ...wb, name: '사례 답안' }, {}), 10)
assert.equal(chapterOfRetry(wb, r0)?.no, 2)
assert.equal(chapterOfRetry(wb, { where: '사례 3' }), null)

// 오늘 다시 풀 것: 하루 상한 안에서, 또 막힌 것 먼저. 단원 복습보다 먼저 상한을 쓴다
{
  const s = { ...emptyState(), tasks: [{ ...wb, retryKind: 'essay' as const }] }
  const list: Retry[] = Array.from({ length: 4 }, (_, i) => ({ ...r0, id: `r${i}`, where: `사례 ${i}` }))
  list[3] = addTry({ ...list[3], first: '2026-11-01' }, '2026-11-01', 'stuck') // 11/3 다시
  s.retries = list
  s.settings.reviewCapMin = 30
  const t = todayRetries(s, '2026-11-05')
  assert.equal(t.list.length, 3) // 10분 × 3 = 30분
  assert.equal(t.later.length, 1)
  assert.equal(t.list[0].retry.id, 'r3') // 또 막힌 것 먼저
  assert.equal(todayReviews(s, '2026-11-05').allMin, 30)
  // 오늘 하나 했으면 그만큼 상한에서 빠진다
  s.retries = [addTry(list[0], '2026-11-05', 'solo'), ...list.slice(1)]
  assert.equal(todayRetries(s, '2026-11-05').list.length, 2)
  // 계획을 멈추면 안 나온다
  s.tasks = [{ ...s.tasks[0], archived: true }]
  assert.equal(todayRetries(s, '2026-11-05').list.length, 0)
}
console.log('retry ok')

// 실력 카드: 며칠 뒤 혼자 해낸 것, 기다리는 것, 자주 막힌 곳(같은 단원 또 막힘 2번 이상)
{
  const wb2 = { id: 'w', name: '쎈', type: 'amount', kind: 'book', unit: '문항', startPoint: 1, amount: 480, chapters: [{ id: 'c1', name: '극한', from: 1, to: 200 }, { id: 'c2', name: '적분', from: 201, to: 480 }] } as unknown as Task
  const a = addTry(addTry({ ...r0, id: 'a', where: '312', made: '2026-11-01' }, '2026-11-04', 'stuck'), '2026-11-06', 'stuck')
  const b = addTry({ ...r0, id: 'b', where: '20', why: 'wrong', made: '2026-11-01' }, '2026-11-04', 'solo')
  const c = { ...r0, id: 'c', where: '330', made: '2026-11-09', first: '2026-11-12' }
  const st = retryStats([a, b, c], [wb2], '2026-11-10')
  assert.equal(st.tries, 3)
  assert.equal(st.solo, 1)
  assert.equal(st.waiting, 2) // a는 11/8에 다시 풀 차례라 이미 오늘 목록(기다리는 것 아님)
  assert.equal(st.week, 2)
  assert.deepEqual(st.whys, { guess: 2, wrong: 1 })
  assert.equal(st.hot.length, 1)
  assert.equal(st.hot[0].label, '쎈 · 2단원 적분')
  assert.equal(st.hot[0].stuck, 2)
}
