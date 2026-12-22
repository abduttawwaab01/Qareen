// Generates a shareable ayah image card (canvas) for social/community sharing.

export type ShareCardInput = {
  surahId: number
  ayahNumber: number
  surahName: string
  arabic: string
  translation: string
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

export async function renderAyahShareCard(input: ShareCardInput): Promise<Blob> {
  // Ensure Arabic font is available when possible.
  try { await document.fonts?.ready } catch { /* ignore */ }

  const W = 1080
  const pad = 72
  const textW = W - pad * 2
  const arabic = input.arabic.trim()
  const translation = input.translation.trim()
  const ref = `${input.surahName} · ${input.surahId}:${input.ayahNumber}`

  // Measure first with a temporary canvas.
  const measure = document.createElement('canvas').getContext('2d')!
  measure.font = '48px "Scheherazade New","Amiri","Noto Naskh Arabic",serif'
  const arabicLines = wrapText(measure, arabic, textW)
  measure.font = '30px Inter,system-ui,-apple-system,sans-serif'
  const trLines = translation ? wrapText(measure, translation, textW) : []

  const headerH = 170
  const arabicLineH = 86
  const trLineH = 46
  const footerH = 120
  const boxPad = 44
  const H = Math.max(1080, headerH + boxPad + arabicLines.length * arabicLineH + 28 + (trLines.length ? trLines.length * trLineH + 24 : 0) + boxPad + footerH)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // Background.
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0a3d1f')
  bg.addColorStop(0.55, '#062f18')
  bg.addColorStop(1, '#041f10')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Soft pattern circles.
  ctx.fillStyle = 'rgba(212, 175, 55, 0.06)'
  for (const [cx, cy, r] of [[120, 120, 220], [980, 160, 180], [920, H - 120, 260], [90, H - 180, 160]] as const) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
  }

  // Gold frame.
  ctx.strokeStyle = 'rgba(212,175,55,0.55)'
  ctx.lineWidth = 3
  roundRect(ctx, 36, 36, W - 72, H - 72, 28)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(212,175,55,0.22)'
  ctx.lineWidth = 1.5
  roundRect(ctx, 54, 54, W - 108, H - 108, 22)
  ctx.stroke()

  // Brand.
  ctx.fillStyle = '#d4af37'
  ctx.font = '700 34px Inter,system-ui,-apple-system,sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('QAREEN', W / 2, 110)
  ctx.fillStyle = 'rgba(255,255,255,0.78)'
  ctx.font = '24px Inter,system-ui,-apple-system,sans-serif'
  ctx.fillText('Your companion in Qur’an learning', W / 2, 148)

  // Reference pill.
  const pillText = ref
  ctx.font = '600 24px Inter,system-ui,-apple-system,sans-serif'
  const pillW = Math.min(textW, ctx.measureText(pillText).width + 56)
  const pillX = (W - pillW) / 2
  const pillY = 180
  ctx.fillStyle = 'rgba(212,175,55,0.14)'
  roundRect(ctx, pillX, pillY, pillW, 48, 24)
  ctx.fill()
  ctx.strokeStyle = 'rgba(212,175,55,0.45)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#f2d57e'
  ctx.textAlign = 'center'
  ctx.fillText(pillText, W / 2, pillY + 32)

  // Content card.
  const cardY = 260
  const cardH = H - cardY - 150
  ctx.fillStyle = 'rgba(255,255,255,0.04)'
  roundRect(ctx, pad - 18, cardY, textW + 36, cardH, 24)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.stroke()

  // Arabic.
  ctx.fillStyle = '#f8f3e7'
  ctx.font = '48px "Scheherazade New","Amiri","Noto Naskh Arabic",serif'
  ctx.textAlign = 'center'
  ctx.direction = 'rtl'
  let y = cardY + boxPad + 56
  for (const line of arabicLines) {
    ctx.fillText(line, W / 2, y)
    y += arabicLineH
  }

  // Divider.
  y += 8
  const grad = ctx.createLinearGradient(W / 2 - 180, 0, W / 2 + 180, 0)
  grad.addColorStop(0, 'rgba(212,175,55,0)')
  grad.addColorStop(0.5, 'rgba(212,175,55,0.8)')
  grad.addColorStop(1, 'rgba(212,175,55,0)')
  ctx.strokeStyle = grad
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(W / 2 - 180, y); ctx.lineTo(W / 2 + 180, y); ctx.stroke()
  y += 38

  // Translation.
  if (trLines.length) {
    ctx.direction = 'ltr'
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.font = '30px Inter,system-ui,-apple-system,sans-serif'
    for (const line of trLines) {
      ctx.fillText(line, W / 2, y)
      y += trLineH
    }
  }

  // Footer.
  ctx.direction = 'ltr'
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = '22px Inter,system-ui,-apple-system,sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('Saheeh International translation · qareen.app', W / 2, H - 82)

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not render image'))), 'image/png')
  })
}

export async function shareAyahAsImage(input: ShareCardInput): Promise<'shared' | 'downloaded'> {
  const blob = await renderAyahShareCard(input)
  const file = new File([blob], `qareen-${input.surahId}-${input.ayahNumber}.png`, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean }
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        files: [file],
        title: `Qur'an ${input.surahId}:${input.ayahNumber}`,
        text: `${input.surahName} ${input.surahId}:${input.ayahNumber}`,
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
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 8000)
  return 'downloaded'
}
