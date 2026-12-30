'use client'

// Three distinct A4-landscape Hifz certificate designs, rendered as pure inline
// SVG so they print cleanly and can be exported/shared as high-resolution PNG.
import { useId, type Ref } from 'react'

export type CertificateArtData = {
  kind: 'SURAH' | 'JUZ' | 'QURAN'
  title: string
  subtitle: string
  arabicTitle: string
  recipientName: string
  serial: string
  issuedAt: string
  orgName: string
  ceoName: string
  ceoTitle: string
  signerName: string
  signerTitle: string
  signatureUrl: string
  footerNote: string
}

const W = 1123
const H = 794

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (test.length > maxChars && line) {
      lines.push(line)
      line = word
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines
}

function polygonPoints(cx: number, cy: number, r: number, sides: number, rotation = -Math.PI / 2): string {
  return Array.from({ length: sides }, (_, i) => {
    const a = rotation + (i * 2 * Math.PI) / sides
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(' ')
}

function starPoints(cx: number, cy: number, outer: number, inner: number, points: number, rotation = -Math.PI / 2): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner
    const a = rotation + (i * Math.PI) / points
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

function CornerFlourish({ color, opacity = 1, weight = 2 }: { color: string; opacity?: number; weight?: number }) {
  return (
    <g fill="none" stroke={color} strokeWidth={weight} opacity={opacity} strokeLinecap="round">
      <path d="M0 62 C0 28 28 0 62 0" />
      <path d="M0 42 C0 19 19 0 42 0" strokeWidth={Math.max(1, weight - 0.8)} />
      <path d="M0 0 L34 34" />
      <path d="M14 0 L14 14 L0 14" />
      <path d="M30 12 C42 12 48 22 44 32 C36 30 30 24 30 12 Z" fill={color} fillOpacity={0.18} />
      <path d="M12 30 C12 42 22 48 32 44 C30 36 24 30 12 30 Z" fill={color} fillOpacity={0.18} />
      <circle cx="22" cy="22" r="4.2" fill={color} stroke="none" />
    </g>
  )
}

function SignatureBlock({
  data,
  y,
  lineColor,
  textColor,
  subColor,
  imgBg,
  align = 'center',
}: {
  data: CertificateArtData
  y: number
  lineColor: string
  textColor: string
  subColor: string
  imgBg?: string
  align?: 'center' | 'left'
}) {
  const ceo = data.ceoName?.trim() || data.orgName || 'Qareen'
  const ceoTitle = data.ceoTitle?.trim() || 'Director'
  const signer = data.signerName?.trim()
  const signerTitle = data.signerTitle?.trim()
  const second = !!signer
  const gap = 190
  const cx1 = align === 'center' ? (second ? 441 : 561) : 250
  const cx2 = cx1 + gap + 120
  const items = [
    { cx: cx1, name: ceo, title: ceoTitle, sig: data.signatureUrl },
    ...(second ? [{ cx: cx2, name: signer, title: signerTitle || 'Authorised Signatory', sig: '' }] : []),
  ]
  return (
    <g>
      {items.map((it, idx) => (
        <g key={idx}>
          {it.sig ? (
            <>
              {imgBg && <rect x={it.cx - 82} y={y - 56} width={164} height={54} rx={6} fill={imgBg} opacity={0.92} />}
              <image
                data-cert-signature="true"
                href={it.sig}
                x={it.cx - 76}
                y={y - 53}
                width={152}
                height={48}
                preserveAspectRatio="xMidYMid meet"
              />
            </>
          ) : null}
          <line x1={it.cx - 104} y1={y} x2={it.cx + 104} y2={y} stroke={lineColor} strokeWidth={1.2} opacity={0.75} />
          <text x={it.cx} y={y + 25} textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize={21} fontWeight={700} fill={textColor}>
            {it.name}
          </text>
          <text x={it.cx} y={y + 45} textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize={11.5} letterSpacing="1.4" fill={subColor}>
            {it.title.toUpperCase()}
          </text>
        </g>
      ))}
    </g>
  )
}

function SurahCertificate({ data, id, svgRef }: { data: CertificateArtData; id: string; svgRef?: Ref<SVGSVGElement> }) {
  const emerald = '#0b5a3a'
  const deep = '#073f2a'
  const gold = '#a8823c'
  const goldLight = '#d6b56f'
  const ink = '#17352a'
  const name = data.recipientName
  const nameSize = name.length > 44 ? 32 : name.length > 34 ? 38 : name.length > 24 ? 46 : 56
  const footerLines = wrapLines(data.footerNote || "Awarded for sincere dedication to the Holy Qur'an.", 76).slice(0, 2)

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width="1123" height="794" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Hifz certificate — ${data.title}`} data-certificate-kind="SURAH">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffef8" />
          <stop offset="0.52" stopColor="#fbf6e8" />
          <stop offset="1" stopColor="#f1e8d2" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="50%" cy="10%" r="72%">
          <stop offset="0" stopColor="#e6d29a" stopOpacity="0.42" />
          <stop offset="1" stopColor="#e6d29a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b9934a" />
          <stop offset="0.55" stopColor="#e0c582" />
          <stop offset="1" stopColor="#9c7730" />
        </linearGradient>
        <pattern id={`${id}-lattice`} width="46" height="46" patternUnits="userSpaceOnUse">
          <path d="M23 2 L44 23 L23 44 L2 23 Z" fill="none" stroke="#0b5a3a" strokeOpacity="0.06" strokeWidth="1" />
          <circle cx="23" cy="23" r="4" fill="none" stroke="#a8823c" strokeOpacity="0.12" strokeWidth="1" />
        </pattern>
        <pattern id={`${id}-dots`} width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#0b5a3a" fillOpacity="0.07" />
        </pattern>
      </defs>

      <rect width={W} height={H} fill={`url(#${id}-bg)`} />
      <rect width={W} height={H} fill={`url(#${id}-lattice)`} />
      <rect width={W} height={H} fill={`url(#${id}-dots)`} />
      <rect width={W} height={H} fill={`url(#${id}-glow)`} />

      {/* emerald & gold frame */}
      <rect x="26" y="26" width={W - 52} height={H - 52} rx="26" fill="none" stroke={emerald} strokeWidth="5" />
      <rect x="40" y="40" width={W - 80} height={H - 80} rx="18" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="2" />
      <rect x="50" y="50" width={W - 100} height={H - 100} rx="12" fill="none" stroke={emerald} strokeOpacity="0.35" strokeWidth="1" strokeDasharray="2 7" />

      {/* corner ornaments */}
      <g transform="translate(52 52)"><CornerFlourish color={emerald} opacity={0.85} /></g>
      <g transform="translate(1071 52) scale(-1 1)"><CornerFlourish color={emerald} opacity={0.85} /></g>
      <g transform="translate(52 742) scale(1 -1)"><CornerFlourish color={emerald} opacity={0.85} /></g>
      <g transform="translate(1071 742) scale(-1 -1)"><CornerFlourish color={emerald} opacity={0.85} /></g>

      {/* subtle side medallions */}
      <g opacity="0.12" fill="none" stroke={emerald} strokeWidth="1.4">
        <polygon points={starPoints(98, 397, 64, 34, 8)} />
        <polygon points={starPoints(98, 397, 44, 22, 8, -Math.PI / 8)} />
        <circle cx="98" cy="397" r="10" />
        <polygon points={starPoints(1025, 397, 64, 34, 8)} />
        <polygon points={starPoints(1025, 397, 44, 22, 8, -Math.PI / 8)} />
        <circle cx="1025" cy="397" r="10" />
      </g>

      {/* header */}
      <g>
        <path d="M512 88 C527 78 535 68 561.5 68 C588 68 596 78 611 88" fill="none" stroke={gold} strokeWidth="1.5" />
        <polygon points={starPoints(561.5, 84, 17, 7.5, 8)} fill={gold} opacity="0.9" />
        <circle cx="561.5" cy="84" r="4" fill="#fffdf6" />
        <text x="561.5" y="126" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="15" letterSpacing="6" fill={gold}>
          {(data.orgName || 'QAREEN').toUpperCase()}
        </text>
      </g>

      {/* Arabic surah name */}
      <text x="561.5" y="182" textAnchor="middle" fontFamily="'Amiri Quran', 'Amiri', 'Scheherazade New', serif" fontSize="44" fill={emerald} style={{ direction: 'rtl' }}>
        {data.arabicTitle}
      </text>
      <text x="561.5" y="220" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="13.5" letterSpacing="4.2" fill={gold}>
        CERTIFICATE OF HIFZ ACHIEVEMENT
      </text>

      <line x1="360" y1="240" x2="763" y2="240" stroke={`url(#${id}-gold)`} strokeWidth="1.3" />
      <g transform="translate(561.5 240)">
        <polygon points={starPoints(0, 0, 10, 4.5, 8)} fill={gold} />
        <circle cx="0" cy="0" r="2.6" fill="#fffdf6" />
      </g>

      <text x="561.5" y="292" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize="40" fontWeight={700} fill={deep}>
        {data.title}
      </text>
      <text x="561.5" y="321" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={ink} opacity="0.76">
        {data.subtitle}
      </text>

      <text x="561.5" y="374" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="12.5" letterSpacing="1.6" fill="#5d6f63">
        THIS CERTIFICATE IS PROUDLY PRESENTED TO
      </text>
      <text x="561.5" y="438" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize={nameSize} fontWeight={700} fill={ink}>
        {name}
      </text>
      <path d="M421 458 C476 470 647 470 702 458" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.6" />
      <g transform="translate(561.5 464)">
        <polygon points={starPoints(0, 0, 7, 3, 6)} fill={gold} />
      </g>

      {footerLines.map((line, i) => (
        <text key={i} x="561.5" y={496 + i * 22} textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={ink} opacity="0.8">
          {line}
        </text>
      ))}

      {/* small arabesque divider */}
      <g transform="translate(561.5 556)" fill="none" stroke={gold} strokeWidth="1.2" opacity="0.8">
        <path d="M-120 0 H-22" />
        <path d="M22 0 H120" />
        <path d="M0 -10 C12 -10 18 -4 18 0 C18 4 12 10 0 10 C-12 10 -18 4 -18 0 C-18 -4 -12 -10 0 -10 Z" fill={emerald} fillOpacity="0.08" />
        <circle cx="0" cy="0" r="4" fill={gold} stroke="none" />
        <circle cx="-34" cy="0" r="3" fill={gold} stroke="none" />
        <circle cx="34" cy="0" r="3" fill={gold} stroke="none" />
      </g>

      <SignatureBlock data={data} y={634} lineColor={gold} textColor={deep} subColor="#586b5f" imgBg="#fffdf6" align="left" />

      <g textAnchor="end" fontFamily="Georgia, 'Times New Roman', serif">
        <text x="985" y="663" fontSize="12" letterSpacing="1.5" fill="#5d6f63">AWARDED</text>
        <text x="985" y="685" fontSize="14" fill={ink}>{formatDate(data.issuedAt)}</text>
        <text x="985" y="714" fontSize="10.5" letterSpacing="1.2" fill={gold}>SERIAL</text>
        <text x="985" y="731" fontSize="12.5" fontFamily="monospace" fill={ink}>{data.serial}</text>
      </g>
    </svg>
  )
}

function JuzCertificate({ data, id, svgRef }: { data: CertificateArtData; id: string; svgRef?: Ref<SVGSVGElement> }) {
  const navy = '#07192f'
  const gold = '#d8b56a'
  const goldBright = '#f0d795'
  const cream = '#f8efd9'
  const name = data.recipientName
  const nameSize = name.length > 44 ? 32 : name.length > 34 ? 38 : name.length > 24 ? 46 : 56
  const footerLines = wrapLines(data.footerNote || "Awarded for sincere dedication to the Holy Qur'an.", 78).slice(0, 2)
  const cx = 561.5
  const cy = 397

  // Geometric rosette rays & petals — straight-edged Islamic geometry.
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 24
    return {
      x1: cx + 72 * Math.cos(a),
      y1: cy + 72 * Math.sin(a),
      x2: cx + 372 * Math.cos(a),
      y2: cy + 372 * Math.sin(a),
    }
  })

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width="1123" height="794" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Hifz certificate — ${data.title}`} data-certificate-kind="JUZ">
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="48%" r="78%">
          <stop offset="0" stopColor="#12365f" />
          <stop offset="0.55" stopColor="#0a2342" />
          <stop offset="1" stopColor="#050f1f" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b98c3d" />
          <stop offset="0.5" stopColor="#f1d99c" />
          <stop offset="1" stopColor="#b98c3d" />
        </linearGradient>
        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#e6c474" stopOpacity="0.16" />
          <stop offset="1" stopColor="#e6c474" stopOpacity="0" />
        </radialGradient>
        <pattern id={`${id}-stars`} width="58" height="58" patternUnits="userSpaceOnUse">
          <polygon points={starPoints(29, 29, 4.5, 1.8, 8)} fill="#e8cf94" fillOpacity="0.17" />
          <circle cx="8" cy="12" r="0.9" fill="#e8cf94" fillOpacity="0.24" />
          <circle cx="48" cy="42" r="0.8" fill="#e8cf94" fillOpacity="0.2" />
        </pattern>
      </defs>

      <rect width={W} height={H} fill={`url(#${id}-bg)`} />
      <rect width={W} height={H} fill={`url(#${id}-stars)`} />
      <circle cx={cx} cy={cy} r="370" fill={`url(#${id}-halo)`} />

      {/* geometric rosette */}
      <g fill="none" stroke={gold} opacity="0.28">
        <circle cx={cx} cy={cy} r="364" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r="332" strokeWidth="0.8" strokeDasharray="2 6" />
        <polygon points={polygonPoints(cx, cy, 312, 16)} strokeWidth="1.1" />
        <polygon points={polygonPoints(cx, cy, 312, 16, -Math.PI / 2 + Math.PI / 16)} strokeWidth="0.9" />
        <polygon points={polygonPoints(cx, cy, 268, 12)} strokeWidth="1" />
        <polygon points={polygonPoints(cx, cy, 268, 12, -Math.PI / 2 + Math.PI / 12)} strokeWidth="0.8" />
        <polygon points={starPoints(cx, cy, 230, 150, 12)} strokeWidth="1.1" />
        <polygon points={polygonPoints(cx, cy, 150, 8)} strokeWidth="0.9" />
        <polygon points={starPoints(cx, cy, 104, 70, 8)} strokeWidth="1" />
        <circle cx={cx} cy={cy} r="70" strokeWidth="0.9" />
        {rays.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} strokeWidth="0.65" opacity="0.7" />
        ))}
      </g>
      <g opacity="0.2" fill="none" stroke={gold}>
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} cx={cx} cy={cy - 164} rx="38" ry="116" transform={`rotate(${i * 30} ${cx} ${cy})`} strokeWidth="1" />
        ))}
      </g>

      {/* gold frame */}
      <rect x="26" y="26" width={W - 52} height={H - 52} fill="none" stroke={`url(#${id}-gold)`} strokeWidth="3.5" />
      <rect x="39" y="39" width={W - 78} height={H - 78} fill="none" stroke={gold} strokeOpacity="0.5" strokeWidth="1" />
      <rect x="48" y="48" width={W - 96} height={H - 96} fill="none" stroke={gold} strokeOpacity="0.55" strokeWidth="2.2" strokeDasharray="1 9" strokeLinecap="round" />

      {/* corner eight-point stars & lines */}
      {[
        [48, 48],
        [W - 48, 48],
        [48, H - 48],
        [W - 48, H - 48],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <polygon points={starPoints(0, 0, 30, 13, 8)} fill={navy} stroke={gold} strokeWidth="1.6" />
          <polygon points={starPoints(0, 0, 19, 8.5, 8, -Math.PI / 8)} fill="none" stroke={goldBright} strokeWidth="1" opacity="0.85" />
          <circle cx="0" cy="0" r="4.5" fill={gold} />
        </g>
      ))}

      {/* header */}
      <text x={cx} y="102" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" letterSpacing="6" fill={gold}>
        {(data.orgName || 'QAREEN').toUpperCase()}
      </text>
      <g transform={`translate(${cx} 126)`} fill="none" stroke={gold} strokeWidth="1.2" opacity="0.85">
        <path d="M-168 0 H-28" />
        <path d="M28 0 H168" />
        <polygon points={starPoints(0, 0, 13, 6, 8)} fill={gold} stroke="none" />
        <circle cx="-46" cy="0" r="2.2" fill={gold} stroke="none" />
        <circle cx="46" cy="0" r="2.2" fill={gold} stroke="none" />
      </g>

      <text x={cx} y="196" textAnchor="middle" fontFamily="'Amiri Quran', 'Amiri', 'Scheherazade New', serif" fontSize="52" fill={goldBright} style={{ direction: 'rtl' }}>
        {data.arabicTitle}
      </text>
      <text x={cx} y="230" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="13" letterSpacing="4.5" fill={gold}>
        CERTIFICATE OF HIFZ · JUZ
      </text>

      <text x={cx} y="292" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize="46" fontWeight={700} fill={cream}>
        {data.title}
      </text>
      <text x={cx} y="321" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={cream} opacity="0.72">
        {data.subtitle}
      </text>

      <text x={cx} y="370" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="12.5" letterSpacing="1.8" fill={gold} opacity="0.9">
        THIS CERTIFICATE IS PROUDLY PRESENTED TO
      </text>
      <text x={cx} y="434" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize={nameSize} fontWeight={700} fill="#fff9ea">
        {name}
      </text>
      <g transform={`translate(${cx} 458)`} fill="none" stroke={gold} strokeWidth="1.3">
        <path d="M-176 0 C-112 12 112 12 176 0" />
        <polygon points={starPoints(0, 0, 8, 3.5, 8)} fill={gold} stroke="none" />
        <circle cx="-52" cy="0" r="2.6" fill={gold} stroke="none" />
        <circle cx="52" cy="0" r="2.6" fill={gold} stroke="none" />
      </g>

      {footerLines.map((line, i) => (
        <text key={i} x={cx} y={494 + i * 22} textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={cream} opacity="0.8">
          {line}
        </text>
      ))}

      <SignatureBlock data={data} y={624} lineColor={gold} textColor={cream} subColor="#d9c696" imgBg="#fbf5e6" align="left" />

      <g textAnchor="end" fontFamily="Georgia, 'Times New Roman', serif">
        <text x="985" y="654" fontSize="11.5" letterSpacing="1.6" fill={gold}>AWARDED</text>
        <text x="985" y="678" fontSize="14" fill={cream}>{formatDate(data.issuedAt)}</text>
        <text x="985" y="708" fontSize="10.5" letterSpacing="1.2" fill={gold}>SERIAL</text>
        <text x="985" y="726" fontSize="12.5" fontFamily="monospace" fill={cream}>{data.serial}</text>
      </g>

      {/* top-center pendant */}
      <g transform={`translate(${cx} 70)`} fill="none" stroke={gold} strokeWidth="1.4">
        <path d="M0 0 V18" />
        <polygon points={starPoints(0, 32, 15, 6.5, 8)} fill={navy} />
        <circle cx="0" cy="32" r="3.4" fill={gold} stroke="none" />
      </g>
    </svg>
  )
}

