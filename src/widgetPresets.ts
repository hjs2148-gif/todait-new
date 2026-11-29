// 위젯 프리셋: 위젯 편집 맨 위에서 고르는 배치 네 가지. 고르기만 하고 자동으로 바꾸지는 않는다 (design/DECISIONS.md 13번).
import { addDays, diffDays } from './date.ts'
import type { State, WidgetSlot } from './model.ts'

/** 그날 공부한 초 (계획 기록 합. view.ts의 daySec과 같은 계산, 저장소를 불러오지 않으려고 따로 둠) */
const daySec = (s: State, date: string) => { let sec = 0; for (const id in s.recs) sec += s.recs[id][date]?.sec ?? 0; return sec }

export type PresetId = 'light' | 'usual' | 'exam' | 'restart'
export interface Preset { id: PresetId; name: string; desc: string; slots: WidgetSlot[] }

export const PRESETS: Preset[] = [
  { id: 'light', name: '가볍게', desc: '오늘 진행 하나와 바로 시작', slots: [{ id: 'progress', size: 's4' }, { id: 'quickStart', size: 's1' }, { id: 'left', size: 's1' }] },
  { id: 'usual', name: '평소', desc: '진행 · 최근 7일 · 연속 · 내일', slots: [{ id: 'progress', size: 's4' }, { id: 'week', size: 's1' }, { id: 'streak', size: 's1' }, { id: 'tomorrow', size: 's2' }] },
  { id: 'exam', name: '시험 모드', desc: '여유 · 시험 진도 · 다시 풀기 · 이해도', slots: [{ id: 'slack', size: 's2' }, { id: 'exam', size: 's1' }, { id: 'wrong', size: 's1' }, { id: 'progress', size: 's2' }, { id: 'umap', size: 's1' }, { id: 'left', size: 's1' }] },
  { id: 'restart', name: '다시 시작', desc: '숫자는 적게, 시작은 쉽게', slots: [{ id: 'streak', size: 's2' }, { id: 'quickStart', size: 's1' }, { id: 'memo', size: 's1' }] },
]

/** 지금 상황에 맞는 프리셋과 그 이유: 시험 3주 안 → 시험 모드, 최근 사흘 공부 없음 → 다시 시작, 그 밖엔 평소 */
export function recommendPreset(s: State, today: string): { id: PresetId; why: string } {
  const exam = s.exams.find((e) => e.selected && e.date >= today)
  const dday = exam ? diffDays(today, exam.date) : null
  const idle = [1, 2, 3].every((i) => daySec(s, addDays(today, -i)) < 60)
  const hasHistory = s.histories.length > 0
  if (dday !== null && dday <= 21) return { id: 'exam', why: `D-${dday}이라 추천해요` }
  if (hasHistory && idle) return { id: 'restart', why: '사흘 쉬었으니 가볍게 다시' }
  return { id: 'usual', why: '평소에 맞아요' }
}

/** 두 배치가 같은지 (순서·크기까지) */
export const sameLayout = (a: WidgetSlot[], b: WidgetSlot[]) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.size === b[i].size)
