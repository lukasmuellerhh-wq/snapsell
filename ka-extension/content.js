// Content script — auto-fills the Kleinanzeigen listing form with pending SnapSell item data.
// Injected on pages matching /p-anzeige-aufgeben*.

const CONDITION_MAP = {
  new: 'Neu',
  'like-new': 'Sehr Gut',
  good: 'Sehr Gut',
  fair: 'Gut',
  poor: 'Akzeptabel',
}

let panelEl = null

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  const config = await chrome.storage.local.get(['snapsellUrl', 'token'])

  if (!config.snapsellUrl || !config.token) {
    injectPanel({ state: 'unconfigured' })
    return
  }

  const data = await chrome.runtime.sendMessage({
    type: 'FETCH_DRAFT',
    snapsellUrl: config.snapsellUrl,
    token: config.token,
  })

  if (data.error) {
    injectPanel({ state: 'error', message: data.error })
    return
  }

  if (!data.pending) return // no pending item — stay silent

  // Wait for the form to actually render before showing the panel
  await waitForField('Titel')

  injectPanel({ state: 'ready', item: data.item, snapsellUrl: config.snapsellUrl, token: config.token })
}

// ─── Panel ────────────────────────────────────────────────────────────────────

function injectPanel({ state, item, snapsellUrl, token, message }) {
  if (panelEl) panelEl.remove()

  panelEl = document.createElement('div')
  panelEl.id = 'snapsell-panel'
  Object.assign(panelEl.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    zIndex: '2147483647',
    background: '#fff',
    borderRadius: '16px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
    padding: '16px',
    width: '296px',
    maxHeight: '80vh',
    overflowY: 'auto',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    fontSize: '14px',
    lineHeight: '1.4',
    color: '#111',
  })

  if (state === 'unconfigured') {
    panelEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:22px">📦</span><strong style="font-size:15px">SnapSell</strong>
      </div>
      <p style="color:#666;margin:0 0 12px;font-size:13px">
        Erweiterung noch nicht eingerichtet.<br>Klicke auf das SnapSell-Symbol in der Toolbar.
      </p>
      <button id="ss-close" style="${btnStyle('#f3f4f6','#111')}">Schließen</button>`

  } else if (state === 'error') {
    panelEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:22px">⚠️</span><strong style="font-size:15px">SnapSell</strong>
      </div>
      <p style="color:#dc2626;margin:0 0 12px;font-size:13px">${escHtml(message ?? 'Verbindungsfehler')}</p>
      <button id="ss-close" style="${btnStyle('#f3f4f6','#111')}">Schließen</button>`

  } else {
    // Photo section — shown after fill with download status
    const photoGrid = item.photoUrls?.length
      ? `<div id="ss-photo-section" style="display:none;margin-top:12px">
           <p id="ss-photo-label" style="font-size:12px;font-weight:600;color:#374151;margin:0 0 6px">
             Fotos werden heruntergeladen…
           </p>
           <div style="display:flex;flex-wrap:wrap;gap:5px">
             ${item.photoUrls.map((url, i) => `
               <a href="${snapsellUrl}${escHtml(url)}" target="_blank" download="foto-${i + 1}.jpg">
                 <img src="${snapsellUrl}${escHtml(url)}"
                      style="width:60px;height:60px;object-fit:cover;border-radius:6px;border:1px solid #e5e7eb;display:block"
                      onerror="this.style.display='none'" />
               </a>`).join('')}
           </div>
           <p id="ss-photo-hint" style="font-size:11px;color:#9ca3af;margin:5px 0 0"></p>
         </div>`
      : ''

    panelEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:22px">📦</span>
          <strong style="font-size:15px">SnapSell bereit</strong>
        </div>
        <button id="ss-close" style="background:none;border:none;cursor:pointer;font-size:20px;color:#9ca3af;padding:0;line-height:1">×</button>
      </div>
      <p style="font-weight:600;margin:0 0 2px;font-size:13px">${escHtml(item.title)}</p>
      <p style="color:#666;margin:0 0 12px;font-size:12px">
        €${item.price != null ? Math.round(item.price) : '–'} · ${escHtml(conditionLabel(item.condition))}
      </p>
      <button id="ss-fill-btn" style="${btnStyle('#2563eb','#fff')}">Felder ausfüllen</button>
      ${photoGrid}
      <div id="ss-status" style="margin-top:10px;font-size:12px;color:#666;min-height:16px"></div>`

    panelEl.querySelector('#ss-fill-btn').addEventListener('click', () => {
      fillForm(item, snapsellUrl, token)
    })
  }

  panelEl.querySelector('#ss-close')?.addEventListener('click', () => panelEl.remove())
  document.body.appendChild(panelEl)
}

// ─── Form filling ─────────────────────────────────────────────────────────────

async function fillForm(item, snapsellUrl, token) {
  const btn = document.getElementById('ss-fill-btn')
  const statusEl = document.getElementById('ss-status')
  const setStatus = (msg, color = '#666') => {
    if (statusEl) { statusEl.textContent = msg; statusEl.style.color = color }
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Fülle aus…' }
  setStatus('')

  const missed = []

  // Title — Playwright: getByRole('textbox', { name: 'Titel' })
  setStatus('Titel…')
  const titleEl = findInputByLabel('Titel')
  if (titleEl) reactSet(titleEl, item.title)
  else missed.push('Titel')

  await sleep(300)

  // Description — Playwright: getByRole('textbox', { name: 'Beschreibung' })
  setStatus('Beschreibung…')
  const descEl = findInputByLabel('Beschreibung')
  if (descEl) reactSet(descEl, item.description)
  else missed.push('Beschreibung')

  await sleep(300)

  // Price — Playwright: getByRole('textbox', { name: 'Preis' })
  if (item.price != null) {
    setStatus('Preis…')
    const priceEl = findInputByLabel('Preis')
    if (priceEl) reactSet(priceEl, String(Math.round(item.price)))
  }

  await sleep(300)

  // Condition — button-based dropdown with scrollable-content list
  if (item.condition) {
    setStatus('Zustand…')
    await fillCondition(CONDITION_MAP[item.condition] ?? 'Sehr Gut')
  }

  await sleep(400)

  // Price type — combobox
  if (item.priceType) {
    setStatus('Preistyp…')
    await fillPriceType(item.priceType)
  }

  await sleep(400)

  // Photos — download to Downloads/snapsell-fotos/ via chrome.downloads API
  if (item.photoUrls?.length) {
    setStatus('Fotos werden heruntergeladen…')
    const section = document.getElementById('ss-photo-section')
    if (section) section.style.display = 'block'

    const result = await chrome.runtime.sendMessage({
      type: 'DOWNLOAD_PHOTOS',
      snapsellUrl,
      photoUrls: item.photoUrls,
      itemTitle: item.title,
    })

    const label = document.getElementById('ss-photo-label')
    const hint = document.getElementById('ss-photo-hint')
    if (result?.downloaded > 0) {
      if (label) label.textContent = `${result.downloaded} Foto(s) heruntergeladen`
      if (hint) hint.textContent = `Downloads/snapsell-fotos/${item.title.slice(0, 40)}/ — jetzt im KA-Formular hochladen`
    } else {
      if (label) { label.textContent = 'Fotos konnten nicht heruntergeladen werden'; label.style.color = '#dc2626' }
      if (hint) hint.textContent = 'Einzeln antippen zum manuellen Download'
    }
  }

  // Final status
  await sleep(300)
  if (missed.length > 0) {
    setStatus(`Nicht gefunden: ${missed.join(', ')} — bitte manuell ausfüllen`, '#d97706')
    if (btn) { btn.textContent = 'Erneut versuchen'; btn.disabled = false; btn.style.background = '#d97706' }
  } else if (item.photoUrls?.length) {
    setStatus(`✓ Felder ausgefüllt — Fotos in Downloads/snapsell-fotos/${item.title.slice(0, 40)}/`, '#16a34a')
    if (btn) { btn.textContent = '✓ Felder fertig'; btn.disabled = false; btn.style.background = '#16a34a' }
  } else {
    setStatus('✓ Alles ausgefüllt!', '#16a34a')
    if (btn) { btn.textContent = '✓ Erledigt'; btn.disabled = false; btn.style.background = '#16a34a' }
  }

  chrome.runtime.sendMessage({ type: 'CLEAR_DRAFT', snapsellUrl, token }).catch(() => {})
}

// ─── Field finders ────────────────────────────────────────────────────────────

// Replicates Playwright's getByRole('textbox', { name }) — checks aria-label,
// aria-labelledby, associated <label>, and finally placeholder.
function findInputByLabel(labelText) {
  const q = labelText.toLowerCase()

  for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=file]), textarea')) {
    if (!isVisible(el)) continue

    // aria-label
    const ariaLabel = el.getAttribute('aria-label') || ''
    if (ariaLabel.toLowerCase().includes(q)) return el

    // aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby')
    if (labelledBy) {
      const ref = document.getElementById(labelledBy)
      if (ref && ref.textContent.toLowerCase().includes(q)) return el
    }

    // associated <label> via htmlFor
    if (el.id) {
      const lbl = document.querySelector(`label[for="${el.id}"]`)
      if (lbl && lbl.textContent.toLowerCase().includes(q)) return el
    }

    // placeholder fallback
    const placeholder = el.getAttribute('placeholder') || ''
    if (placeholder.toLowerCase().includes(q)) return el
  }

  // label wrapping or adjacent to input
  for (const lbl of document.querySelectorAll('label')) {
    if (!lbl.textContent.toLowerCase().includes(q)) continue
    // nested input
    const nested = lbl.querySelector('input:not([type=hidden]):not([type=file]), textarea')
    if (nested && isVisible(nested)) return nested
    // next sibling input
    let sib = lbl.nextElementSibling
    while (sib) {
      const found = sib.matches('input:not([type=hidden]):not([type=file]), textarea')
        ? sib
        : sib.querySelector('input:not([type=hidden]):not([type=file]), textarea')
      if (found && isVisible(found)) return found
      sib = sib.nextElementSibling
    }
  }

  return null
}

function isVisible(el) {
  return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)
}

// Triggers React's synthetic onChange by using the native value setter
function reactSet(el, value) {
  const proto = el instanceof HTMLTextAreaElement
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  if (setter) setter.call(el, value)
  else el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

// ─── Condition dropdown ───────────────────────────────────────────────────────

async function fillCondition(conditionText) {
  // Find the Zustand button — look for aria-label or text content
  const btn = findButtonByText(/Zustand|Bitte wählen/i)
  if (!btn) return

  btn.click()
  await sleep(700)

  const scrollable = document.querySelector('[data-testid="scrollable-content"]')
  if (!scrollable) return

  // Find leaf text node matching conditionText exactly
  const option = Array.from(scrollable.querySelectorAll('*')).find(
    el => el.children.length === 0 && el.textContent.trim() === conditionText
  )
  if (!option) return

  option.click()
  await sleep(400)

  const confirmBtn = findButtonByText(/Bestätigen/i)
  if (confirmBtn) confirmBtn.click()
}

// ─── Price type combobox ──────────────────────────────────────────────────────

async function fillPriceType(priceType) {
  // Find price combobox — it's usually the one near the price input or with Preistyp label
  const comboboxes = Array.from(document.querySelectorAll('[role="combobox"]'))
  const priceCombo = comboboxes.find(el => {
    const label = el.getAttribute('aria-label') || ''
    const id = el.id || ''
    return label.toLowerCase().includes('preis') ||
           id.toLowerCase().includes('price') ||
           !!el.closest('[class*="price" i]')
  })
  if (!priceCombo) return

  priceCombo.click()
  await sleep(400)

  const option = Array.from(document.querySelectorAll('[role="option"], li')).find(
    el => el.textContent.trim() === priceType
  )
  if (option) option.click()
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function findButtonByText(pattern) {
  return Array.from(document.querySelectorAll('button, [role="button"]')).find(
    el => pattern.test(el.textContent) && isVisible(el)
  ) || null
}

// Wait for a labelled field to appear (handles React lazy rendering)
async function waitForField(labelText, timeout = 12000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (findInputByLabel(labelText)) return true
    await sleep(400)
  }
  return false
}

function conditionLabel(condition) {
  const map = { new: 'Neu', 'like-new': 'Wie neu', good: 'Gut', fair: 'In Ordnung', poor: 'Stark gebraucht' }
  return map[condition] ?? condition
}

function escHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function btnStyle(bg, color) {
  return `width:100%;background:${bg};color:${color};border:none;border-radius:8px;padding:10px;font-size:14px;font-weight:600;cursor:pointer`
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

init()