function QuranCertificate({ data, id, svgRef }: { data: CertificateArtData; id: string; svgRef?: Ref<SVGSVGElement> }) {
  const emerald = '#041a11'
  const gold = '#d4af63'
  const goldBright = '#f3d98f'
  const cream = '#fbf4df'
  const name = data.recipientName
  const nameSize = name.length > 44 ? 34 : name.length > 34 ? 40 : name.length > 24 ? 48 : 58
  const footerLines = wrapLines(data.footerNote || "Awarded for the complete memorization of the Holy Qur'an.", 74).slice(0, 2)
  const cx = 561.5
  const cornerStyle = { fill: 'none', stroke: gold }

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width="1123" height="794" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Hifz certificate — ${data.title}`} data-certificate-kind="QURAN">
      <defs>
        <radialGradient id={`${id}-bg`} cx="50%" cy="38%" r="82%">
          <stop offset="0" stopColor="#0b3d29" />
          <stop offset="0.45" stopColor="#062418" />
          <stop offset="1" stopColor="#010a07" />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9d742d" />
          <stop offset="0.28" stopColor="#f4dd9c" />
          <stop offset="0.55" stopColor="#c69b48" />
          <stop offset="0.8" stopColor="#f0d693" />
          <stop offset="1" stopColor="#9a712b" />
        </linearGradient>
        <radialGradient id={`${id}-light`} cx="50%" cy="0%" r="72%">
          <stop offset="0" stopColor="#f6da8b" stopOpacity="0.3" />
          <stop offset="0.55" stopColor="#f6da8b" stopOpacity="0.06" />
          <stop offset="1" stopColor="#f6da8b" stopOpacity="0" />
        </radialGradient>
        <pattern id={`${id}-arabesque`} width="64" height="64" patternUnits="userSpaceOnUse">
          <path d="M32 6 C44 16 44 26 32 32 C20 26 20 16 32 6 Z" fill="none" stroke="#d4af63" strokeOpacity="0.07" strokeWidth="1" />
          <path d="M32 58 C44 48 44 38 32 32 C20 38 20 48 32 58 Z" fill="none" stroke="#d4af63" strokeOpacity="0.07" strokeWidth="1" />
          <circle cx="32" cy="32" r="3" fill="none" stroke="#d4af63" strokeOpacity="0.08" strokeWidth="1" />
        </pattern>
        <pattern id={`${id}-band`} width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M13 2 L24 13 L13 24 L2 13 Z" fill="none" stroke="#d4af63" strokeOpacity="0.35" strokeWidth="0.9" />
          <circle cx="13" cy="13" r="2" fill="#d4af63" fillOpacity="0.28" />
        </pattern>
      </defs>

      <rect width={W} height={H} fill={`url(#${id}-bg)`} />
      <rect width={W} height={H} fill={`url(#${id}-arabesque)`} />
      <rect width={W} height={H} fill={`url(#${id}-light)`} />

      {/* rays from the top center */}
      <g opacity="0.15" fill={goldBright}>
        {Array.from({ length: 18 }, (_, i) => {
          const a = -Math.PI / 2 + (i - 8.5) * 0.11
          const x1 = cx + 96 * Math.cos(a)
          const y1 = 120 + 96 * Math.sin(a)
          const x2 = cx + 520 * Math.cos(a - 0.012)
          const y2 = 120 + 520 * Math.sin(a - 0.012)
          const x3 = cx + 520 * Math.cos(a + 0.012)
          const y3 = 120 + 520 * Math.sin(a + 0.012)
          return <polygon key={i} points={`${x1},${y1} ${x2},${y2} ${x3},${y3}`} />
        })}
      </g>

      {/* illuminated gold frame */}
      <rect x="22" y="22" width={W - 44} height={H - 44} rx="20" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="5" />
      <rect x="34" y="34" width={W - 68} height={H - 68} rx="14" fill="none" stroke={gold} strokeOpacity="0.65" strokeWidth="1.2" />
      <rect x="43" y="43" width={W - 86} height={H - 86} rx="10" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="9" opacity="0.32" />
      <rect x="57" y="57" width={W - 114} height={H - 114} rx="8" fill="none" stroke={`url(#${id}-band)`} strokeWidth="12" />
      <rect x="72" y="72" width={W - 144} height={H - 144} rx="6" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="2" />
      <rect x="81" y="81" width={W - 162} height={H - 162} rx="4" fill="none" stroke={gold} strokeOpacity="0.4" strokeWidth="0.9" strokeDasharray="1 7" strokeLinecap="round" />

      {/* corner ornaments */}
      <g transform="translate(76 76)"><CornerFlourish color={gold} weight={2.4} /></g>
      <g transform="translate(1047 76) scale(-1 1)"><CornerFlourish color={gold} weight={2.4} /></g>
      <g transform="translate(76 718) scale(1 -1)"><CornerFlourish color={gold} weight={2.4} /></g>
      <g transform="translate(1047 718) scale(-1 -1)"><CornerFlourish color={gold} weight={2.4} /></g>

      {/* mihrab arch behind content */}
      <path d="M260 694 V392 C260 248 394 150 561.5 150 C729 150 863 248 863 392 V694" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.8" opacity="0.55" />
      <path d="M276 694 V396 C276 262 401 166 561.5 166 C722 166 847 262 847 396 V694" fill="none" stroke={gold} strokeWidth="0.9" opacity="0.32" />

      {/* hanging lamp at crown */}
      <g transform={`translate(${cx} 96)`}>
        <line x1="0" y1="-34" x2="0" y2="-10" stroke={gold} strokeWidth="1.4" />
        <path d="M-20 0 C-20 -9 -10 -12 0 -12 C10 -12 20 -9 20 0 C20 9 10 14 0 14 C-10 14 -20 9 -20 0 Z" fill="#0a2c1c" stroke={gold} strokeWidth="1.5" />
        <path d="M-7 2 C-4 -4 4 -4 7 2 C4 8 -4 8 -7 2 Z" fill={goldBright} opacity="0.85" />
        <circle cx="0" cy="-24" r="3" fill={gold} />
      </g>

      {/* header */}
      <text x={cx} y="176" textAnchor="middle" fontFamily="'Amiri Quran', 'Amiri', 'Scheherazade New', serif" fontSize="48" fill={goldBright} style={{ direction: 'rtl' }}>
        {data.arabicTitle}
      </text>
      <text x={cx} y="205" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="13" letterSpacing="4.5" fill={gold}>
        {(data.orgName || 'QAREEN').toUpperCase()} · CERTIFICATE OF COMPLETE QUR&apos;AN HIFZ
      </text>

      <g transform={`translate(${cx} 228)`} fill="none" stroke={gold} strokeWidth="1.3" opacity="0.9">
        <path d="M-210 0 H-30" />
        <path d="M30 0 H210" />
        <polygon points={starPoints(0, 0, 15, 6.5, 8)} fill={gold} stroke="none" />
        <circle cx="-54" cy="0" r="2.8" fill={gold} stroke="none" />
        <circle cx="54" cy="0" r="2.8" fill={gold} stroke="none" />
      </g>

      <text x={cx} y="288" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize="45" fontWeight={700} fill={cream}>
        The Noble Qur&apos;an
      </text>
      <text x={cx} y="317" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={goldBright} opacity="0.9">
        {data.subtitle}
      </text>

      <text x={cx} y="368" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="12.5" letterSpacing="1.9" fill={gold} opacity="0.9">
        THIS CERTIFICATE IS PROUDLY PRESENTED TO
      </text>
      <text x={cx} y="436" textAnchor="middle" fontFamily="'Amiri', Georgia, serif" fontSize={nameSize} fontWeight={700} fill="#fffaf0">
        {name}
      </text>
      <path d={`M396 462 C468 476 655 476 727 462`} fill="none" stroke={`url(#${id}-gold)`} strokeWidth="1.8" />
      <g transform={`translate(${cx} 468)`}>
        <polygon points={starPoints(0, 0, 9, 4, 8)} fill={goldBright} />
      </g>

      {footerLines.map((line, i) => (
        <text key={i} x={cx} y={500 + i * 22} textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontSize="14" fill={cream} opacity="0.82">
          {line}
        </text>
      ))}

      <SignatureBlock data={data} y={618} lineColor={gold} textColor={cream} subColor="#d9c188" imgBg="#fbf5e6" align="left" />

      <g textAnchor="end" fontFamily="Georgia, 'Times New Roman', serif">
        <text x="985" y="648" fontSize="11.5" letterSpacing="1.6" fill={gold}>AWARDED</text>
        <text x="985" y="672" fontSize="14" fill={cream}>{formatDate(data.issuedAt)}</text>
        <text x="985" y="702" fontSize="10.5" letterSpacing="1.2" fill={gold}>SERIAL</text>
        <text x="985" y="720" fontSize="12.5" fontFamily="monospace" fill={cream}>{data.serial}</text>
      </g>

      {/* small bottom center seal */}
      <g transform={`translate(${cx} 714)`} opacity="0.85">
        <circle cx="0" cy="0" r="17" fill="none" stroke={gold} strokeWidth="1.2" />
        <circle cx="0" cy="0" r="13" fill="none" stroke={gold} strokeWidth="0.7" strokeDasharray="2 3" />
        <polygon points={starPoints(0, 0, 9, 4, 8)} fill="none" stroke={goldBright} strokeWidth="1" />
      </g>
    </svg>
  )
}

