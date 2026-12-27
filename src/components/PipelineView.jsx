import { useEffect, useState } from 'react'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString()
}

function jobId(pipelineId, stageName) {
  return `${pipelineId}-${stageName}`
}

function pipelineIdFromHash() {
  if (window.location.hash.startsWith('#/projects/') || window.location.hash.startsWith('#/pipelines/')) {
    if (window.location.hash.startsWith('#/projects/')) return null
  }
  const match = window.location.hash.match(/^#\/pipelines\/([^/]+)\/jobs\/(.+)$/)
  if (match) return null
  const pipelineMatch = window.location.hash.match(/^#\/pipelines\/([^/]+)$/)
  return pipelineMatch ? decodeURIComponent(pipelineMatch[1]) : ''
}

function projectIdFromHash() {
  const match = window.location.hash.match(/^#\/projects\/(.+)$/)
  return match ? decodeURIComponent(match[1]) : ''
}

function InfoButton({ label, children }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="info-wrap">
      <button type="button" className="info-button" aria-label={`About ${label}`} aria-expanded={open}
        onClick={() => setOpen((value) => !value)}>i</button>
      {open && <span className="info-popover" role="dialog" aria-label={`${label} information`}>{children}</span>}
    </span>
  )
}

function jobRouteFromHash() {
  const match = window.location.hash.match(/^#\/pipelines\/([^/]+)\/jobs\/(.+)$/)
  if (!match) return null
  return { pipelineId: decodeURIComponent(match[1]), stageName: decodeURIComponent(match[2]) }
}

function pipelineIdFromHashLegacy() {
  const match = window.location.hash.match(/^#\/pipelines\/(.+)$/)
  return match ? decodeURIComponent(match[1]) : ''
}

export default function PipelineView() {
  const [route, setRoute] = useState(() => ({ pipelineId: pipelineIdFromHash(), job: jobRouteFromHash(), projectId: projectIdFromHash() }))

  useEffect(() => {
    const update = () => setRoute({ pipelineId: pipelineIdFromHash(), job: jobRouteFromHash(), projectId: projectIdFromHash() })
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  if (route.projectId) return <ProjectDetail pipelineId={route.projectId} />
  if (route.job) return <JobDetail pipelineId={route.job.pipelineId} stageName={route.job.stageName} />
  return route.pipelineId ? <PipelineDetail pipelineId={route.pipelineId} /> : <PipelineHome />
}

function PipelineHome() {
  const [pipelines, setPipelines] = useState([])
  const [error, setError] = useState('')
  const [showStart, setShowStart] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  async function load() {
    try {
      const response = await fetch('/api/pipelines')
      if (!response.ok) throw new Error(`Pipeline API unavailable (${response.status})`)
      setPipelines(await response.json())
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 3000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <section className="pipeline-home">
      <div className="pipeline-home-toolbar">
        <h2>Pipelines</h2>
        <div className="pipeline-home-actions">
          <button type="button" className="refresh-button" onClick={load} aria-label="Refresh pipelines" title="Refresh pipelines">
            ↻
          </button>
          <button type="button" onClick={() => setShowStart(true)}>Start pipeline</button>
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {showStart && <StartPipeline onClose={() => setShowStart(false)} onStarted={load} />}
      <section className="pipeline-summary-cards">
        <div><span>Total</span><strong>{pipelines.length}</strong></div>
        <div><span>Running</span><strong>{pipelines.filter((p) => p.status === 'RUNNING').length}</strong></div>
        <div><span>Successful</span><strong>{pipelines.filter((p) => p.status === 'SUCCESS').length}</strong></div>
        <div><span>Failed</span><strong>{pipelines.filter((p) => p.status === 'FAILED').length}</strong></div>
      </section>
      <div className="pipeline-filters">
        <input aria-label="Search pipelines" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Pipeline ID or branch" />
        <select aria-label="Filter status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="RUNNING">Running</option>
          <option value="SUCCESS">Successful</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>
      <div className="panel pipeline-table-panel">
        <table className="pipeline-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>PipelineId</th>
              <th>Status</th>
              <th>ScanDate</th>
            </tr>
          </thead>
          <tbody>
            {pipelines.filter((pipeline) =>
              (statusFilter === 'ALL' || pipeline.status === statusFilter)
              && `${pipeline.pipelineId} ${pipeline.branch}`.toLowerCase().includes(search.toLowerCase())
            ).map((pipeline) => (
              <tr key={pipeline.pipelineId}>
                <td>
                  <a href={`#/projects/${encodeURIComponent(pipeline.pipelineId)}`} target="_blank" rel="noreferrer">
                    {pipeline.projectName || pipeline.source?.split('/').pop()?.replace(/\.git$/, '') || pipeline.branch || 'Unnamed project'}
                  </a>
                </td>
                <td>
                  <a href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}`} target="_blank" rel="noreferrer">
                    {pipeline.pipelineId}
                  </a>
                </td>
                <td><span className={`status ${pipeline.status.toLowerCase()}`}>{pipeline.status}</span></td>
                <td>{formatDate(pipeline.startedAt)}</td>
              </tr>
            ))}
            {!pipelines.filter((pipeline) =>
              (statusFilter === 'ALL' || pipeline.status === statusFilter)
              && `${pipeline.pipelineId} ${pipeline.branch}`.toLowerCase().includes(search.toLowerCase())
            ).length && (
              <tr><td colSpan="4" className="empty-table">No pipelines found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function StartPipeline({ onClose, onStarted }) {
  const [sourceType, setSourceType] = useState('local')
  const [source, setSource] = useState('')
  const [branch, setBranch] = useState('main')
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function start(event) {
    event.preventDefault()
    setStarting(true)
    setError('')
    try {
      const response = await fetch('/api/pipelines/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceType, source: source.trim(), branch: sourceType === 'git' ? branch.trim() : '' })
      })
      if (!response.ok) throw new Error(`Could not start pipeline (${response.status})`)
      await onStarted()
      onClose()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="panel start-modal" role="dialog" aria-modal="true" aria-labelledby="start-title">
        <div className="modal-heading">
          <h2 id="start-title">Start pipeline</h2>
          <button type="button" className="close-button" onClick={onClose} aria-label="Close">×</button>
        </div>
        <form onSubmit={start}>
          <div className="source-toggle">
            <button type="button" className={sourceType === 'local' ? 'active' : ''} onClick={() => setSourceType('local')}>Local</button>
            <button type="button" className={sourceType === 'git' ? 'active' : ''} onClick={() => setSourceType('git')}>Git</button>
          </div>
          <label htmlFor="source">{sourceType === 'local' ? 'Local project path' : 'Public Git repository URL'}</label>
          <input id="source" value={source} onChange={(event) => setSource(event.target.value)}
            placeholder={sourceType === 'local' ? '/Users/name/projects/my-java-app' : 'https://github.com/org/project.git'} required />
          {sourceType === 'git' && <>
            <label htmlFor="branch">Branch</label>
            <input id="branch" value={branch} onChange={(event) => setBranch(event.target.value)} required />
          </>}
          {error && <div className="alert" role="alert">{error}</div>}
          <button type="submit" disabled={starting || !source.trim()}>{starting ? 'Starting…' : 'Run pipeline'}</button>
        </form>
      </section>
    </div>
  )
}

function PipelineDetail({ pipelineId }) {
  const [pipeline, setPipeline] = useState(null)
  const [selectedStage, setSelectedStage] = useState('')
  const [stageLog, setStageLog] = useState('')
  const [error, setError] = useState('')
  const [detailTab, setDetailTab] = useState('pipeline')
  const [groupMode, setGroupMode] = useState('stage')
  const [showDependencies, setShowDependencies] = useState(true)

  async function load() {
    try {
      const response = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}`)
      if (!response.ok) throw new Error(`Pipeline unavailable (${response.status})`)
      setPipeline(await response.json())
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 3000)
    return () => window.clearInterval(timer)
  }, [pipelineId])

  async function viewLog(stageName) {
    setSelectedStage(stageName)
    setStageLog('Loading…')
    try {
      const response = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}/stages/${encodeURIComponent(stageName)}/log`)
      if (!response.ok) throw new Error(`Log unavailable (${response.status})`)
      setStageLog(await response.text())
    } catch (requestError) {
      setStageLog(requestError.message)
    }
  }

  if (error) return <div className="alert" role="alert">{error}</div>
  if (!pipeline) return <p className="muted">Loading pipeline…</p>

  const stageForJob = (job) => job.stage || (job.name === 'build' ? 'build' : 'test')
  const groups = groupMode === 'stage'
    ? ['validate', 'build', 'test', 'deploy'].map((stage) => ({
        name: stage,
        jobs: pipeline.stages.filter((job) => stageForJob(job) === stage)
      })).filter((group) => group.jobs.length)
    : pipeline.stages.map((job) => ({ name: job.name, jobs: [job] }))

  return (
    <section className="pipeline-detail-page gitlab-pipeline-page">
      <div className="detail-heading">
        <div>
          <h2>{pipeline.pipelineId}</h2>
        </div>
        <a href="#" className="back-link">All pipelines</a>
      </div>
      <nav className="pipeline-detail-tabs">
        <button type="button" className={detailTab === 'pipeline' ? 'active' : ''} onClick={() => setDetailTab('pipeline')}>Pipeline</button>
        <button type="button" className={detailTab === 'jobs' ? 'active' : ''} onClick={() => setDetailTab('jobs')}>Jobs <span>{pipeline.stages.length}</span></button>
        <button type="button" className={detailTab === 'tests' ? 'active' : ''} onClick={() => setDetailTab('tests')}>Tests <span>0</span></button>
        <button type="button" className={detailTab === 'security' ? 'active' : ''} onClick={() => setDetailTab('security')}>Security</button>
        <button type="button" className={detailTab === 'quality' ? 'active' : ''} onClick={() => setDetailTab('quality')}>Code Quality</button>
      </nav>

      {detailTab === 'pipeline' && (
        <>
          <div className="pipeline-graph-controls">
            <strong>Group jobs by</strong>
            <div className="segmented">
              <button type="button" className={groupMode === 'stage' ? 'active' : ''} onClick={() => setGroupMode('stage')}>Stage</button>
              <button type="button" className={groupMode === 'dependency' ? 'active' : ''} onClick={() => setGroupMode('dependency')}>Job dependencies</button>
            </div>
            <label className="dependency-toggle">
              <span>Show dependencies</span>
              <input type="checkbox" checked={showDependencies} onChange={(event) => setShowDependencies(event.target.checked)} />
            </label>
          </div>
          <div className={`pipeline-stage-board ${showDependencies ? 'with-dependencies' : ''}`}>
            {groups.map((group) => (
              <section className="pipeline-stage-column" key={group.name}>
                <h3>{group.name}</h3>
                {group.jobs.map((stage) => (
                  <article className="pipeline-job-card" key={stage.name}>
                        <span className={`stage-dot ${stage.status.toLowerCase().replace('_', '-')}`} />
                    <div>
                      <a href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}/jobs/${encodeURIComponent(stage.name)}`} target="_blank" rel="noreferrer">
                        {stage.jobId || jobId(pipeline.pipelineId, stage.name)}
                      </a>
                      <small>{stage.name}</small>
                    </div>
                    <span className={`status ${stage.status.toLowerCase().replace('_', '-')}`}>{stage.status.replace('_', ' ')}</span>
                  </article>
                ))}
              </section>
            ))}
          </div>
        </>
      )}

      {detailTab === 'jobs' && (
        <section className="panel pipeline-jobs-table">
          <table>
            <thead><tr><th>Job</th><th>Status</th><th>Started</th><th>Finished</th></tr></thead>
            <tbody>
              {pipeline.stages.map((stage) => (
                <tr key={stage.name}>
                  <td><a href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}/jobs/${encodeURIComponent(stage.name)}`} target="_blank" rel="noreferrer">{stage.jobId || jobId(pipeline.pipelineId, stage.name)}</a></td>
                  <td><span className={`status ${stage.status.toLowerCase().replace('_', '-')}`}>{stage.status.replace('_', ' ')}</span></td>
                  <td>{formatDate(stage.startedAt)}</td>
                  <td>{formatDate(stage.finishedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {detailTab === 'tests' && <section className="panel">No test reports are associated with this pipeline.</section>}
      {detailTab === 'security' && (
        <section className="panel pipeline-category-list">
          {pipeline.stages.filter((job) => job.category === 'security').map((job) => (
            <a key={job.name} href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}/jobs/${encodeURIComponent(job.name)}`} target="_blank" rel="noreferrer">
              <strong>{job.jobId || jobId(pipeline.pipelineId, job.name)}</strong><span>{job.name}</span>
            </a>
          ))}
          {!pipeline.stages.some((job) => job.category === 'security') && <p>No security jobs.</p>}
        </section>
      )}
      {detailTab === 'quality' && (
        <section className="panel pipeline-category-list">
          {pipeline.stages.filter((job) => job.category === 'code-quality').map((job) => (
            <a key={job.name} href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}/jobs/${encodeURIComponent(job.name)}`} target="_blank" rel="noreferrer">
              <strong>{job.jobId || jobId(pipeline.pipelineId, job.name)}</strong><span>{job.name}</span>
            </a>
          ))}
          {!pipeline.stages.some((job) => job.category === 'code-quality') && <p>No code-quality jobs.</p>}
        </section>
      )}
    </section>
  )
}

function ProjectDetail({ pipelineId }) {
  const [pipeline, setPipeline] = useState(null)
  const [findings, setFindings] = useState([])
  const [severityFilter, setSeverityFilter] = useState('ALL')

  useEffect(() => {
    fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Project unavailable')))
      .then(setPipeline)
      .catch(() => setPipeline(null))
    fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}/findings`)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Findings unavailable')))
      .then((data) => setFindings(data.findings || []))
      .catch(() => setFindings([]))
  }, [pipelineId])

  if (!pipeline) return <p className="muted">Loading project risk assessment…</p>

  const severities = [
    { name: 'CRITICAL', score: 1.0, remediation: 'Immediately isolate or remove the affected dependency; upgrade to a fixed version and validate.' },
    { name: 'HIGH', score: 0.75, remediation: 'Prioritize remediation; upgrade or replace and run focused security tests.' },
    { name: 'MEDIUM', score: 0.5, remediation: 'Plan remediation; verify affected APIs and add regression coverage.' },
    { name: 'LOW', score: 0.25, remediation: 'Track/remediate opportunistically; upgrade or document accepted risk.' }
  ]

  const severityCounts = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].reduce((counts, severity) => {
    counts[severity] = findings.filter((finding) => finding.severity?.toUpperCase() === severity).length
    return counts
  }, {})
  const riskValues = findings.map((finding) => Number(finding.risk?.finalRisk)).filter(Number.isFinite)
  const averageRisk = riskValues.length
    ? riskValues.reduce((sum, value) => sum + value, 0) / riskValues.length
    : 0
  const riskPercent = Math.round(Math.max(0, Math.min(1, averageRisk)) * 100)
  const circumference = 2 * Math.PI * 54
  const riskOffset = circumference * (1 - riskPercent / 100)
  const totalSeverities = Object.values(severityCounts).reduce((sum, count) => sum + count, 0)

  return (
    <section className="project-risk-page">
      <div className="detail-heading">
        <div><p className="eyebrow">Project</p><h2>{pipeline.projectName || pipeline.source || 'Unnamed project'}</h2></div>
        <a href="#" className="back-link">All pipelines</a>
      </div>
      <section className="panel risk-overview-panel">
        <div className="risk-overview-heading">
          <h3>Risk analysis</h3>
          <div className="section-info-actions">
            <InfoButton label="Risk factors">
              <strong>Risk factors</strong>
              <ul>
                <li>Advisory severity — 30%</li>
                <li>Reachability confidence — 25%</li>
                <li>Semantic constraint match — 15%</li>
                <li>Dependency exposure — 10%</li>
                <li>Source/runtime exposure — 10%</li>
                <li>Fix availability — 10%</li>
              </ul>
            </InfoButton>
            <InfoButton label="Severity profiles">
              <strong>Severity profiles and remediation</strong>
              {severities.map((severity) => <p key={severity.name}><b>{severity.name} ({severity.score}):</b> {severity.remediation}</p>)}
            </InfoButton>
            <InfoButton label="Missing evidence">
              <strong>Missing evidence</strong>
              <ul>
                <li>Reachability/entry-point evidence</li>
                <li>Semantic constraint evidence</li>
                <li>Source/runtime exposure evidence</li>
                <li>Validated fixed-version evidence</li>
              </ul>
            </InfoButton>
          </div>
        </div>
        <div className="risk-visuals">
          <div className="risk-donut">
            <svg viewBox="0 0 130 130" role="img" aria-label={`Average risk ${riskPercent} percent`}>
              <circle className="risk-track" cx="65" cy="65" r="54" />
              <circle className="risk-progress" cx="65" cy="65" r="54"
                strokeDasharray={circumference} strokeDashoffset={riskOffset} />
            </svg>
            <div><strong>{riskPercent}%</strong><span>Average risk</span></div>
          </div>
          <div className="severity-distribution">
            <h4>Vulnerability severity</h4>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((severity) => (
              <div className="severity-bar-row" key={severity}>
                <span>{severity}</span>
                <div className="severity-bar-track">
                  <i className={`severity-bar ${severity.toLowerCase()}`}
                    style={{ width: `${totalSeverities ? (severityCounts[severity] / totalSeverities) * 100 : 0}%` }} />
                </div>
                <b>{severityCounts[severity]}</b>
              </div>
            ))}
          </div>
          <div className="weight-chart">
            <h4>Formula weights</h4>
            {[
              ['Advisory', 30], ['Reachability', 25], ['Semantic', 15],
              ['Dependency', 10], ['Source/runtime', 10], ['Fix', 10]
            ].map(([label, weight]) => (
              <div className="weight-row" key={label}>
                <span>{label}</span><i style={{ width: `${weight * 3}%` }} /><b>{weight}%</b>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="panel vulnerabilities-panel">
        <div className="pipeline-home-toolbar">
          <h3>Vulnerabilities</h3>
          <select aria-label="Filter vulnerability severity" value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)}>
            <option value="ALL">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
        <div className="pipeline-table-panel">
          <table className="pipeline-table vulnerability-table">
            <thead><tr><th>Vulnerability</th><th>Severity</th><th>Dependency</th><th>Risk</th><th>Status</th><th>Remediation</th></tr></thead>
            <tbody>
              {findings.filter((finding) => severityFilter === 'ALL' || finding.severity === severityFilter).map((finding, index) => (
                <tr key={`${finding.cve}-${index}`}>
                  <td>{finding.cve}</td>
                  <td><span className={`status ${finding.severity?.toLowerCase()}`}>{finding.severity}</span></td>
                  <td>{finding.dependency}</td>
                  <td>{finding.risk ? `${finding.risk.level} (${finding.risk.finalRisk})` : '—'}</td>
                  <td>{finding.analysisStatus}</td>
                  <td>{finding.recommendation}</td>
                </tr>
              ))}
              {!findings.filter((finding) => severityFilter === 'ALL' || finding.severity === severityFilter).length && (
                <tr><td colSpan="6" className="empty-table">No vulnerabilities match this filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}

function JobDetail({ pipelineId, stageName }) {
  const [pipeline, setPipeline] = useState(null)
  const [log, setLog] = useState('')
  const [error, setError] = useState('')

  async function load() {
    try {
      const response = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}`)
      if (!response.ok) throw new Error(`Pipeline unavailable (${response.status})`)
      setPipeline(await response.json())
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function loadLog() {
    try {
      const response = await fetch(`/api/pipelines/${encodeURIComponent(pipelineId)}/stages/${encodeURIComponent(stageName)}/log`)
      if (!response.ok) throw new Error(`Log unavailable (${response.status})`)
      setLog(await response.text())
    } catch (requestError) {
      setLog(requestError.message)
    }
  }

  useEffect(() => {
    load()
    loadLog()
    const timer = window.setInterval(load, 3000)
    return () => window.clearInterval(timer)
  }, [pipelineId, stageName])

  if (error) return <div className="alert" role="alert">{error}</div>
  if (!pipeline) return <p className="muted">Loading job…</p>
  const stage = pipeline.stages.find((candidate) => candidate.name === stageName)
  if (!stage) return <div className="alert" role="alert">Job not found.</div>

  return (
    <section className="pipeline-detail-page">
      <div className="detail-heading">
        <div>
          <p className="eyebrow">Child job</p>
          <h2>{stage.jobId || jobId(pipeline.pipelineId, stage.name)}</h2>
        </div>
        <a href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}`} target="_blank" rel="noreferrer" className="back-link">Pipeline</a>
      </div>
      <section className="panel pipeline-summary">
        <div><span>Job ID</span><strong>{stage.jobId || jobId(pipeline.pipelineId, stage.name)}</strong></div>
        <div><span>Job name</span><strong>{stage.name}</strong></div>
        <div><span>Status</span><strong className={`status ${stage.status.toLowerCase().replace('_', '-')}`}>{stage.status.replace('_', ' ')}</strong></div>
        <div><span>Started</span><strong>{formatDate(stage.startedAt)}</strong></div>
        <div><span>Finished</span><strong>{formatDate(stage.finishedAt)}</strong></div>
      </section>
      {stage.reportPath && <section className="panel"><h3>Report</h3><code>{stage.reportPath}</code></section>}
      <section className="panel stage-log">
        <h3>Log</h3>
        <pre>{log || 'No log available.'}</pre>
      </section>
    </section>
  )
}
