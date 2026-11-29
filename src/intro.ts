// 기능 소개: 기능은 숨기지 않고, 쓸 때가 된 기능을 오늘 탭에 한 번씩 소개한다 (design/DECISIONS.md 13번).
// 여기는 '언제 무엇을' 고르는 규칙만. 화면은 Coach.tsx의 IntroCard.
import { addDays, diffDays } from './date.ts'
import type { State, WidgetSlot } from './model.ts'
import { PRESETS, sameLayout } from './widgetPresets.ts'

export type IntroId = 'examPreset' | 'recall' | 'wrong' | 'exam' | 'catchup' | 'streak' | 'widgets'
/** 소개 카드 내용. act는 화면에서 이어 붙인다 */
export interface Intro { id: IntroId; head: string; body: string; act: string; name: string }

/** 기록이 있는 날 수 (공부 시간이나 분량이 있는 날) */
export const usedDays = (s: State) => {
  const days = new Set<string>()
  for (const id in s.recs) for (const d in s.recs[id]) { const r = s.recs[id][d]; if (r.sec > 0 || r.done > 0 || r.checked) days.add(d) }
  return days.size
}
const firstRecDay = (s: State) => { let f: string | null = null; for (const id in s.recs) for (const d in s.recs[id]) if (!f || d < f) f = d; return f }
const hasWidget = (w: WidgetSlot[], id: string) => w.some((x) => x.id === id || x.items?.includes(id as never))

/** 지난 날 목표를 못 채운 날이 있었는지 (분량 계획) */
const hadMissed = (s: State) => Object.values(s.recs).some((r) => Object.values(r).some((x) => (x.expect ?? 0) > x.done))

/** 상태: 아직 안 본 것 · 껐음 · 봤음 · '나중에'로 미룬 날까지 */
export const introState = (s: State, id: IntroId, today: string): 'new' | 'off' | 'done' | 'later' => {
  const v = s.settings.intros?.[id]
  if (!v) return 'new'
  if (v === 'off' || v === 'done') return v
  return v > today ? 'later' : 'new'
}
/** 미루기: 사흘 뒤 다시 */
export const snoozeValue = (today: string) => addDays(today, 3)

/** 지금 소개할 만한 기능들 (앞이 먼저). streak은 연속 공부 일수 */
export function eligibleIntros(s: State, today: string, streak: number): Intro[] {
  const out: Intro[] = []
  const exam = s.exams.find((e) => e.selected && e.date >= today)
  const dday = exam ? diffDays(today, exam.date) : null
  const examPreset = PRESETS.find((p) => p.id === 'exam')!
  if (dday !== null && dday <= 21 && !sameLayout(s.settings.widgets, examPreset.slots) && !hasWidget(s.settings.widgets, 'exam'))
    out.push({ id: 'examPreset', name: '시험 모드 위젯', head: `시험 ${dday}일 전이에요. 위젯을 시험 모드로 바꿀까요?`, body: '시험까지 여유, 시험 진도, 다시 풀 문항이 위로 와요. 지금 배치는 \'내 배치\'로 남아요.', act: '바꾸기' })
  const done = s.tasks.flatMap((t) => (t.chapters ?? []).filter((c) => c.doneDate).map((c) => ({ c, t }))).sort((a, b) => (b.c.doneDate ?? '').localeCompare(a.c.doneDate ?? ''))[0]
  if (done && s.settings.reviewOn)
    out.push({ id: 'recall', name: '떠올리기 복습', head: '단원을 끝내면 떠올리기 복습이 생겨요', body: `'${done.c.name}'을 끝냈어요. 사흘 뒤, 일주일 뒤에 5분씩 떠올려 보면 시험 때 덜 잊어요.`, act: '복습 보기' })
  const hasWrong = Object.values(s.recs).some((r) => Object.values(r).some((x) => (x.wrong ?? 0) > 0))
  if (hasWrong && !hasWidget(s.settings.widgets, 'wrong'))
    out.push({ id: 'wrong', name: '다시 풀 문항', head: '틀린 문항을 모아서 다시 풀 수 있어요', body: '문제집에 적은 틀린 수를 단원별로 모아 보여 줘요. 오늘 탭에 위젯으로 더할까요?', act: '위젯 더하기' })
  const first = firstRecDay(s)
  if (!s.exams.length && s.tasks.length > 0 && first && diffDays(first, today) >= 3)
    out.push({ id: 'exam', name: '시험까지 여유', head: '시험 날짜를 넣으면 여유를 계산해 줘요', body: '계획마다 시험 전에 끝나는지, 며칠 여유가 있는지 알려 줘요.', act: '시험 넣기' })
  // 실제로 밀린 적이 있을 때만 (catchupSeenOn은 밀린 게 없는 날에도 기록되므로 함께 보지 않는다)
  if (!s.settings.autoSpread && s.tasks.some((t) => t.type === 'amount') && hadMissed(s))
    out.push({ id: 'catchup', name: '밀린 분량 나누기', head: '밀린 분량을 매번 묻지 않고 나눌 수 있어요', body: '못 한 분량이 생기면 남은 날에 알아서 조금씩 더해요. 더보기 → 밀린 분량 알아서 나누기에서 언제든 끌 수 있어요.', act: '알아서 나누기' })
  if (streak >= 3)
    out.push({ id: 'streak', name: '연속 공부 기준', head: `${streak}일째 이어지고 있어요`, body: `바쁜 날엔 ${Math.round(s.settings.streakMinSec / 60)}분만 해도 연속이 끊기지 않아요. 기준은 더보기에서 바꿔요.`, act: '알겠어요' })
  if (usedDays(s) >= 7 && s.settings.widgets.length <= 2 && !s.settings.myWidgets)
    out.push({ id: 'widgets', name: '위젯 배치', head: '오늘 탭 위젯을 골라 보세요', body: '가볍게, 평소, 시험 모드, 다시 시작 중에서 고르고 원하는 대로 고칠 수 있어요.', act: '위젯 편집' })
  return out
}

/** 오늘 띄울 소개 하나 (안 본 것 중 첫째) */
export const pickIntro = (s: State, today: string, streak: number) => eligibleIntros(s, today, streak).find((x) => introState(s, x.id, today) === 'new') ?? null

/** 코치 화면 '아직 안 써 본 기능': 전체 목록과 써 봤는지 */
export const ALL_FEATURES: { id: IntroId | 'focus' | 'rest' | 'demo'; name: string; desc: string }[] = [
  { id: 'wrong', name: '다시 풀 문항', desc: '문제집에 틀린 수를 적으면 단원별로 모아 다시 풀어요.' },
  { id: 'recall', name: '떠올리기 복습', desc: '끝낸 단원을 사흘·일주일 간격으로 5분씩 떠올려요. 진도 탭 복습 칸.' },
  { id: 'exam', name: '시험까지 여유', desc: '시험 날짜를 넣으면 계획마다 며칠 여유가 있는지 보여요.' },
  { id: 'focus', name: '집중 화면', desc: '스톱워치를 켜고 화면을 눕히면 큰 시계만 남아요.' },
  { id: 'rest', name: '쉬는 날', desc: '더보기 → 쉬는 날. 그날 분량을 남은 날에 나누거나 내일로 옮겨요.' },
  { id: 'demo', name: '체험 모드', desc: '더보기 → 체험 모드. 내 기록과 따로, 여러 상황을 미리 볼 수 있어요.' },
]
