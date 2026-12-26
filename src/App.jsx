import PipelineView from './components/PipelineView'

export default function App() {
  return (
    <main>
      <header>
        <p className="eyebrow">DepRisk-X</p>
        <h1>Security scan pipelines</h1>
      </header>
      <PipelineView />
    </main>
  )
}
