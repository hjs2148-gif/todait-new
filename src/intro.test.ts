import assert from 'node:assert/strict'
import { emptyState, type State } from './model.ts'
import { eligibleIntros, introState, pickIntro, snoozeValue } from './intro.ts'

const today = '2026-11-26'
const base = emptyState()
// 아무것도 없으면 소개할 것도 없다
assert.equal(pickIntro(base, today, 0), null)
// 연속 사흘이면 연속 기준 소개
assert.equal(pickIntro(base, today, 3)?.id, 'streak')
// 시험 3주 안 → 시험 모드 위젯이 맨 앞
const exam = { id: 'e', name: '기말', date: '2026-12-12', selected: true, blankDays: 0, scope: [], fitEnd: false }
const withExam: State = { ...base, exams: [exam] }
assert.equal(eligibleIntros(withExam, today, 5)[0].id, 'examPreset')
// 이미 시험 진도 위젯이 있으면 권하지 않는다
assert.ok(!eligibleIntros({ ...withExam, settings: { ...base.settings, widgets: [{ id: 'exam', size: 's1' }] } }, today, 0).some((x) => x.id === 'examPreset'))
// 틀린 수를 적었고 위젯이 없으면 다시 풀 문항
const wr: State = { ...base, recs: { t: { '2026-11-20': { done: 10, sec: 0, checked: false, wrong: 2 } } } }
assert.ok(eligibleIntros(wr, today, 0).some((x) => x.id === 'wrong'))
// 나중에 → 사흘 동안 안 뜨고, 그 뒤 다시
const later: State = { ...base, settings: { ...base.settings, intros: { streak: snoozeValue(today) } } }
assert.equal(introState(later, 'streak', today), 'later')
assert.equal(pickIntro(later, today, 3), null)
assert.equal(introState(later, 'streak', '2026-11-29'), 'new')
// 안 쓸래요 · 봤음은 다시 안 뜬다
const off: State = { ...base, settings: { ...base.settings, intros: { streak: 'off' } } }
assert.equal(pickIntro(off, '2027-01-01', 3), null)
console.log('intro ok')
