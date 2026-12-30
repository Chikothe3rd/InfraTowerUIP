/**
 * Demo mode: answers the same requests as the Express backend, from made-up data in memory.
 * It lets the hosted site work without a server. Set VITE_API_URL to use the real backend.
 * Changes such as acknowledging an alert last until the page is reloaded.
 */
import type { Alert, AuditLog, PowerSource, Telemetry, Tower, User } from '../types'

const HOUR = 3_600_000
const DAYS_OF_HISTORY = 30
const TARGET_SLA = 99.5
const RUNNING_COST = 1800
const PASSWORD = 'infratel2026' // the published demo password, also used by the backend

const SITES: [string, string, number, number, string][] = [
  ['LUS-MAND-01', 'Manda Hill Commercial Exchange', -15.391, 28.312, 'Lusaka Central'],
  ['LUS-WOOD-02', 'Woodlands Retail Relay', -15.441, 28.328, 'Lusaka South-East'],
  ['LUS-KBLG-03', 'Kabwata Market Core', -15.435, 28.296, 'Lusaka South'],
  ['LUS-CHIB-04', 'Chibolya Industrial Tower', -15.428, 28.273, 'Lusaka West'],
  ['LUS-NMD-05', 'Northmead Residential Spine', -15.397, 28.299, 'Lusaka Central'],
  ['LUS-OLYM-07', 'Olympia Park Extension', -15.385, 28.319, 'Lusaka North-East'],
  ['LUS-MATR-09', 'Matero Substation Tower', -15.368, 28.261, 'Lusaka North-West'],
  ['LUS-CHLN-10', 'Chilenje South Secondary', -15.452, 28.318, 'Lusaka South-East'],
  ['LUS-CHLS-12', 'Chelstone Hospital Base', -15.362, 28.375, 'Lusaka East'],
  ['LUS-IBEX-14', 'Ibex Hill Mast', -15.421, 28.368, 'Lusaka East'],
  ['LUS-MAK-21', 'Makeni Mall Core Tower', -15.465, 28.252, 'Lusaka Outer South'],
  ['LUS-KAFR-22', 'Kafue Road Transit Mast', -15.485, 28.272, 'Lusaka South'],
]

