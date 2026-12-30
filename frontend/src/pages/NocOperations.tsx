import React, { useState, useEffect, useMemo } from 'react'
import { api } from '../services/api'
import { Tower, Alert } from '../types'
import {
  Activity,
  AlertTriangle,
  Clock,
  TrendingUp,
  Percent,
  CheckCircle,
  FileText
} from 'lucide-react'

// Components
import KPICard from '../components/KPICard'
import DataTable, { Column } from '../components/DataTable'
import StatusBadge from '../components/StatusBadge'

// Recharts
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts'

export default function NocOperations() {
  const [towers, setTowers] = useState<Tower[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [commercialTowers, setCommercialTowers] = useState<any[]>([])
  const [trendData, setTrendData] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const loadNocData = async () => {
    try {
      const [towersData, alertsData, commData, slaTrend] = await Promise.all([
        api.get('/api/towers'),
        api.get('/api/alerts'),
        api.get('/api/commercial/towers'),
        api.get('/api/reports/sla?range=7d')
      ])
      setTowers(towersData)
      setAlerts(alertsData)
      setCommercialTowers(commData)

      const mappedTrend = (slaTrend || []).map((t: any) => {
        const dateObj = new Date(t.date)
        const dayStr = dateObj.toLocaleDateString('en-US', { weekday: 'short' })
        return {
          name: dayStr,
          SLA: t.slaPercentage,
          Target: t.targetSla
        }
      })
      setTrendData(mappedTrend)
      setIsLoading(false)
    } catch (err) {
      console.error('Failed to load NOC data:', err)
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadNocData()
  }, [])

  const [resolvingAlertId, setResolvingAlertId] = useState<string | null>(null)
  const [resNotes, setResNotes] = useState('')

  const handleResolveAlert = async (alertId: string, notes: string) => {
    try {
      await api.patch(`/api/alerts/${alertId}/resolve`, { notes })
      setResolvingAlertId(null)
      setResNotes('')
      loadNocData()
    } catch (err) {
      console.error('Failed to resolve alert:', err)
    }
  }

  // Calculate dynamic statistics
  const formattedTableData = useMemo(() => {
    return towers.map(tower => {
      const commMatch = commercialTowers.find(c => c.id === tower.id)
      const slaScore = commMatch ? commMatch.slaPercentage : 100.0
      
      const hasIssues = tower.status === 'CRITICAL' || tower.status === 'OFFLINE'
      const hasWarning = tower.status === 'WARNING'

      return {
        id: tower.id,
        siteCode: tower.siteCode,
        name: tower.name,
        region: tower.region,
        status: tower.status,
        slaScore,
        activeAlerts: alerts.filter(a => a.towerId === tower.id).length
      }
    })
  }, [towers, alerts, commercialTowers])

  // Average compliance rate
  const globalSlaAverage = useMemo(() => {
    if (formattedTableData.length === 0) return 99.5
    const sum = formattedTableData.reduce((acc, curr) => acc + curr.slaScore, 0)
    return parseFloat((sum / formattedTableData.length).toFixed(2))
  }, [formattedTableData])

  // SLA Breaches count
  const breachedCount = useMemo(() => {
    return formattedTableData.filter(t => t.slaScore < 99.5).length
  }, [formattedTableData])

  const columns: Column<any>[] = [
    {
      key: 'siteCode',
      label: 'Site Code',
      sortable: true,
      render: (row) => <span className="num" style={{ fontWeight: 'bold' }}>{row.siteCode}</span>
    },
    { key: 'name', label: 'Site Name', sortable: true },
    { key: 'region', label: 'Region', sortable: true },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />
    },
    {
      key: 'slaScore',
      label: 'Uptime',
      sortable: true,
      render: (row) => (
        <span style={{ fontWeight: 'bold', color: row.slaScore < 99.5 ? 'var(--accent-danger)' : 'var(--accent-success)' }} className="num">
          {row.slaScore}%
        </span>
      )
    },
    {
      key: 'activeAlerts',
      label: 'Active Alarms',
      sortable: true,
      render: (row) => (
        <span style={{ fontWeight: 'bold', color: row.activeAlerts > 0 ? 'var(--accent-danger)' : 'var(--text-secondary)' }}>
          {row.activeAlerts}
        </span>
      )
    }
  ]

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '80vh' }}>
        <h3 className="num" style={{ color: 'var(--text-secondary)' }}>Loading…</h3>
      </div>
    )
  }

  return (
    <div className="page-container">
      {/* SLA metrics cards */}
      <div style={styles.kpiRow}>
        <KPICard
          title="Network uptime"
          value={`${globalSlaAverage}%`}
          trend={{ value: 'Target 99.5%', direction: 'up' }}
          icon={<Percent size={20} />}
          variant="success"
        />
        <KPICard
          title="Sites below target"
          value={breachedCount}
          trend={{ value: `of ${towers.length} sites`, direction: 'neutral' }}
          icon={<AlertTriangle size={20} />}
          variant={breachedCount > 0 ? 'warning' : 'primary'}
          
        />
      </div>

      {/* Charts Grid */}
      <div style={styles.chartsSplit}>
        {/* Availability Line Chart */}
        <div className="card" style={{ flex: 1.2, display: 'flex', flexDirection: 'column' }}>
          <div style={styles.cardHeader}>
            <h3 style={styles.cardTitle}>Network uptime, 7 days</h3>
          </div>

          <div style={styles.chartWrapper}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ left: -15, right: 10, top: 10, bottom: 5 }}>
                <XAxis dataKey="name" style={{ fontSize: '12px', fill: 'var(--text-secondary)' }} />
                <YAxis domain={['dataMin - 1', 100]} unit="%" style={{ fontSize: '12px', fill: 'var(--text-secondary)' }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }} />
                <Area type="monotone" dataKey="SLA" stroke="var(--accent-success)" fillOpacity={0.06} fill="rgba(16,185,129,0.06)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="Target" stroke="var(--accent-danger)" strokeDasharray="3 3" fill="transparent" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Site reliability rankings table */}
      <div className="card">
        <div style={styles.cardHeader}>
          <h3 style={styles.cardTitle}>Uptime by site</h3>
        </div>

        <div style={{ marginTop: '16px' }}>
          <DataTable
            columns={columns}
            data={formattedTableData}
            searchKey="siteCode"
            searchPlaceholder="Filter site code (LUS-...)"
            pageSize={6}
          />
        </div>
      </div>

      {/* Active Field Dispatches ticket list */}
      <div className="card" style={{ marginTop: '20px' }}>
        <div style={styles.cardHeader}>
          <h3 style={styles.cardTitle}>Technicians on site</h3>
          <span style={{ ...styles.cardTag, backgroundColor: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-info)' }} className="num">
            {alerts.filter(a => a.dispatchStatus === 'DISPATCHED').length} active dispatches
          </span>
        </div>

        <div style={{ marginTop: '16px', overflowX: 'auto' }}>
          {alerts.filter(a => a.dispatchStatus === 'DISPATCHED').length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 0', gap: '8px' }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: '14px', fontWeight: 'bold' }}>All dispatched crews completed current tickets. Standard monitoring nominal.</span>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', fontSize: '12px', }}>
                  <th style={{ padding: '10px' }}>Site</th>
                  <th style={{ padding: '10px' }}>Alarm Details</th>
                  <th style={{ padding: '10px' }}>Assigned Technician</th>
                  <th style={{ padding: '10px' }}>Dispatched Time</th>
                  <th style={{ padding: '10px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {alerts.filter(a => a.dispatchStatus === 'DISPATCHED').map(d => (
                  <tr key={d.id} style={{ borderBottom: '1px solid var(--border-subtle)', fontSize: '13.5px' }}>
                    <td style={{ padding: '12px 10px', fontWeight: 'bold' }} className="num">
                      {d.tower?.siteCode || 'SITE'}
                    </td>
                    <td style={{ padding: '12px 10px', color: 'var(--text-primary)' }}>
                      {d.message}
                    </td>
                    <td style={{ padding: '12px 10px', fontWeight: 'bold', color: 'var(--accent-info)' }}>
                      {d.dispatchedTechnician}
                    </td>
                    <td style={{ padding: '12px 10px', color: 'var(--text-secondary)' }}>
                      {d.dispatchedAt ? new Date(d.dispatchedAt).toLocaleString() : 'N/A'}
                    </td>
                    <td style={{ padding: '12px 10px', textAlign: 'right' }}>
                      {resolvingAlertId === d.id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                          <input
                            type="text"
                            placeholder="Enter resolution notes..."
                            value={resNotes}
                            onChange={(e) => setResNotes(e.target.value)}
                            style={{ padding: '4px 8px', fontSize: '12px', borderRadius: 'var(--radius)', border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                          />
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => handleResolveAlert(d.id, resNotes)}
                              style={{ padding: '3px 8px', fontSize: '12px', borderRadius: 'var(--radius)' }}
                            >
                              Submit
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => {
                                setResolvingAlertId(null)
                                setResNotes('')
                              }}
                              style={{ padding: '3px 8px', fontSize: '12px', borderRadius: 'var(--radius)' }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => {
                            setResolvingAlertId(d.id)
                            setResNotes('')
                          }}
                          style={{ padding: '4px 12px', fontSize: '12.5px', borderRadius: 'var(--radius)' }}
                        >
                          Resolve Alarm
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  kpiRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '16px',
    width: '100%'
  },
  ringsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: '16px',
    width: '100%'
  },
  ringCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    gap: '10px'
  },
  ringLabel: {
    fontSize: '12px',
    fontWeight: 'bold',
    color: 'var(--text-secondary)',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: '1px solid var(--border-subtle)',
    paddingBottom: '10px'
  },
  cardTitle: {
    fontSize: '14px',
    fontWeight: 700,
    color: 'var(--text-secondary)',
  },
  cardTag: {
    fontSize: '12px',
    color: 'var(--text-secondary)',
    backgroundColor: 'var(--bg-primary)',
    padding: '2px 8px',
    borderRadius: 'var(--radius)'
  },
  chartsSplit: {
    display: 'flex',
    gap: '20px',
    width: '100%',
    flexWrap: 'wrap'
  },
  chartWrapper: {
    height: '200px',
    marginTop: '16px',
    width: '100%'
  }
}
