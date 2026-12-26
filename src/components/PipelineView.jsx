import { useEffect, useState } from 'react'

function formatDate(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString()
}

function jobId(pipelineId, stageName) {
  return `${pipelineId}-${stageName}`
}

function pipelineIdFromHash() {
  const match = window.location.hash.match(/^#\/pipelines\/([^/]+)\/jobs\/(.+)$/)
  if (match) return null
  const pipelineMatch = window.location.hash.match(/^#\/pipelines\/([^/]+)$/)
  return pipelineMatch ? decodeURIComponent(pipelineMatch[1]) : ''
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
  const [route, setRoute] = useState(() => ({ pipelineId: pipelineIdFromHash(), job: jobRouteFromHash() }))

  useEffect(() => {
    const update = () => setRoute({ pipelineId: pipelineIdFromHash(), job: jobRouteFromHash() })
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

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
        <button type="button" onClick={() => setShowStart(true)}>Start pipeline</button>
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
              <tr><td colSpan="3" className="empty-table">No pipelines found.</td></tr>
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
                    <span className={`stage-dot ${stage.status.toLowerCase()}`} />
                    <div>
                      <a href={`#/pipelines/${encodeURIComponent(pipeline.pipelineId)}/jobs/${encodeURIComponent(stage.name)}`} target="_blank" rel="noreferrer">
                        {stage.jobId || jobId(pipeline.pipelineId, stage.name)}
                      </a>
                      <small>{stage.name}</small>
                    </div>
                    <span className={`status ${stage.status.toLowerCase()}`}>{stage.status}</span>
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
                  <td><span className={`status ${stage.status.toLowerCase()}`}>{stage.status}</span></td>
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
        <div><span>Status</span><strong className={`status ${stage.status.toLowerCase()}`}>{stage.status}</strong></div>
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