export function CertificateArtwork({
  data,
  className,
  svgRef,
}: {
  data: CertificateArtData
  className?: string
  svgRef?: Ref<SVGSVGElement>
}) {
  const reactId = useId()
  const id = `cert-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}-${data.kind.toLowerCase()}`
  const inner =
    data.kind === 'SURAH' ? (
      <SurahCertificate data={data} id={id} svgRef={svgRef} />
    ) : data.kind === 'JUZ' ? (
      <JuzCertificate data={data} id={id} svgRef={svgRef} />
    ) : (
      <QuranCertificate data={data} id={id} svgRef={svgRef} />
    )
  return <div className={className}>{inner}</div>
}

// ─── Export helpers (PNG / Share) ──────────────────────────────────────────

const FONT_FILES: [family: string, weight: string, url: string][] = [
  ['Amiri', '400', '/fonts/Amiri-Regular.ttf'],
  ['Amiri', '700', '/fonts/Amiri-Bold.ttf'],
  ['Amiri Quran', '400', '/fonts/AmiriQuran-Regular.ttf'],
  ['Scheherazade New', '700', '/fonts/ScheherazadeNew-Bold.ttf'],
]

let fontCssPromise: Promise<string> | null = null

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Could not read file'))
    reader.readAsDataURL(blob)
  })
}

