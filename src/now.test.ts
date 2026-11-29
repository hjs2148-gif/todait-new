import assert from 'node:assert/strict'
import type { Task } from './logic.ts'
import { emptyState } from './model.ts'
import { todayISO } from './date.ts'

// store.ts가 불러올 때 IndexedDB를 열려고 해서, node에서는 열리지 않는 가짜를 둔다
;(globalThis as { indexedDB?: unknown }).indexedDB = { open: () => ({}) }
const { leftWindowMin, nowPick } = await import('./now.ts')

const today = todayISO()
const book: Task = {
  id: 'b', name: '쎈 수학Ⅱ', type: 'amount', kind: 'book', bookMode: 'workbook', unit: '문항', startPoint: 1, amount: 100, perDay: 0,
  startDate: today, endDate: today, week: [true, true, true, true, true, true, true], repeatEvery: null, supplementDow: null, custom: {},
  categoryId: null, notifyTime: null, completed: false, completedDate: null, archived: false, order: 0, createdAt: 0,
}
const s = { ...emptyState(), tasks: [book] }
s.settings.reviewOn = false

// 가능 시간을 안 정했으면 줄이지 않는다: 100문항 × 2분
let p = nowPick(s, today, 9 * 60)!
assert.equal(p.kind, 'study')
assert.equal(p.kind === 'study' && p.fit, false)
assert.equal(p.min, 200)

// 오늘 20:00~21:00만 가능, 지금 20:30 → 30분 = 15문항
s.settings.studyWindows = { weekday: [[20 * 60, 21 * 60]], weekend: [[20 * 60, 21 * 60]] }
assert.equal(leftWindowMin(s, today, 20 * 60 + 30), 30)
p = nowPick(s, today, 20 * 60 + 30)!
assert.equal(p.kind === 'study' && p.fit, true)
assert.equal(p.head, '쎈 수학Ⅱ 1~15문항')
assert.equal(p.min, 30)

// 남은 시간이 5분도 안 되면 권하지 않는다
assert.equal(nowPick(s, today, 20 * 60 + 57), null)

// 10분밖에 없고 다시 풀 문제가 있으면 그것부터
s.retries = [{ id: 'r', taskId: 'b', where: '12', why: 'wrong', made: today, first: today, tries: [] }]
p = nowPick(s, today, 20 * 60 + 50)!
assert.equal(p.kind, 'retry')
assert.equal(p.head, '다시 풀기 1개')
console.log('now ok')
