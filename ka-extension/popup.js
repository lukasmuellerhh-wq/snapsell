document.addEventListener('DOMContentLoaded', async () => {
  const urlInput = document.getElementById('snapsell-url')
  const tokenInput = document.getElementById('token')
  const saveBtn = document.getElementById('save-btn')
  const status = document.getElementById('status')

  // Load saved settings
  const config = await chrome.storage.local.get(['snapsellUrl', 'token'])
  if (config.snapsellUrl) urlInput.value = config.snapsellUrl
  if (config.token) tokenInput.value = config.token

  saveBtn.addEventListener('click', async () => {
    const snapsellUrl = urlInput.value.trim().replace(/\/$/, '')
    const token = tokenInput.value.trim()

    if (!snapsellUrl || !token) {
      setStatus('Bitte beide Felder ausfüllen.', 'err')
      return
    }

    saveBtn.disabled = true
    saveBtn.textContent = 'Verbinde…'
    setStatus('', '')

    const result = await chrome.runtime.sendMessage({
      type: 'VERIFY_TOKEN',
      snapsellUrl,
      token,
    })

    saveBtn.disabled = false
    saveBtn.textContent = 'Einstellungen speichern'

    if (result.error) {
      setStatus(`Verbindungsfehler: ${result.error}`, 'err')
      return
    }
    if (result.status === 401) {
      setStatus('Token ungültig – bitte prüfen.', 'err')
      return
    }
    if (!result.ok && result.status !== 200) {
      setStatus(`Fehler: HTTP ${result.status}`, 'err')
      return
    }

    await chrome.storage.local.set({ snapsellUrl, token })
    setStatus('✓ Gespeichert & verbunden!', 'ok')
  })

  function setStatus(text, type) {
    status.textContent = text
    status.className = 'status' + (type ? ' ' + type : '')
  }
})
