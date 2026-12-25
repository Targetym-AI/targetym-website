(() => {
  const script = document.currentScript
  const path = script?.dataset.path
  const endpoint = script?.dataset.endpoint
  const site = script?.dataset.site
  if (!site || !endpoint || (path && location.pathname !== path && !location.pathname.startsWith(path + '/'))) return

  const key = 'attribution:' + site
  const maxAge = 30 * 60 * 1000
  const params = new URLSearchParams(location.search)
  const taggedSource = (params.get('utm_source') || '').toLowerCase()
  const campaignParam = params.get('utm_campaign') || ''
  const linkParam = params.get('utm_content') || ''
  const campaign = /^[a-z0-9-]{1,64}$/.test(campaignParam) && /^hc-[0-9a-f]{16}$/.test(linkParam) ? campaignParam : undefined
  const link = campaign ? linkParam : undefined
  const allowAudience = () => window.hcConsent?.has('audience') === true
  let current
  let pending

  function save(visit) {
    try { sessionStorage.setItem(key, JSON.stringify(visit)) } catch {}
  }

  function activeVisit() {
    if (!allowAudience() || !crypto.randomUUID) return
    if (!current) {
      try { current = JSON.parse(sessionStorage.getItem(key) || 'null') } catch {}
    }
    const source = /^[a-z0-9-]{1,40}$/.test(taggedSource) ? taggedSource : undefined
    const newSource = source && (current?.source !== source || current?.campaign !== campaign || current?.link !== link)
    if (!current || Date.now() - current.started > maxAge || newSource) {
      current = { id: crypto.randomUUID(), source: source || 'unknown', campaign, link, started: Date.now(), sent: false }
      save(current)
    }
    return current
  }

  function measure() {
    const visit = activeVisit()
    if (!visit || visit.sent || pending) return
    pending = fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: visit.id, source: visit.source, campaign: visit.campaign, link: visit.link }),
      keepalive: true,
    }).then(response => {
      if (!response.ok || current !== visit || !allowAudience()) return
      visit.sent = true
      save(visit)
    }).catch(() => {}).finally(() => { pending = undefined })
  }

  window.hcAttribution = {
    visitId() {
      measure()
      return activeVisit()?.id
    },
  }
  document.addEventListener('hc:consent', () => {
    if (allowAudience()) {
      measure()
      return
    }
    current = undefined
    try { sessionStorage.removeItem(key) } catch {}
  })
  window.addEventListener('pageshow', measure)
  measure()
})()
