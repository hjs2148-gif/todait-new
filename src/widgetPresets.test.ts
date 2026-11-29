import assert from 'node:assert/strict'
import { emptyState, WIDGET_SIZES } from './model.ts'
import { PRESETS, recommendPreset, sameLayout } from './widgetPresets.ts'

// 프리셋 위젯은 그 위젯이 쓸 수 있는 크기만, 한 프리셋 안에서 겹치지 않게
for (const p of PRESETS) {
  for (const x of p.slots) assert.ok(WIDGET_SIZES[x.id].includes(x.size), `${p.id}: ${x.id} ${x.size}`)
  assert.equal(new Set(p.slots.map((x) => x.id)).size, p.slots.length, p.id)
}
const today = '2026-11-26'
const base = emptyState()
// 기록이 없으면 평소
assert.equal(recommendPreset(base, today).id, 'usual')
// 시험 3주 안이면 시험 모드 (D-day 문구)
const exam = { id: 'e', name: '기말', date: '2026-12-12', selected: true, blankDays: 0, scope: [], fitEnd: false }
const r = recommendPreset({ ...base, exams: [exam] }, today)
assert.deepEqual([r.id, r.why], ['exam', 'D-16이라 추천해요'])
// 시험이 멀면 평소
assert.equal(recommendPreset({ ...base, exams: [{ ...exam, date: '2027-02-01' }] }, today).id, 'usual')
// 예전엔 공부했는데 최근 사흘 쉬었으면 다시 시작
const h = { id: 'h', taskId: 't', date: '2026-11-10', startedAt: 0, endedAt: 3600_000 }
assert.equal(recommendPreset({ ...base, histories: [h] } as typeof base, today).id, 'restart')
// 어제 공부했으면 평소
const rec = { t: { '2026-11-25': { done: 0, sec: 1800, checked: false } } }
assert.equal(recommendPreset({ ...base, histories: [h], recs: rec } as typeof base, today).id, 'usual')
assert.ok(sameLayout(PRESETS[0].slots, PRESETS[0].slots.map((x) => ({ ...x }))))
assert.ok(!sameLayout(PRESETS[0].slots, PRESETS[1].slots))
console.log('widget presets ok')
