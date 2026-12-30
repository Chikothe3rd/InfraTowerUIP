import React, { useState, useEffect, useRef } from 'react'
import { api } from '../services/api'
import { getSocket } from '../services/socket'
import { Tower, Alert } from '../types'
import {
  ShieldAlert,
  Shield,
  ShieldCheck,
  Camera,
  Activity,
  AlertOctagon,
  Clock,
  UserCheck,
  UserX,
  Lock,
  LockOpen
} from 'lucide-react'

// Components
import KPICard from '../components/KPICard'
import StatusBadge from '../components/StatusBadge'

interface CctvFeedProps {
  id: number
  label: string
  motionActive: boolean
  siteCode: string
}

export default function SecurityOperationsCenter() {
  const [towers, setTowers] = useState<Tower[]>([])
  const [selectedTowerId, setSelectedTowerId] = useState<string>('')
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [securityScore, setSecurityScore] = useState(98)
  const [isLoading, setIsLoading] = useState(true)

  // Filter alarm category states
  const [activeTab, setActiveTab] = useState<'ALL' | 'CRITICAL' | 'ACK' | 'RESOLVED'>('ALL')

  // Access Logs mock list (Lusaka node auth swipes)

  const selectedTowerIdRef = useRef(selectedTowerId)
  useEffect(() => {
    selectedTowerIdRef.current = selectedTowerId
  }, [selectedTowerId])

  // 1. Fetch towers list
  useEffect(() => {
    async function loadTowers() {
      try {
        const data = await api.get('/api/towers')
        setTowers(data)
        if (data.length > 0) {
          const defaultSite = data.find((t: Tower) => t.siteCode === 'LUS-CHIB-04') || data[0]
          setSelectedTowerId(defaultSite.id)
        }
      } catch (err) {
        console.error('Failed to load towers list:', err)
      }
    }
    loadTowers()
  }, [])

  // 2. Fetch security alerts for selected tower
  const fetchSecurityData = async () => {
    if (!selectedTowerId) return
    setIsLoading(true)
    try {
      const alertsData = await api.get(`/api/alerts?towerId=${selectedTowerId}`)
      setAlerts(alertsData)
      
      // Calculate active security score based on critical/high alerts
      const activeUnack = alertsData.filter((a: Alert) => !a.isAcknowledged && a.severity === 'CRITICAL').length
      setSecurityScore(Math.max(50, 100 - activeUnack * 15))
      
      setIsLoading(false)
    } catch (err) {
      console.error('Failed to load security alerts:', err)
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchSecurityData()
  }, [selectedTowerId])

  // 3. Socket.io Real-time update binding
  useEffect(() => {
    const socket = getSocket()

    const handleAlert = (data: Alert) => {
      if (data.towerId !== selectedTowerIdRef.current) return
      
      // Add standard alarm trigger
      setAlerts(prev => [data, ...prev])
      
      // Update security score
      if (data.severity === 'CRITICAL') {
        setSecurityScore(score => Math.max(50, score - 15))
      }

    }

    socket.on('alert:new', handleAlert)

    return () => {
      socket.off('alert:new', handleAlert)
    }
  }, [])

  const handleAcknowledge = async (alertId: string) => {
    try {
      await api.patch(`/api/alerts/${alertId}/acknowledge`, {})
      
      // Re-fetch local data to sync acknowledged states
      fetchSecurityData()
    } catch (err) {
      console.error('Acknowledge failed:', err)
    }
  }

  const currentTower = towers.find(t => t.id === selectedTowerId)
  
  // Filter list logic
  const filteredAlerts = alerts.filter(a => {
    // We display intrusion, door status, high temps and fuel thefts as security alerts
    const isSecAlert = ['INTRUSION', 'UNAUTHORIZED_ACCESS', 'FUEL_THEFT', 'SMOKE', 'TEMP_HIGH'].includes(a.type)
    if (!isSecAlert) return false

    if (activeTab === 'CRITICAL') return a.severity === 'CRITICAL' && !a.isAcknowledged
    if (activeTab === 'ACK') return a.isAcknowledged
    if (activeTab === 'RESOLVED') return a.isAcknowledged // acknowledged acts as resolved in dashboard simulation
    return true
  })

  // Count metrics
  const activeAlarmsCount = alerts.filter(a => !a.isAcknowledged).length
  const criticalAlarmsCount = alerts.filter(a => a.severity === 'CRITICAL' && !a.isAcknowledged).length

  return (
    <div className="page-container">
      {/* Site Selector control bar */}
      <div style={styles.controlBar} className="card no-print">
        <div style={styles.selectorGroup}>
          <label style={styles.selectorLabel}>Tower:</label>
          <select
            value={selectedTowerId}
            onChange={(e) => setSelectedTowerId(e.target.value)}
            style={styles.selector}
          >
            {towers.map(t => (
              <option key={t.id} value={t.id}>
                {t.siteCode} — {t.name} ({t.region})
              </option>
            ))}
          </select>
        </div>

        {currentTower && (
          <div style={styles.siteOverviewBadge}>
            <span style={styles.badgeLabel}>Status:</span>
            <StatusBadge status={currentTower.status} />
          </div>
        )}
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
          <h3 className="num" style={{ color: 'var(--text-secondary)' }}>Loading…</h3>
        </div>
      ) : (
        <div style={styles.splitLayout}>
          
          {/* RIGHT COLUMN: SECURITY STATUS & ALARM MANAGER */}
          <div style={styles.rightCol}>
            
            {/* Security KPI stats */}
            <div style={styles.kpiGrid}>
              <KPICard
                title="Security score"
                value={`${securityScore}%`}
                icon={<ShieldCheck size={20} />}
                variant={securityScore > 85 ? 'success' : (securityScore > 65 ? 'warning' : 'danger')}
                subtext="Lower when alarms are open"
              />
              <KPICard
                title="Open alarms"
                value={activeAlarmsCount}
                unit="Loops"
                icon={<ShieldAlert size={20} />}
                variant={criticalAlarmsCount > 0 ? 'danger' : (activeAlarmsCount > 0 ? 'warning' : 'primary')}
                subtext={`${criticalAlarmsCount} Critical Threat levels`}
              />
            </div>

            {/* Centralized Alarm Manager console */}
            <div className="card" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
              <div style={styles.cardHeader}>
                <h3 style={styles.cardTitle}>Security alarms</h3>
                <div style={styles.tabsContainer}>
                  <button type="button" onClick={() => setActiveTab('ALL')} style={{ ...styles.tabBtn, opacity: activeTab === 'ALL' ? 1 : 0.6, fontWeight: activeTab === 'ALL' ? 'bold' : 'normal' }}>ALL</button>
                  <button type="button" onClick={() => setActiveTab('CRITICAL')} style={{ ...styles.tabBtn, opacity: activeTab === 'CRITICAL' ? 1 : 0.6, fontWeight: activeTab === 'CRITICAL' ? 'bold' : 'normal', color: 'var(--accent-danger)' }}>CRITICAL</button>
                  <button type="button" onClick={() => setActiveTab('RESOLVED')} style={{ ...styles.tabBtn, opacity: activeTab === 'RESOLVED' ? 1 : 0.6, fontWeight: activeTab === 'RESOLVED' ? 'bold' : 'normal', color: 'var(--accent-success)' }}>RESOLVED</button>
                </div>
              </div>

              <div style={styles.consoleList}>
                {filteredAlerts.length === 0 ? (
                  <div style={styles.emptyConsole}>
                    <ShieldCheck size={32} color="var(--accent-success)" />
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 'bold', marginTop: '10px' }}>
                      Security loop is quiet. No matches.
                    </span>
                  </div>
                ) : (
                  filteredAlerts.map(evt => (
                    <div key={evt.id} style={{
                      ...styles.consoleItem,
                      borderLeftColor: evt.severity === 'CRITICAL' ? 'var(--accent-danger)' : (evt.severity === 'HIGH' ? 'var(--accent-warning)' : 'var(--accent-info)'),
                      opacity: evt.isAcknowledged ? 0.65 : 1
                    }}>
                      <div style={styles.consoleItemHeader}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {evt.severity === 'CRITICAL' ? <LockOpen size={14} color="var(--accent-danger)" /> : <Lock size={14} color="var(--text-secondary)" />}
                          <span style={{ fontWeight: 'bold', fontSize: '12.5px', color: evt.severity === 'CRITICAL' ? 'var(--accent-danger)' : 'var(--text-primary)' }}>
                            {evt.type} ({evt.severity})
                          </span>
                        </div>
                        <span className="num" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {new Date(evt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: '6px 0', lineHeight: 1.4 }}>{evt.message}</p>
                      
                      {!evt.isAcknowledged && (
                        <button
                          type="button"
                          onClick={() => handleAcknowledge(evt.id)}
                          className="btn btn-secondary"
                          style={{ alignSelf: 'flex-start', padding: '4px 10px', fontSize: '12px', marginTop: '4px' }}
                        >
                          Acknowledge Alarm
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  controlBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 24px',
    flexWrap: 'wrap',
    gap: '16px'
  },
  selectorGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexGrow: 1
  },
  selectorLabel: {
    fontSize: '14px',
    fontWeight: 'bold',
    color: 'var(--text-secondary)'
  },
  selector: {
    padding: '8px 12px',
    borderRadius: 'var(--radius)',
    backgroundColor: 'var(--bg-primary)',
    border: '1px solid var(--border-subtle)',
    color: 'var(--text-primary)',
    outline: 'none',
    width: '100%',
    maxWidth: '360px',
    fontWeight: 'bold'
  },
  siteOverviewBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  badgeLabel: {
    fontSize: '13px',
    color: 'var(--text-secondary)'
  },
  splitLayout: {
    display: 'flex',
    gap: '24px',
    width: '100%',
    flexWrap: 'wrap'
  },
  leftCol: {
    flex: 1.3,
    minWidth: '320px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px'
  },
  rightCol: {
    flex: 1,
    minWidth: '300px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '16px'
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
  cctvGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '12px',
    marginTop: '12px'
  },
  cctvHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '6px 10px',
    backgroundColor: 'rgba(0, 0, 0, 0.4)'
  },
  cctvName: {
    fontSize: '12px',
    color: '#FFFFFF',
    fontWeight: 'bold'
  },
  cctvStatus: {
    fontSize: '12px',
    color: 'var(--accent-danger)',
    fontWeight: 'bold'
  },
  cctvCrosshair: {
    width: '30px',
    height: '30px',
    border: '1px dashed rgba(16, 185, 129, 0.2)',
    borderRadius: '50%'
  },
  cctvTimestamp: {
    position: 'absolute',
    bottom: '8px',
    left: '10px',
    fontSize: '12px',
    color: 'rgba(16, 185, 129, 0.6)'
  },
  accessList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    marginTop: '12px',
    maxHeight: '260px',
    overflowY: 'auto'
  },
  accessItem: {
    padding: '10px 14px',
    backgroundColor: 'var(--bg-primary)',
    borderRadius: 'var(--radius)',
    borderLeft: '4px solid var(--border-subtle)',
    display: 'flex',
    flexDirection: 'column'
  },
  accessItemHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  tabsContainer: {
    display: 'flex',
    gap: '12px'
  },
  tabBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontSize: '12px',
  },
  consoleList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginTop: '12px',
    maxHeight: '380px',
    overflowY: 'auto'
  },
  consoleItem: {
    padding: '12px 16px',
    backgroundColor: 'var(--bg-primary)',
    borderRadius: 'var(--radius)',
    borderLeft: '4px solid var(--border-subtle)',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  consoleItemHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  emptyConsole: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '40px 0'
  }
}
