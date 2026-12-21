const serverInput = document.getElementById('serverUrl');
const tokenInput = document.getElementById('authToken');
const captureBtn = document.getElementById('captureBtn');
const statusEl = document.getElementById('status');
const linksWrap = document.getElementById('linksWrap');
const auditLink = document.getElementById('auditLink');
const mockupLink = document.getElementById('mockupLink');

chrome.storage.local.get(['lgaServerUrl', 'lgaToken'], (res) => {
  if (res.lgaServerUrl) serverInput.value = res.lgaServerUrl;
  if (res.lgaToken) tokenInput.value = res.lgaToken;
});

function scrapePage() {
  const html = document.documentElement.innerHTML || '';
  const text = document.body ? document.body.innerText : '';
  const emails = [...new Set((text + ' ' + html).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}/g) || [])]
    .filter((e) => !/\.(png|jpg|svg|webp)$|example\.|sentry|wixpress/i.test(e))
    .slice(0, 3);
  const phones = [...new Set((html.match(/tel:([^"']+)/gi) || []).map((m) => m.replace(/^tel:/i, '').trim()))].slice(0, 3);
  const ig = (html.match(/https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9_.]+/i) || [])[0] || '';
  const fb = (html.match(/https?:\/\/(?:www\.)?facebook\.com\/(?!sharer|plugins)[A-Za-z0-9_.\-/]+/i) || [])[0] || '';
  return {
    name: (document.title || location.hostname).split(/[|\-–]/)[0].trim(),
    website: location.href,
    emails,
    phones,
    socials: { instagram: ig, facebook: fb },
    source: 'Chrome Extension'
  };
}

captureBtn.addEventListener('click', async () => {
  const serverUrl = serverInput.value.trim().replace(/\/+$/, '');
  const token = tokenInput.value.trim();
  chrome.storage.local.set({ lgaServerUrl: serverUrl, lgaToken: token });

  captureBtn.disabled = true;
  captureBtn.textContent = 'Capturing...';
  linksWrap.style.display = 'none';
  statusEl.textContent = 'Extracting business details from current tab...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found');
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrapePage });
    const lead = results?.[0]?.result;
    if (!lead) throw new Error('Could not read page content');

    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch(serverUrl + '/api/leads/import-single', {
      method: 'POST',
      headers,
      body: JSON.stringify({ lead })
    });
    const d = await res.json();
    if (!res.ok || !d.ok) throw new Error(d.error || 'Import failed');

    statusEl.textContent = `✔ Captured "${lead.name}" to CRM!`;
    if (d.auditUrl) auditLink.href = d.auditUrl;
    if (d.mockupUrl) mockupLink.href = d.mockupUrl;
    linksWrap.style.display = 'flex';
  } catch (err) {
    statusEl.textContent = '⚠ ' + err.message;
  } finally {
    captureBtn.disabled = false;
    captureBtn.textContent = '⚡ Capture Current Page to CRM';
  }
});