/** Small seeded generator, so everyone sees the same demo data. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}
const round = (n: number, places = 1) => Number(n.toFixed(places))
const isUp = (t: Telemetry) => t.gridPower > 0 || t.solarPower > 0 || t.generatorRunning
const sourceOf = (t: Telemetry): PowerSource => (t.generatorRunning ? 'GENERATOR' : t.solarPower > t.gridPower ? 'SOLAR' : 'GRID')

interface Site extends Tower { history: Telemetry[] }

function buildSite([siteCode, name, latitude, longitude, region]: (typeof SITES)[number], n: number): Site {
  const random = seeded(n * 7919 + 13)
  const id = `tower-${n + 1}`
  const now = Date.now()
  const history: Telemetry[] = []
  let fuel = 62 + random() * 34
  let outage = 0
  for (let h = DAYS_OF_HISTORY * 24; h >= 0; h -= 2) {
    const time = new Date(now - h * HOUR)
    const hour = time.getHours()
    if (outage > 0) outage--
    else if (random() < 0.035) outage = 1 + Math.floor(random() * 3)
    const solar = hour > 6 && hour < 18 ? Math.sin(((hour - 6) / 12) * Math.PI) * (4 + random() * 3) : 0
    const gridOn = outage === 0
    const failed = siteCode === 'LUS-CHIB-04' && h > 40 && h < 48 // the generator did not start
    const running = !gridOn && solar < 2 && !failed
    if (running) fuel -= 0.8
    if (fuel < 25) fuel = 96 // refuelled
    if (siteCode === 'LUS-WOOD-02' && h === 4) fuel = Math.max(26, fuel - 15)
    const grid = gridOn && !failed ? 5 + random() * 2 : 0
    const generator = running ? 7 + random() * 1.5 : 0
    const ambient = 21 + Math.sin(((hour - 8) / 24) * 2 * Math.PI) * 6 + random() * 2
    history.push({
      id: `${id}-${h}`, towerId: id, timestamp: time.toISOString(),
      gridPower: round(grid, 2), solarPower: failed ? 0 : round(solar, 2), generatorPower: round(generator, 2),
      fuelLevel: round(fuel), ambientTemp: round(ambient), equipmentTemp: round(ambient + (grid + solar + generator) * 1.8),
      humidity: round(50 + Math.sin((hour / 24) * 2 * Math.PI) * 15 + random() * 5),
      doorStatus: siteCode === 'LUS-CHIB-04' && h === 2, smokeDetected: false, generatorRunning: running,
      motionDetected: siteCode === 'LUS-CHIB-04' && h === 2, batterySoH: round(98.5 - ((DAYS_OF_HISTORY * 24 - h) / 720) * 1.5 - random() * 0.2, 2),
    })
  }
  const tenants = ['Operator A', 'Operator B', 'Operator C'].slice(0, 1 + Math.floor(random() * 3)).map((clientName, i) => ({
    id: `${id}-tenant-${i}`, towerId: id, clientName, monthlyRevenue: 3500 + Math.floor(random() * 3000),
    contractStart: '2024-01-01T00:00:00.000Z', contractEnd: '2027-12-31T00:00:00.000Z', isActive: true,
  }))
  const latest = history[history.length - 1]
  const createdAt = history[0].timestamp
  return {
    id, siteCode, name, latitude, longitude, region, history, tenants, tenantCount: tenants.length, latestTelemetry: latest,
    status: 'ONLINE', powerSource: sourceOf(latest), fuelLevel: latest.fuelLevel, createdAt,
    upSince: new Date(now - (3 + random() * 10) * 24 * HOUR).toISOString(),
  }
}

const towers = SITES.map(buildSite)
const audit: AuditLog[] = []
const schedules: any[] = []
let user: User | null = JSON.parse(localStorage.getItem('infratel_user') || 'null')

const site = (code: string) => towers.find(t => t.siteCode === code)!
function makeAlert(id: string, code: string, type: Alert['type'], severity: Alert['severity'], message: string, hoursAgo: number): Alert {
  const t = site(code)
  return { id, towerId: t.id, type, severity, message, isAcknowledged: false, dispatchStatus: 'PENDING', createdAt: new Date(Date.now() - hoursAgo * HOUR).toISOString(), tower: { siteCode: t.siteCode, name: t.name } }
}
const alerts: Alert[] = [
  makeAlert('alert-1', 'LUS-CHIB-04', 'UNAUTHORIZED_ACCESS', 'CRITICAL', 'Site door opened during restricted hours and motion was detected.', 2),
  makeAlert('alert-2', 'LUS-WOOD-02', 'FUEL_THEFT', 'HIGH', 'Fuel fell by 15% within two hours while the generator was off.', 4),
  makeAlert('alert-3', 'LUS-MATR-09', 'TEMP_HIGH', 'MEDIUM', 'Equipment cabinet reached 52.3°C. Check the cooling unit.', 9),
  makeAlert('alert-4', 'LUS-KAFR-22', 'POWER_SWITCH', 'LOW', 'Grid power was lost and the site switched to its generator.', 20),
]
site('LUS-CHIB-04').status = 'CRITICAL'
site('LUS-WOOD-02').status = 'CRITICAL'
site('LUS-MATR-09').status = 'WARNING'

function log(action: string, targetId: string | null, details: string) {
  audit.unshift({ id: `log-${audit.length + 1}`, userId: user?.userId ?? '', username: user?.username ?? '', role: user?.role ?? '', action, targetId, details, createdAt: new Date().toISOString() })
}
function fail(message: string): never { throw new Error(message) }
const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt)
const publicTower = ({ history: _history, ...tower }: Site) => tower
const findTower = (id: string) => towers.find(t => t.id === id) ?? fail('Tower site not found')

const RANGES: Record<string, number> = { '1d': 1, '24h': 1, '7d': 7, '30d': 30, '90d': 90, '365d': 365 }
function readings(params: URLSearchParams) {
  const id = params.get('towerId')
  const from = Date.now() - (RANGES[params.get('range') ?? ''] ?? 7) * 24 * HOUR
  return towers.filter(t => !id || id === 'all' || t.id === id).flatMap(t => t.history).filter(t => Date.parse(t.timestamp) >= from)
}
function group(rows: Telemetry[], key: (t: Telemetry) => string) {
  const groups = new Map<string, Telemetry[]>()
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r])
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
}
const day = (t: Telemetry) => t.timestamp.slice(0, 10)
const percent = (rows: Telemetry[], test: (t: Telemetry) => boolean, places = 1) => (rows.length ? round((100 * rows.filter(test).length) / rows.length, places) : 0)

function commercial() {
  return towers.map(t => {
    const tenants = t.tenants ?? []
    const monthlyRevenue = tenants.reduce((sum, x) => sum + x.monthlyRevenue, 0)
    const slaPercentage = percent(t.history, isUp, 2)
    const isSlaBreached = slaPercentage < TARGET_SLA
    return {
      id: t.id, name: t.name, siteCode: t.siteCode, region: t.region, status: t.status, tenantsCount: tenants.length,
      tenants: tenants.map(x => x.clientName), tenancyRatio: tenants.length, monthlyRevenue, operationalCost: RUNNING_COST,
      profit: monthlyRevenue - RUNNING_COST, slaPercentage, isSlaBreached, penaltyExposure: isSlaBreached ? round(monthlyRevenue * 0.1, 2) : 0,
    }
  }).sort((a, b) => b.monthlyRevenue - a.monthlyRevenue)
}

function commercialSummary() {
  const rows = commercial()
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((total, r) => total + pick(r), 0)
  return {
    totalRevenue: sum(r => r.monthlyRevenue), totalOperationalCost: sum(r => r.operationalCost), totalProfit: sum(r => r.profit),
    totalActiveTenants: sum(r => r.tenantsCount), averageTenancyRatio: round(sum(r => r.tenancyRatio) / rows.length, 2),
    underutilizedSites: rows.filter(r => r.tenantsCount < 2).length, slaPenaltyExposure: round(sum(r => r.penaltyExposure), 2),
    breachingTowersCount: rows.filter(r => r.isSlaBreached).length,
  }
}

function insights() {
  const share = (s: Tower['status']) => towers.filter(t => t.status === s).length / towers.length
  const globalRiskScore = Math.max(10, Math.round(100 - share('OFFLINE') * 40 - share('CRITICAL') * 20 - share('WARNING') * 10))
  const advice: Partial<Record<Alert['type'], [string, string, string, number]>> = {
    FUEL_THEFT: ['SECURITY', 'Possible fuel theft', 'Fuel dropped while the generator was off. Send someone to check the tank and the site log.', 98],
    UNAUTHORIZED_ACCESS: ['SECURITY', 'Door opened after hours', 'No visit was booked. Ask the guard to check the site.', 95],
    TEMP_HIGH: ['EQUIPMENT', 'Cabinet is overheating', 'The day is mild, so a blocked filter is likely. Clean the cooling fans within 48 hours.', 87],
  }
  const recommendations = [
    ...alerts.filter(a => !a.isAcknowledged && advice[a.type]).map(a => {
      const [category, title, message, confidence] = advice[a.type]!
      return { id: `rec-${a.id}`, siteCode: a.tower!.siteCode, category, severity: a.severity, title: `${title} at ${a.tower!.siteCode}`, message, confidence }
    }),
    ...commercial().filter(t => t.isSlaBreached).map(t => ({
      id: `rec-sla-${t.id}`, siteCode: t.siteCode, category: 'SLA_RISK', severity: 'HIGH', title: `${t.siteCode} is below its uptime target`,
      message: `Uptime is ${t.slaPercentage}% against a target of ${TARGET_SLA}%. Check why the generator did not start during the last outage.`, confidence: 94,
    })),
  ]
  const chance = (t: Site) => (t.status === 'CRITICAL' ? 75 : t.status === 'WARNING' ? 35 : 5)
  const revenue = commercialSummary().totalRevenue
  const month = (i: number) => new Date(new Date().getFullYear(), new Date().getMonth() + i, 1).toLocaleString('en', { month: 'short' })
  return {
    globalRiskScore, healthIndicator: globalRiskScore > 85 ? 'OPTIMAL' : globalRiskScore > 65 ? 'ELEVATED_RISK' : 'CRITICAL_PROTOCOL', recommendations,
    predictions: {
      equipmentFailureProbability: towers.map(t => ({ siteCode: t.siteCode, name: t.name, probability: chance(t), suggestedServiceDate: new Date(Date.now() + (95 - chance(t)) * 24 * HOUR).toISOString().slice(0, 10) })).sort((a, b) => b.probability - a.probability).slice(0, 5),
      fuelDemandForecast: towers.map(t => ({ siteCode: t.siteCode, currentLevel: t.fuelLevel, daysUntilDepletion: Math.round(t.fuelLevel / 2), recommendedRefuelQtyLiters: Math.round((100 - t.fuelLevel) * 12), weeklyRequirement: 168 })).sort((a, b) => a.daysUntilDepletion - b.daysUntilDepletion).slice(0, 5),
      revenueForecasting: [0, 1, 2, 3, 4, 5].map(i => ({ month: month(i), actual: i ? null : revenue, predicted: Math.round(revenue * 1.03 ** i) })),
      slaRiskIndex: towers.map(t => ({ siteCode: t.siteCode, risk: t.status === 'CRITICAL' ? 'HIGH' : t.status === 'WARNING' || t.fuelLevel < 30 ? 'MEDIUM' : 'LOW', probability: chance(t), impactScore: Math.round((t.tenants?.length ?? 0) * 2.5) })).sort((a, b) => b.probability - a.probability).slice(0, 5),
    },
  }
}

/** Keyword rules, the same idea as the backend route. There is no language model behind this. */
function ask(question: string) {
  const q = question.toLowerCase()
  const code = q.match(/lus-[a-z]+-\d+/)?.[0].toUpperCase()
  const answer = (text: string, data: any[], suggestion: string) => ({ query: question, responseText: text, matchingData: data, suggestion })
  const rows = (list: Site[]) => list.map(t => ({ siteCode: t.siteCode, name: t.name, status: t.status, fuelLevel: `${t.fuelLevel}%` }))
  if (code) {
    const t = towers.find(x => x.siteCode === code)
    return t ? answer(`**${t.siteCode}** (${t.name}) is ${t.status.toLowerCase()} on ${t.powerSource.toLowerCase()} power, with ${percent(t.history, isUp, 2)}% uptime over 30 days.`, rows([t]), 'Open the tower page for its full history.')
      : answer(`No tower has the code ${code}.`, [], 'Codes look like LUS-WOOD-02.')
  }
  if (/theft|stolen|steal/.test(q)) {
    const open = alerts.filter(a => a.type === 'FUEL_THEFT' && !a.isAcknowledged)
    return answer(open.length ? `**${open.length}** open fuel theft alert.` : 'No fuel theft alerts are open.', open.map(a => ({ siteCode: a.tower!.siteCode, severity: a.severity, details: a.message })), open.length ? 'Send someone to check the tank.' : 'Nothing to do.')
  }
  if (/fuel|diesel/.test(q)) return answer(`The average fuel level is **${round(towers.reduce((s, t) => s + t.fuelLevel, 0) / towers.length)}%**. These sites are lowest:`, rows([...towers].sort((a, b) => a.fuelLevel - b.fuelLevel).slice(0, 5)), 'Plan refuelling for the lowest sites first.')
  if (/technician|dispatch/.test(q)) {
    const out = alerts.filter(a => a.dispatchStatus === 'DISPATCHED')
    return answer(out.length ? `**${out.length}** technician out on site.` : 'No technicians are out on site.', out.map(a => ({ siteCode: a.tower!.siteCode, technician: a.dispatchedTechnician, alarm: a.type })), 'You can send a technician from an alert.')
  }
  if (/sla|uptime|breach|penalty/.test(q)) {
    const low = commercial().filter(t => t.isSlaBreached)
    return answer(`**${low.length}** site${low.length === 1 ? ' is' : 's are'} below the ${TARGET_SLA}% uptime target.`, low.map(t => ({ siteCode: t.siteCode, uptime: `${t.slaPercentage}%`, penalty: `$${t.penaltyExposure}` })), 'Look at generator starts during recent outages.')
  }
  if (/offline|down|critical|alert|problem|attention/.test(q)) {
    const bad = towers.filter(t => t.status !== 'ONLINE')
    return answer(bad.length ? `**${bad.length}** sites need attention.` : 'Every site is online with no open problems.', rows(bad), bad.length ? 'Start with the critical sites.' : 'Nothing to do.')
  }
  return answer('I can answer questions about fuel, theft, uptime, technicians and sites with problems.', [], 'Try "Which sites need attention?" or a code such as LUS-WOOD-02.')
}

