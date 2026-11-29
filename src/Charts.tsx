// 여러 화면에서 같이 쓰는 원형·선 그래프. 가운데·옆에 숫자를 같이 써서 색만으로 말하지 않는다 (design/review.html).

/** 원 위 호 (0~1). 12시 방향부터 시계 방향 */
const Arc = ({ r, w, frac, color, cap = true }: { r: number; w: number; frac: number; color: string; cap?: boolean }) => {
  const C = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, frac))
  if (f <= 0) return null
  return <circle r={r} fill="none" stroke={color} strokeWidth={w} strokeLinecap={cap && f < 1 ? 'round' : 'butt'} strokeDasharray={`${(C * f).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90)" />
}

/** 시험 카운트다운 링: 바깥 = 흐른 날, 안쪽 = 범위 진도, 주황 눈금 = 오늘까지 예정 */
export function ExamRing({ done, planned, gone, span, label, sub, size = 124 }: { done: number; planned: number; gone: number | null; span: number | null; label: string; sub: string; size?: number }) {
  const a = (planned * 360 - 90) * (Math.PI / 180)
  return (
    <svg className="ex-ring" width={size} height={size} viewBox="-62 -62 124 124" role="img" aria-label={`${label}, 범위 진도 ${Math.round(done * 100)}%, 오늘까지 예정 ${Math.round(planned * 100)}%${gone !== null && span ? `, ${span}일 중 ${gone}일 지남` : ''}`}>
      <circle r="56" fill="none" stroke="var(--trk)" strokeWidth="8" />
      {gone !== null && span ? <Arc r={56} w={8} frac={gone / span} color="color-mix(in srgb, var(--ink) 24%, var(--trk))" cap={false} /> : null}
      <circle r="42" fill="none" stroke="var(--trk)" strokeWidth="10" />
      <Arc r={42} w={10} frac={done} color="var(--ink)" />
      <line x1={Math.cos(a) * 33} y1={Math.sin(a) * 33} x2={Math.cos(a) * 51} y2={Math.sin(a) * 51} stroke="var(--heat)" strokeWidth="3" strokeLinecap="round" />
      <text y="3" textAnchor="middle" className="r-big">{label}</text>
      <text y="20" textAnchor="middle" className="r-sub">{sub}</text>
    </svg>
  )
}

/** 멀티 링: 바깥부터 차례로. 100%를 넘으면 한 바퀴를 넘어 겹쳐 칠한다 (진하게) */
export function MultiRing({ rings, label, size = 116 }: { rings: { frac: number; color: string }[]; label: string; size?: number }) {
  const W = 11, G = 3
  return (
    <svg className="m-ring" width={size} height={size} viewBox="-58 -58 116 116" role="img" aria-label={label}>
      {rings.map((x, i) => {
        const r = 52 - i * (W + G)
        return (
          <g key={i}>
            <circle r={r} fill="none" stroke={x.color} strokeOpacity=".16" strokeWidth={W} />
            <Arc r={r} w={W} frac={Math.min(x.frac, 1)} color={x.color} />
            {x.frac > 1 && <Arc r={r} w={W} frac={Math.min(x.frac - 1, 1)} color={x.color} />}
          </g>
        )
      })}
    </svg>
  )
}

/** 스파크라인: 흐름만 보는 선 하나 + 끝 점. 숫자는 옆에 따로 쓴다 */
export function Sparkline({ values, label, w = 120, h = 36 }: { values: number[]; label: string; w?: number; h?: number }) {
  const max = Math.max(...values, 1)
  const pad = 4
  const pts = values.map((v, i) => [pad + (i / Math.max(values.length - 1, 1)) * (w - pad * 2), h - pad - (v / max) * (h - pad * 2)] as const)
  const last = pts[pts.length - 1]
  return (
    <svg className="sparkline" viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={label}>
      <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {last && <circle cx={last[0]} cy={last[1]} r="3.5" fill="var(--heat)" />}
    </svg>
  )
}

/** 예상 완료선: 한 양(실선) · 지금 속도로 가면(파선) · 계획(점선), 시험일 세로선.
 * 날짜는 시작일부터 센 날 수(x), 양은 0~total(y). 예상 끝이 시험보다 늦으면 그 점만 빨강 */
export function ForecastChart({ color, total, unit, actual, plan, now, paceEnd, exam, examLabel, startLabel, endLabel, late }: {
  color: string; total: number; unit: string
  /** [날 수, 누적 양] 시작부터 오늘까지 */
  actual: [number, number][]
  /** [날 수, 누적 양] 계획선 (지난 날 목표 + 오늘부터 계획 끝까지) */
  plan: [number, number][]
  now: number; paceEnd: number | null; exam: number | null; examLabel: string; startLabel: string; endLabel: string | null; late: boolean
}) {
  const W = 320, H = 168, L = 8, R = 12, T = 18, B = 26
  const days = Math.max(now, paceEnd ?? 0, exam ?? 0, ...plan.map((p) => p[0]), 1)
  const X = (d: number) => L + (d / days) * (W - L - R)
  const Y = (v: number) => H - B - (Math.min(v, total) / Math.max(total, 1)) * (H - B - T)
  const line = (pts: [number, number][]) => pts.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')
  const cur = actual[actual.length - 1] ?? [now, 0]
  const endX = paceEnd !== null ? X(paceEnd) : null
  return (
    <svg className="fc" viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
      aria-label={`지금 ${cur[1]}${unit} / ${total}${unit}.${endLabel ? ` 지금 속도면 ${endLabel} 끝` : ''}${exam !== null ? `, ${examLabel}` : ''}${late ? ', 시험보다 늦음' : ''}`}>
      <line x1={L} x2={W - R} y1={Y(total)} y2={Y(total)} stroke="var(--hl)" strokeDasharray="3 3" />
      <text x={L} y={Y(total) - 5} className="fc-t">{total}{unit}</text>
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--hl)" />
      {plan.length > 1 && <polyline points={line(plan)} fill="none" stroke="var(--mu)" strokeWidth="1.5" strokeDasharray="2 3" />}
      {exam !== null && <>
        <line x1={X(exam)} x2={X(exam)} y1={T - 6} y2={H - B + 4} stroke="var(--ink)" strokeWidth="2" />
        <text x={X(exam)} y={H - 6} textAnchor="middle" className="fc-t b">{examLabel}</text>
      </>}
      {endX !== null && <line x1={X(cur[0])} y1={Y(cur[1])} x2={endX} y2={Y(total)} stroke={color} strokeWidth="2" strokeDasharray="5 4" />}
      <polyline points={line(actual)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(cur[0])} cy={Y(cur[1])} r="4" fill={color} />
      <text x={X(cur[0])} y={Y(cur[1]) + 18} textAnchor="middle" className="fc-t">지금 {cur[1]}</text>
      {endX !== null && <>
        <circle cx={endX} cy={Y(total)} r="4.5" fill={late ? 'var(--bad)' : color} />
        {endLabel && <text x={Math.min(endX, W - R)} y={Y(total) - 6} textAnchor={endX > W - 40 ? 'end' : 'middle'} className={`fc-t b${late ? ' bad' : ''}`}>{endLabel}</text>}
      </>}
      <text x={L} y={H - 6} className="fc-t">{startLabel}</text>
    </svg>
  )
}
