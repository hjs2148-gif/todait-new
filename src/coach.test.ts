import assert from 'node:assert/strict'
import { coachRecs, phaseOf, shouldAsk, type CoachFacts } from './coach.ts'

assert.equal(phaseOf(null, null), 'usual')
assert.equal(phaseOf(16, null), 'w3')
assert.equal(phaseOf(5, null), 'w1')
assert.equal(phaseOf(null, 3), 'after')
assert.equal(phaseOf(40, 30), 'usual')
// 어제가 평소의 절반 미만이거나 이틀 넘게 쉬면 묻는다
assert.ok(shouldAsk(1000, 5400, 0))
assert.ok(!shouldAsk(4000, 5400, 0))
assert.ok(shouldAsk(0, 0, 2))

const f: CoachFacts = {
  energy: null, streak: 41, doneToday: false, minMin: 10, hasExam: true, dday: 16, tomorrow: null,
  todos: [{ taskId: 'a', name: '정석', left: '5쪽', remainSec: 1500, behind: 3 }, { taskId: 'b', name: '단어', left: '10분', remainSec: 600, behind: 0 }],
  catchup: { n: 3, first: '국어 비문학' }, review: { n: 2, min: 24 }, preset: { id: 'exam', name: '시험 모드', why: 'D-16이라 추천해요' },
}
// 보통: 밀린 것부터 시작, 밀린 분량 나누기, 복습 순
assert.deepEqual(coachRecs(f).map((r) => r.kind), ['start', 'catchup', 'review'])
assert.equal(coachRecs(f)[0].head, '정석부터 25분')
// 힘이 바닥이면 가장 짧은 것 10분 + 연속 문구, 복습은 한 단원만
const low = coachRecs({ ...f, energy: 1, catchup: null, preset: null })
assert.equal(low[0].head, '단어 10분만')
assert.equal(low[0].sub, '10분이면 연속 42일째예요')
assert.deepEqual(low.map((r) => r.kind), ['start', 'review'])
assert.equal(low[1].head, '복습은 1단원만')
// 다 했고 힘이 넘치면 내일 것 당기기
const hi = coachRecs({ ...f, energy: 5, todos: [], tomorrow: { taskId: 'c', name: '쎈' }, catchup: null, review: null, preset: null })
assert.equal(hi[0].head, '내일 쎈 미리 20분')
// 시험이 없으면 시험 넣기를 권한다
assert.ok(coachRecs({ ...f, hasExam: false, catchup: null, review: null, preset: null }).some((r) => r.kind === 'exam'))
// 세 개를 넘지 않는다
assert.ok(coachRecs({ ...f, hasExam: false }).length <= 3)
console.log('coach ok')
