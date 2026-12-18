// Render the user guide HTML to PDF with Chromium (matches @page 720px 1020px).
import { chromium } from 'playwright'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto('file:///home/z/my-project/download/Qareen-User-Guide.html', { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.pdf({
  path: '/home/z/my-project/download/Qareen-User-Guide.pdf',
  width: '720px',
  height: '1020px',
  printBackground: true,
  pageRanges: '',
})
await browser.close()
console.log('PDF rendered')
