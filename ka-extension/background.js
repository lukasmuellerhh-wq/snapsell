// Service worker — relays API calls to SnapSell on behalf of popup and content script.
// Running fetch here avoids CORS issues that arise when content scripts fetch cross-origin.

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'FETCH_DRAFT') {
    fetchDraft(message.snapsellUrl, message.token)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }))
    return true
  }
  if (message.type === 'CLEAR_DRAFT') {
    clearDraft(message.snapsellUrl, message.token)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }))
    return true
  }
  if (message.type === 'VERIFY_TOKEN') {
    verifyToken(message.snapsellUrl, message.token)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }))
    return true
  }
  if (message.type === 'DOWNLOAD_PHOTOS') {
    downloadPhotos(message.snapsellUrl, message.photoUrls, message.itemTitle)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: err.message }))
    return true
  }
})

async function fetchDraft(snapsellUrl, token) {
  const res = await fetch(`${snapsellUrl}/api/extension/draft`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok && res.status !== 200) {
    const text = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status}${text ? ': ' + text.slice(0, 100) : ''}`)
  }
  return res.json()
}

async function clearDraft(snapsellUrl, token) {
  const res = await fetch(`${snapsellUrl}/api/extension/draft`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function verifyToken(snapsellUrl, token) {
  const res = await fetch(`${snapsellUrl}/api/extension/draft`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return { ok: res.ok, status: res.status }
}

async function downloadPhotos(snapsellUrl, photoUrls, itemTitle) {
  const folder = sanitizeFilename(itemTitle || 'unbekannt').slice(0, 60)
  const ids = []
  for (let i = 0; i < photoUrls.length; i++) {
    const url = snapsellUrl + photoUrls[i]
    const id = await chrome.downloads.download({
      url,
      filename: `snapsell-fotos/${folder}/foto-${i + 1}.jpg`,
      conflictAction: 'uniquify',
    })
    ids.push(id)
  }
  return { downloaded: ids.length }
}

function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim() || 'artikel'
}
