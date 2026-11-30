// 쉬는 날로 정하기 전에: 어느 날 무엇이 얼마나 늘어나는지 미리 보여 준다 (15번 '조정 결과를 믿을 수 있게')
import { addDays, dow, DOW_KO } from './date.ts'
import { restDayState, type RestWay, type State } from './store.ts'
import { colorOf, itemsOn } from './view.ts'

const md = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}.${Number(d)}` }

/** 쉬는 날 전후로 분량이 바뀌는 계획과 날 (앞으로 2주 안, 계획마다 바뀐 날 3개까지) */
export function restChanges(s: State, date: string, way: RestWay, today: string) {
  const after = restDayState(s, date, way)
  const out: { id: string; name: string; unit: string; color: string; days: { d: string; from: number; to: number }[]; more: number }[] = []
  const days = Array.from({ length: 15 }, (_, i) => addDays(date, i))
  for (const t of s.tasks) {
    if (t.type !== 'amount' || t.archived || t.completed) continue
    const ch: { d: string; from: number; to: number }[] = []
    for (const d of days) {
      const a = itemsOn(s, d, today).active.find((i) => i.task.id === t.id)?.expect ?? 0
      const b = itemsOn(after, d, today).active.find((i) => i.task.id === t.id)?.expect ?? 0
      if (a !== b && d !== date) ch.push({ d, from: a, to: b })
    }
    if (ch.length) out.push({ id: t.id, name: t.name, unit: t.unit, color: colorOf(s, t), days: ch.slice(0, 3), more: Math.max(0, ch.length - 3) })
  }
  return out
}

export function RestPreview({ s, date, way, today }: { s: State; date: string; way: RestWay; today: string }) {
  const list = restChanges(s, date, way, today)
  if (!list.length) return <p className="hint">이 날은 옮길 분량이 없어요.</p>
  return (
    <div className="rest-pv" aria-label="옮겨지는 분량">
      {list.map((x) => (
        <div key={x.id} className="rest-pv-r">
          <span className="ell"><i className="dot" style={{ background: x.color }} /> {x.name}</span>
          <small>{x.days.map((c) => `${md(c.d)}(${DOW_KO[dow(c.d)]}) ${c.from} → ${c.to}${x.unit}`).join(' · ')}{x.more ? ` 외 ${x.more}일` : ''}</small>
        </div>
      ))}
      <small className="mu">취소하면 원래 분량으로 돌아가요.</small>
    </div>
  )
}