async function getEmbeddedFontCss(): Promise<string> {
  if (!fontCssPromise) {
    fontCssPromise = (async () => {
      const cssParts: string[] = []
      await Promise.all(
        FONT_FILES.map(async ([family, weight, url]) => {
          try {
            const res = await fetch(url)
            if (!res.ok) return
            const dataUrl = await blobToDataUrl(await res.blob())
            cssParts.push(
              `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;src:url("${dataUrl}") format("truetype");}`,
            )
          } catch {
            /* fall back to system serif */
          }
        }),
      )
      return cssParts.join('\n')
    })()
  }
  return fontCssPromise
}

async function inlineSignature(svgClone: SVGSVGElement) {
  const images = Array.from(svgClone.querySelectorAll('image[data-cert-signature]')) as SVGImageElement[]
  await Promise.all(
    images.map(async (img) => {
      const href = img.getAttribute('href') || ''
      if (!href || href.startsWith('data:')) return
      try {
        const res = await fetch(href)
        if (!res.ok) return
        const dataUrl = await blobToDataUrl(await res.blob())
        img.setAttribute('href', dataUrl)
      } catch {
        /* omit inaccessible remote signature */
        img.remove()
      }
    }),
  )
}

export async function certificateSvgToPng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  try {
    await document.fonts?.ready
  } catch {
    /* ignore */
  }
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(W))
  clone.setAttribute('height', String(H))
  await inlineSignature(clone)

  const fontCss = await getEmbeddedFontCss()
  if (fontCss) {
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.textContent = fontCss
    clone.insertBefore(style, clone.firstChild)
  }
  const xml = new XMLSerializer().serializeToString(clone)
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Could not render certificate image'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = W * scale
    canvas.height = H * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not render certificate image'))), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function certificateFilename(data: Pick<CertificateArtData, 'kind' | 'title' | 'serial'>): string {
  const slug = data.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
  return `qareen-hifz-${data.kind.toLowerCase()}-${slug || 'certificate'}-${data.serial}.png`
}

export async function downloadCertificatePng(svg: SVGSVGElement, data: Pick<CertificateArtData, 'kind' | 'title' | 'serial'>): Promise<void> {
  const blob = await certificateSvgToPng(svg)
  const filename = certificateFilename(data)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 8000)
}

export async function shareCertificatePng(
  svg: SVGSVGElement,
  data: Pick<CertificateArtData, 'kind' | 'title' | 'serial'>,
): Promise<'shared' | 'downloaded'> {
  const blob = await certificateSvgToPng(svg)
  const filename = certificateFilename(data)
  const file = new File([blob], filename, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean }
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        files: [file],
        title: `${data.title} — Hifz Certificate`,
        text: `${data.title} · Certificate ${data.serial} · Qareen Hifz`,
      })
      return 'shared'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw e
      // fall through to download
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 8000)
  return 'downloaded'
}