const needAdmin = () => { if (user?.role !== 'ADMIN') fail('Only an administrator can do that') }

function changeAlert(id: string, action: string, body: any): Alert {
  const alert = alerts.find(a => a.id === id) ?? fail('Alert not found')
  const now = new Date().toISOString()
  const code = alert.tower!.siteCode
  if (action === 'dispatch') {
    if (!body.technician) fail('Technician name is required')
    Object.assign(alert, { dispatchStatus: 'DISPATCHED', dispatchedTechnician: body.technician, dispatchedAt: now })
    log('ALERT_DISPATCHED', id, `Sent ${body.technician} to ${code}`)
    return { ...alert }
  }
  if (action === 'resolve') {
    if (!body.notes) fail('Resolution notes are required')
    Object.assign(alert, { dispatchStatus: 'RESOLVED', resolvedAt: now, resolutionNotes: body.notes })
  }
  Object.assign(alert, { isAcknowledged: true, acknowledgedBy: user?.username, acknowledgedAt: now })
  log(action === 'resolve' ? 'ALERT_RESOLVED' : 'ALERT_ACKNOWLEDGED', id, `${alert.type} at ${code}${body?.notes ? `: ${body.notes}` : ''}`)
  const tower = findTower(alert.towerId)
  if (!alerts.some(a => a.towerId === tower.id && !a.isAcknowledged)) tower.status = 'ONLINE'
  return { ...alert }
}

