// 실전 연습 화면 (17번): 한 회 끝낸 뒤 복기 시트, 첨삭과 나중에 비교하기, 통계 카드
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { addDays, todayISO } from './date.ts'
import type { Task } from './logic.ts'
import { FINISHES, FINISH_WORD, overSec, practiceStats, type Finish, type PracticeLog } from './practice.ts'
import { WHY_WORD, WHYS, type RetryWhy } from './retry.ts'
import { addManualTime } from './Entry.tsx'
import { RetryAdd, useRetryDraft } from './RetryUI.tsx'
import { actions, type State } from './store.ts'
import { Num, Sheet } from './ui.tsx'
import { colorOf } from './view.ts'

const md = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}.${Number(d)}` }
const minText = (sec: number) => `${Math.round(sec / 60)}분`

/** 한 회 끝낸 뒤(또는 앱 밖에서 한 회를 직접 기록할 때) 결과 남기기. sec가 null이면 직접 기록: 걸린 시간을 받아 공부 시간에도 더한다 */
export function PracticeEnd({ s, task, date, sec, onClose }: { s: State; task: Task; date: string; sec: number | null; onClose: () => void }) {
  const p = task.practice
  const essay = p?.result === 'essay'
  const [mins, setMins] = useState<number | null>(sec === null ? p?.min ?? null : null)
  const [finish, setFinish] = useState<Finish | null>(null)
  const [score, setScore] = useState<number | null>(null)
  const [right, setRight] = useState<number | null>(null)
  const [total, setTotal] = useState<number | null>(p?.items ?? null)
  const [whys, setWhys] = useState<RetryWhy[]>([])
  const [later, setLater] = useState(false)
  const [note, setNote] = useState('')
  const rd = useRetryDraft(s, task, date)
  const used = sec ?? (mins ?? 0) * 60
  const limit = p?.min ?? 0
  const over = overSec({ sec: used, limit })
  const wrong = right !== null && total !== null && total > right ? total - right : 0
  const save = () => {
    if (!finish) return
    if (sec === null && mins) addManualTime(task.id, date, mins)
    actions.addPractice({
      taskId: task.id, date, sec: used, limit, finish,
      ...(score !== null ? { score } : {}), ...(right !== null ? { right } : {}), ...(total !== null ? { total } : {}),
      ...(essay ? (later ? { compare: true } : { whys }) : {}), ...(note.trim() ? { note: note.trim() } : {}),
    })
    rd.save()
    onClose()
  }
  const toggleWhy = (w: RetryWhy) => setWhys(whys.includes(w) ? whys.filter((x) => x !== w) : [...whys, w])
  return (
    <Sheet title={task.name} dot={colorOf(s, task)} sub={sec === null ? '한 회 직접 기록' : `${minText(sec)} · 제한 ${limit}분${over ? ` · ${minText(over)} 초과` : ''}`} label={`${task.name} 실전 연습 기록`} onClose={onClose}>
      {sec === null && (
        <div className="pr-row"><span>걸린 시간</span><span className="two-in"><Num value={mins} onChange={setMins} min={1} /><small>분 · 제한 {limit}분</small></span></div>
      )}
      {!essay && (
        <div className="pr-score">
          <label><small>점수 (선택)</small><Num value={score} onChange={setScore} min={0} placeholder="—" /></label>
          <label><small>맞은 수</small><span className="two-in"><Num value={right} onChange={setRight} min={0} placeholder="—" /><small>/</small><Num value={total} onChange={setTotal} min={1} placeholder="30" /></span></label>
        </div>
      )}
      <div className="entry-q left">{essay ? '제한 시간 안에 완성했나요?' : '시간 안에 다 풀었나요?'}</div>
      <div className="pr-seg" role="radiogroup" aria-label="시간 안에">
        {FINISHES[essay ? 'essay' : 'score'].map((f) => <button key={f} type="button" role="radio" aria-checked={finish === f} className={finish === f ? 'on' : ''} onClick={() => setFinish(f)}>{FINISH_WORD[f]}</button>)}
      </div>
      {essay && (
        <div className="pr-cmp">
          <div className="rt-h"><b>해설·첨삭과 비교하면</b><button type="button" className={`chip${later ? ' dark' : ''}`} aria-pressed={later} onClick={() => setLater(!later)}>나중에 비교하기</button></div>
          {later ? <small className="mu">다음에 앱을 열면 '비교할 답안'으로 한 번 알려 드려요.</small> : (
            <div className="rt-why" role="group" aria-label="빠진 것">
              {WHYS.essay.map((w) => <button type="button" key={w} aria-pressed={whys.includes(w)} className={whys.includes(w) ? 'on' : ''} onClick={() => toggleWhy(w)}>{WHY_WORD[w]}</button>)}
            </div>
          )}
        </div>
      )}
      <RetryAdd d={rd} date={date} wrong={essay ? undefined : wrong || undefined} />
      <div className="entry-rows"><label className="note"><Icon name="pencil" size={18} /><input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder={essay ? '한 줄 복기: 목차에서 15분 씀' : '한 줄 복기: 21번에서 12분 씀'} aria-label="한 줄 복기" /></label></div>
      <button className="primary" disabled={!finish || (sec === null && !mins)} onClick={save}>기록하기</button>
      {!finish && <small className="mu pr-need">시간 안에 끝냈는지 하나를 골라 주세요</small>}
    </Sheet>
  )
}

/** 첨삭·해설을 나중에 비교하기로 한 답안: 오늘 탭에 한 줄 */
export function CompareLine({ s }: { s: State }) {
  const [open, setOpen] = useState<string | null>(null)
  const list = s.practices.filter((l) => l.compare && s.tasks.some((t) => t.id === l.taskId))
  if (!list.length) return null
  const first = list[0]
  const t = s.tasks.find((x) => x.id === first.taskId)!
  const sel = list.find((l) => l.id === open)
  return (
    <>
      <button className="tcard rv-line" onClick={() => setOpen(first.id)}>
        <span className="rv-ic rt-ic"><Icon name="pencil" size={16} /></span>
        <span className="grow"><b className="blk">비교할 답안 {list.length}편</b><small className="blk ell">{t.name} · {md(first.date)} · 해설·첨삭과 맞춰 보기</small></span>
        <Icon name="right" size={16} />
      </button>
      {sel && <CompareSheet s={s} log={sel} onClose={() => setOpen(null)} />}
    </>
  )
}

function CompareSheet({ s, log, onClose }: { s: State; log: PracticeLog; onClose: () => void }) {
  const task = s.tasks.find((t) => t.id === log.taskId)!
  const today = todayISO()
  const [whys, setWhys] = useState<RetryWhy[]>([])
  const rd = useRetryDraft(s, task, today)
  const toggle = (w: RetryWhy) => setWhys(whys.includes(w) ? whys.filter((x) => x !== w) : [...whys, w])
  return (
    <Sheet title={`${task.name} · ${md(log.date)}`} dot={colorOf(s, task)} sub={`${FINISH_WORD[log.finish]}${log.note ? ` · ${log.note}` : ''}`} onClose={onClose}>
      <p className="hint">해설이나 첨삭을 옆에 두고, 내 답안에서 빠진 것을 골라요. 다시 쓸 사례는 아래에 남기면 사흘 뒤 다시 나와요.</p>
      <div className="rt-why" role="group" aria-label="빠진 것">
        {WHYS.essay.map((w) => <button type="button" key={w} aria-pressed={whys.includes(w)} className={whys.includes(w) ? 'on' : ''} onClick={() => toggle(w)}>{WHY_WORD[w]}</button>)}
      </div>
      <RetryAdd d={rd} date={today} />
      <button className="primary" onClick={() => { actions.patchPractice(log.id, { compare: false, whys }); rd.save(); onClose() }}>비교 끝</button>
      <button className="ghost wide" onClick={onClose}>다음에</button>
    </Sheet>
  )
}

/** 통계 탭 '실전' 카드: 실전 연습 계획마다 최근 30일 */
export function PracticeStatsCards({ s, today }: { s: State; today: string }) {
  const plans = s.tasks.filter((t) => t.kind === 'practice' && !t.archived)
  const from = addDays(today, -29)
  const rows = plans.map((t) => ({ t, st: practiceStats(t, s.practices, today, from) })).filter((r) => r.st.n > 0)
  if (!rows.length) return null
  return (
    <>
      <div className="sec-h"><h2>실전 연습</h2><small>최근 30일</small></div>
      {rows.map(({ t, st }) => {
        const essay = t.practice?.result === 'essay'
        const sc = st.scores
        const lo = Math.min(...sc.map((x) => x.score)), hi = Math.max(...sc.map((x) => x.score))
        const y = (v: number) => 46 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * 32
        const x = (i: number) => (sc.length === 1 ? 150 : 24 + (i * 252) / (sc.length - 1))
        return (
          <section key={t.id} className="tcard pr-stat" aria-label={`${t.name} 실전 연습`}>
            <div className="tc-meta"><span className="ell"><i className="dot" style={{ background: colorOf(s, t) }} /> <b>{t.name}</b></span><span>{st.n}{essay ? '편' : '회'}</span></div>
            {sc.length >= 2 && (
              <svg className="pr-spark" viewBox="0 0 300 64" role="img" aria-label={`점수 ${sc.map((v) => v.score).join(', ')}`}>
                <polyline points={sc.map((v, i) => `${x(i)},${y(v.score)}`).join(' ')} fill="none" stroke={colorOf(s, t)} strokeWidth="2.5" strokeLinejoin="round" />
                {sc.map((v, i) => <g key={v.date + i}><circle cx={x(i)} cy={y(v.score)} r={i === sc.length - 1 ? 4.5 : 3} fill={colorOf(s, t)} /><text x={x(i)} y={y(v.score) + 16} textAnchor="middle" className={i === sc.length - 1 ? 'on' : ''}>{v.score}</text></g>)}
              </svg>
            )}
            <div className="rt-two">
              <div><b>{st.inTime}<small> / {st.n}</small></b><small>{essay ? '제한 시간 안에 완성' : '시간 안에 다 풂'}</small></div>
              <div>{st.topWhy ? <><b className="pr-w">{WHY_WORD[st.topWhy[0]]} {st.topWhy[1]}</b><small>가장 많은 이유</small></> : sc.length ? <><b>{sc[sc.length - 1].score}</b><small>최근 점수</small></> : <><b>{st.n - st.inTime}</b><small>시간 안에 못 끝냄</small></>}</div>
            </div>
            {st.tip && <p className="pr-tip"><b>다음에 바꿔 볼 것</b>{st.tip}</p>}
            {st.n < 3 && <small className="mu">3{essay ? '편' : '회'}부터 바꿔 볼 것을 하나 제안해요</small>}
          </section>
        )
      })}
    </>
  )
}

