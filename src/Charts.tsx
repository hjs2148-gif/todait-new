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