function report(name: string, params: URLSearchParams) {
  const rows = readings(params)
  const range = params.get('range')
  switch (name) {
    case 'uptime': return group(rows, day).map(([date, r]) => {
      const uptimePercentage = percent(r, isUp, 2), uptimeHrs = round(uptimePercentage * 0.24)
      return { date, uptimePercentage, uptimeHrs, downtimeHrs: round(24 - uptimeHrs) }
    })
    case 'sla': return group(rows, day).map(([date, r]) => ({ date, slaPercentage: percent(r, isUp, 2), targetSla: TARGET_SLA }))
    case 'power': return (['GRID', 'SOLAR', 'GENERATOR'] as const).map(s => ({ name: s[0] + s.slice(1).toLowerCase(), value: percent(rows, t => isUp(t) && sourceOf(t) === s) }))
    case 'power-history': return group(rows, t => (range === '1d' ? `${t.timestamp.slice(0, 13).replace('T', ' ')}:00` : range === '365d' ? t.timestamp.slice(0, 7) : day(t)))
      .map(([date, r]) => ({ date, Grid: percent(r, t => isUp(t) && sourceOf(t) === 'GRID'), Solar: percent(r, t => sourceOf(t) === 'SOLAR'), Generator: percent(r, t => t.generatorRunning) }))
    case 'fuel': return group(rows, day).map(([date, r]) => {
      const generatorHours = round((r.filter(t => t.generatorRunning).length / r.length) * 24)
      const id = params.get('towerId')
      return { date, generatorHours, fuelConsumedLiters: round(generatorHours * 2), thefts: alerts.filter(a => a.type === 'FUEL_THEFT' && a.createdAt.startsWith(date) && (!id || id === 'all' || a.towerId === id)).length }
    })
    case 'power-metrics': {
      const totalSolarKwh = round(rows.reduce((s, t) => s + t.solarPower * 2, 0)), totalGenHours = rows.filter(t => t.generatorRunning).length * 2
      return { totalSolarKwh, totalGenHours, co2SavedKg: round(totalSolarKwh * 0.85), dieselConsumedLiters: totalGenHours * 2, co2ProducedKg: round(totalGenHours * 2 * 2.68) }
    }
    case 'schedules': return schedules
    default: return fail('Unknown report')
  }
}

