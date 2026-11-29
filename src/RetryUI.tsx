// 다시 풀기 화면 (16번): 기록 시트의 '다시 볼 것' 칸, 진도 탭 복습 칸의 '다시 풀기', 한 개씩 풀어 보기
import { useState } from 'react'
import { Icon } from './Icon.tsx'
import { addDays, DOW_KO, dow } from './date.ts'
import type { Task } from './logic.ts'
import { reviewCap, reviewExam, todayReviews, type DueRetry } from './progress.ts'
import { chapterOfRetry, firstGap, kindOf, nextRetry, RES_WORD, retryGapAfter, retryLadder, retryStats, whereText, WHY_WORD, WHYS, type Retry, type RetryRes, type RetryWhy } from './retry.ts'
import { actions, type State } from './store.ts'
import { Sheet } from './ui.tsx'
import { colorOf } from './view.ts'

const md = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(m)}.${Number(d)}` }
const gapWord = (n: number | null) => (n === null ? '졸업' : n === 1 ? '내일' : `${n}일 뒤`)

export interface RetryDraft { where: string; why: RetryWhy; note: string }

/** 기록 시트 아래 '다시 볼 것' 칸의 상태. 저장할 때 save()를 부른다 */
export function useRetryDraft(s: State, task: Task | undefined, date: string) {
  const kind = task ? kindOf(task) : 'problem'
  const [rows, setRows] = useState<RetryDraft[]>([])
  const [gap, setGap] = useState(() => firstGap(date, reviewExam(s, date)))
  const save = () => {
    if (!task) return 0
    const list = rows.filter((r) => r.where.trim()).map((r) => ({ taskId: task.id, where: r.where.trim(), why: r.why, note: r.note.trim() || undefined, made: date, first: addDays(date, gap) }))
    actions.addRetries(list)
    return list.length
  }
  return { kind, rows, setRows, gap, setGap, save }
}

/** 기록 시트의 '다시 볼 것 (선택)': 번호와 이유 하나. 문제집에서 틀린 수를 적었으면 그만큼 칸을 연다 */
export function RetryAdd({ d, date, wrong }: { d: ReturnType<typeof useRetryDraft>; date: string; wrong?: number }) {
  const { kind, rows, setRows, gap, setGap } = d
  const blank = (why: RetryWhy = WHYS[kind][0]): RetryDraft => ({ where: '', why, note: '' })
  if (!rows.length)
    return (
      <button type="button" className="rt-open" onClick={() => setRows(Array.from({ length: Math.max(1, Math.min(wrong ?? 0, 5)) }, () => blank()))}>
        <Icon name="repeat" size={16} />
        <span className="grow"><b>다시 볼 것</b><small>{wrong ? `틀린 ${wrong}문항 번호 남기기` : kind === 'essay' ? '빠뜨린 쟁점이 있었다면' : '틀렸거나 찍은 문제가 있다면'}</small></span>
        <Icon name="plus" size={16} />
      </button>
    )
  const set = (i: number, p: Partial<RetryDraft>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const due = addDays(date, gap)
  const gaps = [...new Set([1, gap, 7])].sort((a, b) => a - b)
  return (
    <div className="rt-add" role="group" aria-label="다시 볼 것">
      <div className="rt-h"><b>다시 볼 것</b><small>{kind === 'essay' ? '해설·첨삭과 비교해서' : '번호만 적어요'}</small></div>
      {rows.map((r, i) => (
        <div key={i} className="rt-row">
          <div className="rt-in">
            <input value={r.where} onChange={(e) => set(i, { where: e.target.value })} inputMode={kind === 'problem' ? 'numeric' : 'text'} maxLength={40}
              placeholder={kind === 'essay' ? '사례 3 · 통상임금' : '312'} aria-label={`다시 볼 것 ${i + 1} 위치`} autoFocus={i === 0} />
            {kind === 'problem' && <small>번</small>}
            {rows.length > 1 && <button type="button" className="rt-x" aria-label="이 줄 지우기" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>}
          </div>
          <div className="rt-why" role="radiogroup" aria-label="이유">
            {WHYS[kind].map((w) => <button type="button" key={w} role="radio" aria-checked={r.why === w} className={r.why === w ? 'on' : ''} onClick={() => set(i, { why: w })}>{WHY_WORD[w]}</button>)}
          </div>
          {kind === 'essay' && <input className="rt-note" value={r.note} onChange={(e) => set(i, { note: e.target.value })} maxLength={60} placeholder="놓친 것 한 줄 (다시 쓸 때는 가려 둬요)" aria-label="놓친 것" />}
        </div>
      ))}
      {rows.length < 10 && <button type="button" className="chip rt-more" onClick={() => setRows([...rows, blank(rows[rows.length - 1]?.why)])}><Icon name="plus" size={14} />하나 더</button>}
      <div className="rt-when">
        <span>다시 풀 날 <b>{md(due)} {DOW_KO[dow(due)]}</b></span>
        <span className="rt-gaps" role="radiogroup" aria-label="다시 풀 날">
          {gaps.map((g) => <button type="button" key={g} role="radio" aria-checked={gap === g} className={gap === g ? 'on' : ''} onClick={() => setGap(g)}>{gapWord(g)}</button>)}
        </span>
      </div>
    </div>
  )
}

/** 한 개씩 다시 풀기: 덮고 풀어 본 뒤 세 버튼. 또 막히면 해설 먼저 */
export function RetryRun({ s, list: start, today, onClose }: { s: State; list: DueRetry[]; today: string; onClose: () => void }) {
  const [list] = useState(start)
  const [i, setI] = useState(0)
  const [got, setGot] = useState<RetryRes[]>([])
  const [peek, setPeek] = useState(false)
  const [stuck, setStuck] = useState(false)
  const x = list[i]
  if (!x) {
    const n = (r: RetryRes) => got.filter((g) => g === r).length
    return (
      <Sheet title="다시 풀기 끝" onClose={onClose}>
        <div className="rv-done"><b>{got.length}<small>개 다시 풂</small></b><span>혼자 {n('solo')} · 힌트 {n('hint')} · 막힘 {n('stuck')}</span></div>
        <p className="hint">혼자 푼 것은 간격이 길어지고, 막힌 것은 해설을 본 뒤 이틀 뒤에 다시 나와요.</p>
        <button className="primary" onClick={onClose}>닫기</button>
      </Sheet>
    )
  }
  const r = s.retries.find((y) => y.id === x.retry.id) ?? x.retry
  const kind = kindOf(x.task)
  const ch = chapterOfRetry(x.task, r)
  const next = () => { setI(i + 1); setPeek(false); setStuck(false) }
  const pick = (res: RetryRes) => {
    actions.retryTry(r.id, today, res)
    setGot([...got, res])
    if (res === 'stuck') setStuck(true)
    else next()
  }
  const res3: RetryRes[] = ['solo', 'hint', 'stuck']
  return (
    <Sheet title={`다시 풀기 ${i + 1} / ${list.length}`} onClose={onClose}>
      <div className="rv-card">
        <small><i className="dot" style={{ background: colorOf(s, x.task) }} />{x.task.name}{ch ? ` · ${ch.no}단원 ${ch.chapter.name}` : ''}</small>
        <b>{whereText(r)}</b>
        <small>{WHY_WORD[r.why]} · {x.lastRes === 'stuck' ? '지난번 또 막힘' : `${Math.max(1, Math.round((Date.parse(today) - Date.parse(r.tries.length ? r.tries[r.tries.length - 1].d : r.made)) / 864e5))}일 전 ${r.tries.length ? '풂' : '남김'}`}</small>
      </div>
      {stuck ? (
        <>
          <div className="rt-stuck">
            <b>먼저 해설을 보고 따라 풀어 보세요</b>
            <span>{kind === 'essay' ? '모범 답안의 목차와 비교해서 빠진 쟁점을 표시해 두세요.' : '해설을 덮고 한 번 더 혼자 써 본 뒤, 비슷한 예제를 하나 더 풀면 좋아요.'} 이틀 뒤에 다시 나와요.</span>
            {x.stuckRun + 1 >= 2 && <small>이 문제에서 {x.stuckRun + 1}번째 막혔어요. 관련 개념을 교재에서 다시 읽는 게 빠를 수 있어요.</small>}
          </div>
          <button className="primary" onClick={next}>다음</button>
        </>
      ) : (
        <>
          <div className="rv-how">
            <b>{kind === 'essay' ? '쟁점 목차를 종이에 먼저 써 보세요' : '해설은 덮고 먼저 풀어 보세요'}</b>
            <small>{kind === 'essay' ? `약 ${x.min}분 · 다 쓰면 해설·첨삭과 맞춰 봐요` : `약 ${x.min}분 · 다 풀면 답을 맞춰 봐요`}</small>
            {r.note && (peek ? <span className="rt-peek on">놓친 것: {r.note}</span> : <button className="rt-peek" onClick={() => setPeek(true)}>지난번 놓친 것 보기 <small>(다 쓴 뒤에)</small></button>)}
          </div>
          <div className="entry-q left">{kind === 'essay' ? '맞춰 보니?' : '풀어 보니?'}</div>
          <div className="rv-g3" role="group" aria-label="결과">
            {res3.map((res) => <button key={res} onClick={() => pick(res)} aria-label={`${RES_WORD[kind][res]}, 다음 ${gapWord(retryGapAfter(r, res))}`}><b>{RES_WORD[kind][res]}</b><small>{res === 'stuck' ? '해설 먼저 · 2일 뒤' : gapWord(retryGapAfter(r, res))}</small></button>)}
          </div>
          <div className="two">
            <button className="ghost wide" onClick={next}>건너뛰기 <small>(혼자 푼 걸로 치지 않아요)</small></button>
          </div>
          <button className="linkbtn rt-drop" onClick={() => { actions.dropRetry(r.id, today); next() }}>이제 안 봐도 돼요</button>
        </>
      )}
    </Sheet>
  )
}

/** 진도 탭 복습 칸 맨 위: 오늘 다시 풀 것 */
export function RetrySection({ s, today }: { s: State; today: string }) {
  const [run, setRun] = useState<DueRetry[] | null>(null)
  const rt = todayReviews(s, today).retry
  const waiting = s.retries.filter((r) => { const d = nextRetry(r, reviewExam(s, today)); return d !== null && d > today && s.tasks.some((t) => t.id === r.taskId && !t.archived) })
  if (!rt.list.length && !rt.doneToday && !waiting.length) return null
  return (
    <>
      <section className="tcard rv-today">
        <div className="tc-meta"><span className="rv-ic rt-ic"><Icon name="repeat" size={16} /></span><span>다시 풀기</span></div>
        {rt.list.length ? (
          <div className="rv-big"><b>{rt.list.length}<small>개</small> {rt.min}<small>분</small></b><button className="chip dark" onClick={() => setRun(rt.list)}>시작</button></div>
        ) : <p className="rv-none">{rt.doneToday ? `오늘 ${rt.doneToday}개 다시 풀었어요.` : '오늘 다시 풀 것은 없어요.'}</p>}
        {waiting.length > 0 && <small className="mu">기다리는 것 {waiting.length}개 · 다음 {md(waiting.map((r) => nextRetry(r, reviewExam(s, today))!).sort()[0])}</small>}
      </section>
      {rt.list.length > 0 && (
        <section className="tcard tight">
          {rt.list.map((x) => {
            const ch = chapterOfRetry(x.task, x.retry)
            return (
              <div key={x.retry.id} className="rv" role="button" tabIndex={0} onClick={() => setRun([x])} onKeyDown={(e) => e.key === 'Enter' && setRun([x])}>
                <i className="dot" style={{ background: colorOf(s, x.task) }} />
                <span className="grow"><b className="blk ell">{whereText(x.retry)}{x.lastRes === 'stuck' && <span className="flag">막힘</span>}</b><small className="blk ell">{x.task.name}{ch ? ` · ${ch.no}단원` : ''} · {WHY_WORD[x.retry.why]}</small></span>
                <small className="rv-min">{x.min}분</small>
              </div>
            )
          })}
        </section>
      )}
      <RetryStatsCard s={s} today={today} />
      {rt.later.length > 0 && <p className="rv-later">{rt.later.length}개는 하루 {reviewCap(s, today)}분을 넘어서 <b>내일 이후로 나눠요</b>. 막혔던 것부터 먼저 넣었어요.</p>}
      {run && <RetryRun s={s} list={run} today={today} onClose={() => setRun(null)} />}
    </>
  )
}


/** 실력 카드: 진도 %와 섞지 않고, 며칠 뒤 다시 해서 혼자 해낸 것을 센다 (최근 30일) */
function RetryStatsCard({ s, today }: { s: State; today: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const exam = reviewExam(s, today)
  const st = retryStats(s.retries, s.tasks.filter((t) => !t.archived), today, 30, exam)
  if (!st.tries && !st.waiting && !Object.keys(st.whys).length) return null
  const essay = s.retries.some((r) => { const t = s.tasks.find((x) => x.id === r.taskId); return t && kindOf(t) === 'essay' })
  const whyLine = (Object.entries(st.whys) as [keyof typeof WHY_WORD, number][]).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${WHY_WORD[w]} ${n}`).join(' · ')
  const sel = st.hot.find((h) => h.key === open)
  return (
    <section className="tcard rt-stats" aria-label="다시 풀기 결과">
      <div className="tc-meta"><b>다시 풀기 결과</b><span>최근 30일</span></div>
      <div className="rt-two">
        <div><b>{st.solo}<small> / {st.tries}</small></b><small>{essay ? '며칠 뒤 다시 해서 혼자 해낸 것' : '며칠 뒤 다시 풀어 혼자 푼 것'}</small></div>
        <div><b>{st.waiting}</b><small>기다리는 것{st.week ? ` · 7일 안 ${st.week}` : ''}</small></div>
      </div>
      {st.tries > 0 && st.tries < 5 && <small className="mu">아직 {st.tries}번이라 비율보다 개수로 봐요</small>}
      {st.hot.map((h) => (
        <button key={h.key} className="rt-hot" onClick={() => setOpen(h.key)}>
          <span className="grow"><b className="blk ell">{h.label}</b><small className="blk">자주 막힌 곳 · 또 막힘 {h.stuck}번</small></span>
          <Icon name="right" size={16} />
        </button>
      ))}
      {whyLine && <div className="rt-whys"><span>남긴 이유</span><small>{whyLine}</small></div>}
      {sel && (
        <Sheet title={sel.label} sub={`또 막힘 ${sel.stuck}번 · 최근 30일`} onClose={() => setOpen(null)}>
          <p className="hint">같은 곳에서 자주 막히면 문제만 다시 풀기보다, 교재의 개념 설명과 예제를 먼저 다시 보는 게 빨라요.</p>
          <div className="tcard tight">
            {sel.ids.map((id) => s.retries.find((r) => r.id === id)).filter((r): r is Retry => !!r).map((r) => {
              const due = nextRetry(r, exam)
              const l = retryLadder(r)
              return (
                <div key={r.id} className="rv">
                  <span className="grow"><b className="blk ell">{whereText(r)}</b><small className="blk ell">{WHY_WORD[r.why]} · {l.count}번 풂 · 마지막 {l.lastRes ? RES_WORD[kindOf(s.tasks.find((t) => t.id === r.taskId)!)][l.lastRes] : '아직'}</small></span>
                  <small className="rv-min">{due ? (due <= today ? '오늘' : md(due)) : '졸업'}</small>
                </div>
              )
            })}
          </div>
        </Sheet>
      )}
    </section>
  )
}
