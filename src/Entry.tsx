// 분량 입력 시트, 스톱워치를 끝낸 뒤 기록 시트.
import { EndRecall } from './ReviewTab.tsx'
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { fmtDur, todayISO } from './date.ts'
import { sumDone, type Grade } from './logic.ts'
import { actions, type State } from './store.ts'
import { hm } from './todayData.ts'
import { Sheet } from './ui.tsx'
import { colorOf, type Item } from './view.ts'
import { RetryAdd, useRetryDraft } from './RetryUI.tsx'

const GRADES: [Grade, string][] = [['high', '상'], ['mid', '중'], ['low', '하']]

/** −/+ 큰 숫자 */
export function Stepper({ value, unit, min, max, onChange, label }: { value: number; unit: string; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`${label} 빼기`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Icon name="minus" size={22} /></button>
      <span><b>{value}</b><small>{unit}</small></span>
      <button type="button" aria-label={`${label} 더하기`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Icon name="plus" size={22} /></button>
    </div>
  )
}

/** 쪽 칸 + 리본 (오늘 목표 범위가 14칸 이하일 때) */
export function Cells({ from, to, pos, color, onPick }: { from: number; to: number; pos: number; color: string; onPick: (n: number) => void }) {
  const n = to - from + 1
  const cells = Array.from({ length: n }, (_, i) => from + i)
  const rib = ((pos - from + 1) / n) * 100
  return (
    <div className="cells" role="group" aria-label={`오늘 쪽: ${pos >= from ? `${pos}쪽까지 함` : '아직 안 함'}`}>
      {cells.map((c) => (
        <button key={c} type="button" className={c <= pos ? 'on' : ''} style={c <= pos ? { background: color } : undefined} onClick={() => onPick(c === pos ? c - 1 : c)}>{c}</button>
      ))}
      {pos >= from && pos < to + 1 && <span className="rib" style={{ left: `${rib}%` }} aria-hidden="true" />}
    </div>
  )
}

/** 오늘 한 분량 입력. 목차 계획은 쪽 번호로, 그 밖에는 한 양으로 센다 */
/** 걸린 시간(분)을 '직접 넣음' 공부 시간으로. 오늘이면 지금 끝난 것으로, 지난 날이면 낮 12시에 시작한 것으로 */
export function addManualTime(taskId: string, date: string, mins: number, today = todayISO()) {
  if (!(mins > 0)) return
  const endedAt = date === today ? Date.now() : new Date(`${date.replace(/-/g, '/')} 12:00:00`).getTime() + mins * 60000
  actions.addHistory({ taskId, date, startedAt: endedAt - mins * 60000, endedAt, manual: true })
}

/** 걸린 시간 고르기: 15분·30분·1시간 또는 직접(분). 비워 두면 시간 없이 기록 */
function TimePick({ mins, onChange, need }: { mins: number | null; onChange: (m: number | null) => void; need?: boolean }) {
  const [own, setOwn] = useState(false)
  return (
    <div className="entry-time">
      <div className="entry-q">걸린 시간{need ? '' : <small> (선택)</small>}</div>
      <div className="chips">
        {[15, 30, 60].map((m) => <button key={m} type="button" className={!own && mins === m ? 'on' : ''} aria-pressed={!own && mins === m} onClick={() => { setOwn(false); onChange(mins === m && !own ? null : m) }}>{m === 60 ? '1시간' : `${m}분`}</button>)}
        <button type="button" className={own ? 'on' : ''} aria-pressed={own} onClick={() => { setOwn(!own); if (own) onChange(null) }}>직접</button>
        {own && <label className="own-min"><input className="mini" type="number" inputMode="numeric" min={1} max={600} autoFocus value={mins ?? ''} onChange={(e) => { const n = Math.floor(Number(e.target.value)); onChange(n > 0 ? Math.min(n, 600) : null) }} aria-label="걸린 시간(분)" />분</label>}
      </div>
    </div>
  )
}

/** 고를 수 있는 계획이 여럿이면 이름 옆에 '바꾸기' */
function PickTask({ s, items, cur, onPick }: { s: State; items: Item[]; cur: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  if (items.length < 2) return null
  return (
    <div className="pick-task">
      <button type="button" className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>계획 바꾸기</button>
      {open && <div className="pick-list" role="listbox" aria-label="계획">
        {items.map((i) => <button key={i.task.id} type="button" role="option" aria-selected={i.task.id === cur} className={i.task.id === cur ? 'on' : ''} onClick={() => { onPick(i.task.id); setOpen(false) }}><i className="dot" style={{ background: colorOf(s, i.task) }} /><span className="ell">{i.task.name}</span></button>)}
      </div>}
    </div>
  )
}

export function EntrySheet({ s, item, date, onClose, onFinish, pick, onPick }: { s: State; item: Item; date: string; onClose: () => void; onFinish?: (taskId: string, chapterId: string) => void; pick?: Item[]; onPick?: (id: string) => void }) {
  const { task, expect } = item
  const recs = s.recs[task.id] ?? {}
  const before = sumDone(recs, date)
  const alreadyToday = item.rec?.done ?? 0
  const room = task.type === 'amount' ? Math.max(task.amount - before, 0) : Infinity
  const hasPos = task.type === 'amount' && task.startPoint !== null
  const base = hasPos ? task.startPoint! - 1 + before : 0 // 오늘 시작 직전 위치
  const [done, setDone] = useState(alreadyToday)
  const [note, setNote] = useState(item.rec?.note ?? '')
  const [right, setRight] = useState(item.rec?.right ?? 0)
  const [wrong, setWrong] = useState(item.rec?.wrong ?? 0)
  const [mins, setMins] = useState<number | null>(null)
  const isTime = task.type === 'time'
  const rd = useRetryDraft(s, task, date)
  const v = Math.min(done, room)
  const pos = base + v
  const color = colorOf(s, task)
  const unit = task.unit || '분량'
  const isWork = task.bookMode === 'workbook'

  // 이 입력으로 끝나는 단원
  const finishing = hasPos ? task.chapters?.find((c) => c.to <= pos && c.to > base && !c.doneDate) : undefined
  const chapterEnd = hasPos ? task.chapters?.find((c) => c.to > base)?.to : undefined
  const goalTo = hasPos ? base + expect : expect
  const set = (n: number) => setDone(Math.max(0, Math.min(room, hasPos ? n - base : n)))
  const startFrom = hasPos ? base + 1 : 1
  const showCells = hasPos && expect > 0 && expect <= 14

  const save = () => {
    if (!isTime) actions.setDone(task.id, date, v)
    if (mins) addManualTime(task.id, date, mins)
    rd.save()
    // 이미 적어 둔 메모는 비워 둬도 지우지 않는다 (스톱워치 기록 시트와 같은 규칙)
    if (note.trim() || !item.rec?.note) actions.setNote(task.id, date, note.trim())
    if (isWork) actions.setScore(task.id, date, right, wrong)
    onClose()
    if (finishing) onFinish?.(task.id, finishing.id)
  }
  const curChapter = task.chapters?.find((c) => c.to > base)
  const chapterNo = curChapter ? task.chapters!.indexOf(curChapter) + 1 : 0

  return (
    <Sheet title={task.name} dot={color} label={`${task.name} ${pick ? '한 것 기록하기' : '분량 입력'}`} onClose={onClose}>
      {pick && onPick && <PickTask s={s} items={pick} cur={task.id} onPick={onPick} />}
      {isTime ? (<>
        <div className="entry-sub">오늘 목표 {hm(expect)} · 지금까지 {hm(item.rec?.sec ?? 0)}</div>
        <TimePick mins={mins} onChange={setMins} need />
        <RetryAdd d={rd} date={date} />
        <div className="entry-rows"><label className="note"><Icon name="pencil" size={18} /><input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="헷갈린 것이나 다음에 할 것 한 줄" aria-label="메모" /></label></div>
        <button className="primary" disabled={!mins} onClick={save}>기록하기</button>
      </>) : (<>
      <div className="entry-sub">{curChapter ? `${chapterNo}단원 ${curChapter.name} · ` : ''}오늘 {hasPos ? `${startFrom}~${goalTo}${task.unit}` : `${expect}${unit}`}</div>
      <div className="entry-q">어디까지 했나요?</div>
      <Stepper label={hasPos ? '쪽' : unit} value={hasPos ? pos : v} unit={task.unit || unit} min={hasPos ? base : 0} max={hasPos ? base + room : room} onChange={(n) => set(n)} />
      <p className="entry-left">오늘 <b>{v}</b> / {expect}{unit} · {v >= expect ? '목표를 채웠어요' : <b className="behind">{expect - v}{unit} 남음</b>}</p>
      {showCells && <Cells from={startFrom} to={goalTo} pos={pos} color={color} onPick={set} />}
      <div className="chips">
        <button type="button" onClick={() => set(hasPos ? goalTo : expect)}>{hasPos ? `${goalTo}${task.unit}까지 · 오늘 목표` : '오늘 목표만큼'}</button>
        {chapterEnd !== undefined && chapterEnd > goalTo && <button type="button" onClick={() => set(chapterEnd)}>{chapterEnd}{task.unit} · {curChapter?.name} 끝</button>}
      </div>
      <TimePick mins={mins} onChange={setMins} />
      {(item.rec?.sec ?? 0) > 0 && <p className="entry-left sm">이 날 공부 시간 {hm(item.rec?.sec ?? 0)}{mins ? ` → ${hm((item.rec?.sec ?? 0) + mins * 60)}` : ''}</p>}
      <div className="entry-rows">
        {isWork && (
          <div><span>맞은 · 틀린 수</span>
            <input aria-label="맞은 수" className="mini" type="number" inputMode="numeric" min={0} value={right} onChange={(e) => setRight(Math.max(0, Number(e.target.value) || 0))} />
            <input aria-label="틀린 수" className="mini" type="number" inputMode="numeric" min={0} value={wrong} onChange={(e) => setWrong(Math.max(0, Number(e.target.value) || 0))} />
          </div>
        )}
        {curChapter && <div><span>{chapterNo}단원 이해도</span><small>단원을 끝내면</small><span className="grades off" aria-hidden="true"><i>상</i><i>중</i><i>하</i></span></div>}
        <label className="note"><Icon name="pencil" size={18} /><input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="헷갈린 것이나 다음에 할 것 한 줄" aria-label="메모" /></label>
      </div>
      <RetryAdd d={rd} date={date} wrong={isWork && wrong > (item.rec?.wrong ?? 0) ? wrong - (item.rec?.wrong ?? 0) : undefined} />
      <button className="primary" onClick={save}>{pick ? '기록하기' : '저장'}</button>
      </>)}
    </Sheet>
  )
}

/** 스톱워치를 끝낸 뒤: 얼마나 했는지, 어디까지 했는지 기록 */
export function EndSheet({ s, rec, tasks, onClose }: { s: State; rec: { id: string; taskId: string; date: string; sec: number }; tasks: Item[]; onClose: () => void }) {
  const [taskId, setTaskId] = useState(rec.taskId)
  const [pickTask, setPickTask] = useState(false)
  const item = tasks.find((i) => i.task.id === taskId)
  const task = item?.task
  const counts = !!task && (task.type === 'amount' || task.type === 'daily')
  const before = task ? sumDone(s.recs[task.id] ?? {}, rec.date) : 0
  const [done, setDone] = useState(item?.rec?.done ?? 0)
  // 이미 적어 둔 메모가 있으면 그대로 보여 주고, 비워 두면 지우지 않는다
  const [note, setNote] = useState(item?.rec?.note ?? '')
  const room = task && task.type === 'amount' ? Math.max(task.amount - before, 0) : Infinity
  const hasPos = !!task && task.type === 'amount' && task.startPoint !== null
  const base = hasPos ? task!.startPoint! - 1 + before : 0
  const v = Math.min(done, room)

  // 다시 볼 것: 고른 계획이 바뀌어도 저장할 때의 계획으로 남긴다 (계획을 못 찾으면 스톱워치 계획)
  const rd = useRetryDraft(s, task, rec.date)
  const finish = (withAmount: boolean) => {
    if (taskId !== rec.taskId) actions.reassignHistory(rec.id, taskId, rec.sec)
    rd.save()
    if (withAmount && task) {
      if (counts) actions.setDone(task.id, rec.date, v)
      const prevNote = s.recs[task.id]?.[rec.date]?.note ?? ''
      if (note.trim() !== prevNote.trim() && (note.trim() !== '' || prevNote === '')) actions.setNote(task.id, rec.date, note.trim())
    }
    onClose()
  }
  // 이번 기록의 시작·끝 시각과 멈춘 시간
  const h = s.histories.find((x) => x.id === rec.id)
  const clock = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
  const pausedMin = h ? Math.max(Math.round(((h.endedAt - h.startedAt) / 1000 - rec.sec) / 60), 0) : 0
  const dayAfter = Object.values(s.recs).reduce((a, r) => a + (r[rec.date]?.sec ?? 0), 0)
  const n10 = Math.max(Math.ceil(rec.sec / 600), 1)
  const color = task ? colorOf(s, task) : 'var(--ink)'
  const doneBefore = item?.rec?.done ?? 0
  const startAt = hasPos ? base + doneBefore + 1 : null
  const goalTo = hasPos && item ? base + item.expect : 0
  const showCells = hasPos && !!item && item.expect > 0 && item.expect <= 14
  return (
    <Sheet title={`${fmtDur(rec.sec)} 공부했어요`} lead={<span className="end-ok"><Icon name="check" size={22} stroke={3} /></span>} sub={h ? `${clock(h.startedAt)} ~ ${clock(h.endedAt)} · 멈춘 시간 ${pausedMin}분` : undefined} onClose={() => finish(false)}>
      <div className="end10" role="img" aria-label={`10분 칸 ${n10}개`}>
        {Array.from({ length: Math.min(n10 + 1, 12) }, (_, i) => <span key={i}><span style={{ width: `${Math.max(0, Math.min(1, rec.sec / 600 - i)) * 100}%`, background: color }} /></span>)}
      </div>
      <div className="tc-meta small"><span>10분 칸</span><span>오늘 전체 {hm(dayAfter - rec.sec)} → <b>{hm(dayAfter)}</b></span></div>
      <section className="end-card">
        <div className="end-plan">
          <i className="dot" style={{ background: color }} />
          <b className="ell">{task?.name ?? '—'}</b>
          {startAt !== null && <small className="nowrap">· 시작 {startAt}{task!.unit}</small>}
          <button type="button" className="linkish" onClick={() => setPickTask(!pickTask)}>계획 바꾸기<Icon name="right" size={14} /></button>
        </div>
        {pickTask && (
          <div className="pick">{tasks.filter((i) => i.task.kind !== 'todo').map((i) => (
            <button key={i.task.id} type="button" aria-pressed={i.task.id === taskId} className={i.task.id === taskId ? 'on' : ''} onClick={() => { setTaskId(i.task.id); setDone(i.rec?.done ?? 0); setNote(i.rec?.note ?? ''); setPickTask(false) }}>{i.task.name}</button>
          ))}</div>
        )}
        {task && counts && (
          <>
            <div className="end-q">
              <span>{hasPos ? '어디까지 했나요?' : '얼마나 했나요?'}</span>
              <span className="stepper sm">
                <button type="button" aria-label="빼기" disabled={v <= 0} onClick={() => setDone(Math.max(0, v - 1))}><Icon name="minus" size={18} /></button>
                <label className="step-in"><input type="number" inputMode="numeric" min={hasPos ? base : 0} max={hasPos ? base + room : room === Infinity ? undefined : room}
                  value={hasPos ? base + v : v} aria-label={hasPos ? `어디까지 (${task.unit})` : `얼마나 (${task.unit})`}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { const n = Number(e.target.value); if (!Number.isFinite(n)) return; setDone(Math.max(0, Math.min(room, Math.round(hasPos ? n - base : n)))) }} /><small>{task.unit}</small></label>
                <button type="button" aria-label="더하기" disabled={v >= room} onClick={() => setDone(Math.min(room, v + 1))}><Icon name="plus" size={18} /></button>
              </span>
            </div>
            {item!.expect > 0 && v !== Math.min(item!.expect, room) && <button type="button" className="chip goalfill" onClick={() => setDone(Math.min(item!.expect, room))}>오늘 목표만큼 ({hasPos ? `${goalTo}${task.unit}까지` : `${item!.expect}${task.unit}`})</button>}
            {showCells && <Cells from={base + 1} to={goalTo} pos={base + v} color={color} onPick={(n) => setDone(Math.max(0, n - base))} />}
            <p className="end-sum">이번에 <b>{Math.max(v - doneBefore, 0)}{task.unit}</b> · 오늘 {v} / {item!.expect}{task.unit}{item!.expect > v ? ` · ${item!.expect - v}${task.unit} 남음` : ''}</p>
          </>
        )}
      </section>
      <div className="entry-rows"><label className="note"><Icon name="pencil" size={18} /><input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="한 줄 메모 (선택)" aria-label="메모" /></label></div>
      {task && <RetryAdd d={rd} date={rec.date} />}
      {rec.date === todayISO() && <EndRecall s={s} today={rec.date} />}
      <div className="two">
        <button type="button" className="ghost" onClick={() => finish(false)}>시간만 저장</button>
        <button type="button" className="primary" onClick={() => finish(true)}>저장</button>
      </div>
    </Sheet>
  )
}