export async function demoRequest(path: string, method: string, body: any = {}): Promise<any> {
  const url = new URL(path, 'http://demo')
  const [area, id, action] = url.pathname.replace('/api/', '').split('/')
  if (area === 'auth') {
    const name = String(body.username ?? '').toLowerCase()
    if (!['operator', 'admin'].includes(name) || body.password !== PASSWORD) fail('Invalid username or password')
    user = { userId: `${name}-demo`, username: name, role: name === 'admin' ? 'ADMIN' : 'OPERATOR' }
    log('LOGIN', null, 'Signed in to the demo')
    return { token: 'demo', user }
  }
  if (!user) fail('Sign in first')
  if (area === 'towers') {
    if (!id) return towers.map(publicTower)
    const tower = findTower(id)
    if (action === 'config') {
      needAdmin()
      for (const key of ['name', 'status', 'powerSource'] as const) if (body[key] !== undefined) (tower as any)[key] = body[key]
      if (body.fuelLevel !== undefined) tower.fuelLevel = Number(body.fuelLevel)
      log('TOWER_CONFIG_UPDATED', id, `Changed settings for ${tower.siteCode}`)
      return publicTower(tower)
    }
    if (method === 'POST') {
      const reset = action === 'remote-reset'
      log(reset ? 'REMOTE_BREAKER_RESET' : 'REMOTE_GENERATOR_CRANK_TEST', id, `Demo command for ${tower.siteCode}`)
      return { status: 'SUCCESS', message: `Demo only: ${reset ? 'the breaker reset' : 'the generator test'} for ${tower.siteCode} was logged.` }
    }
    if (action === 'telemetry') return tower.history.filter(t => Date.parse(t.timestamp) >= Date.now() - (RANGES[url.searchParams.get('range') ?? ''] ?? 1) * 24 * HOUR)
    if (action === 'power-timeline') {
      const week = tower.history.slice(-84).map(t => ({ timestamp: t.timestamp, source: sourceOf(t) }))
      return week.filter((t, i) => i === 0 || t.source !== week[i - 1].source)
    }
    return { ...publicTower(tower), alerts: alerts.filter(a => a.towerId === id).sort(newestFirst) }
  }
  if (area === 'alerts') {
    if (method === 'PATCH') return changeAlert(id, action, body)
    const seen = url.searchParams.get('isAcknowledged'), towerId = url.searchParams.get('towerId')
    return alerts.filter(a => (seen === null || String(a.isAcknowledged) === seen) && (!towerId || a.towerId === towerId)).sort(newestFirst).map(a => ({ ...a }))
  }
  if (area === 'commercial') return id === 'summary' ? commercialSummary() : commercial()
  if (area === 'ai') return id === 'insights' ? insights() : ask(String(body.query ?? ''))
  if (area === 'audit-log') { needAdmin(); return [...audit] }
  if (area === 'reports') {
    if (method === 'POST') {
      const saved = { id: `schedule-${schedules.length + 1}`, isActive: true, towerId: 'all', ...body, createdAt: new Date().toISOString() }
      schedules.unshift(saved)
      log('REPORT_SCHEDULED', saved.id, `Demo schedule: ${body.category}, ${body.interval}. No email is sent.`)
      return saved
    }
    return report(id, url.searchParams)
  }
  return fail('Not available in the demo')
}
