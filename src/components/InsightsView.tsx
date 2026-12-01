import { useEffect, useMemo, useState } from 'react'
import { choices } from '../config/dataverse'
import { errorMessage, loadProjects, loadProjectStageChanges } from '../data/projects'
import type { Lookups, Project } from '../data/projects'
import { aggregateProjectInsights } from '../data/projectInsights'
import type { InsightGroup, InsightMetric } from '../data/projectInsights'
import { closedProjectStageDates } from '../data/projectTimeline'

type Props = {
  activeProjects: Project[]
  lookups: Lookups
  revision: number
  onOpenStage: (stage: number) => void
  onOpenOpportunities: () => void
  onOpenClosed: (stage: number, quarter: string) => void
  onOpenCountry: (key: string) => void
  onOpenProductCategory: (key: string) => void
}

function formatBaseValue(value: number, currencyCode?: string) {
  const formatted = value.toLocaleString('en-GB', { maximumFractionDigits: 2 })
  return `${formatted} ${currencyCode || 'base currency'}`
}

function projectCount(count: number) {
  return `${count} ${count === 1 ? 'project' : 'projects'}`
}

function MetricBar({ label, metric, currencyCode, width, onClick }: {
  label: string
  metric: InsightMetric
  currencyCode?: string
  width: number
  onClick: () => void
}) {
  return <button type="button" className="insight-row" onClick={onClick}>
    <span className="insight-row-top">
      <strong>{label}</strong>
      <span>{projectCount(metric.count)} · {formatBaseValue(metric.valueBase, currencyCode)}</span>
    </span>
    <span className="bar"><span style={{ width: `${width}%` }} /></span>
    <span className="insight-row-foot">{metric.missingValueCount} without value</span>
  </button>
}

function Breakdown({ title, groups, currencyCode, onOpen }: {
  title: string
  groups: InsightGroup[]
  currencyCode?: string
  onOpen: (key: string) => void
}) {
  const maximum = Math.max(1, ...groups.map(group => group.count))
  return <section className="card insight-card">
    <div className="card-head"><h2>{title}</h2></div>
    {groups.length
      ? <div className="insight-bars">{groups.map(group => <MetricBar
        key={group.key}
        label={group.label}
        metric={group}
        currencyCode={currencyCode}
        width={group.count / maximum * 100}
        onClick={() => onOpen(group.key)} />)}</div>
      : <p className="empty">No active projects.</p>}
  </section>
}

export function InsightsView({ activeProjects, lookups, revision, onOpenStage, onOpenOpportunities, onOpenClosed, onOpenCountry, onOpenProductCategory }: Props) {
  const [closedData, setClosedData] = useState<{ projects: Project[]; stageDates: ReadonlyMap<string, string> } | null>(null)
  const [closedError, setClosedError] = useState('')
  const [now] = useState(() => new Date())

  useEffect(() => {
    let active = true
    loadProjects(true).then(async rows => ({
      projects: rows,
      stageDates: closedProjectStageDates(rows, await loadProjectStageChanges(rows.map(project => project.dredz_project1id))),
    })).then(data => {
      if (active) { setClosedData(data); setClosedError('') }
    }).catch(error => {
      if (active) { setClosedError(errorMessage(error)); setClosedData(null) }
    })
    return () => { active = false }
  }, [revision])

  const insights = useMemo(
    () => aggregateProjectInsights(activeProjects, closedData?.projects ?? [], lookups, now, closedData?.stageDates),
    [activeProjects, closedData, lookups, now],
  )
  const currencyCode = lookups.baseCurrencyCode
  const maxStageCount = Math.max(1, ...insights.stages.map(stage => stage.count))
  const opportunityMetric = insights.opportunities

  return <div className="insights-view">
    <section className="insights-section">
      <div className="insights-section-heading">
        <div><h2>Active projects by stage</h2><p className="muted">Values use the Dataverse base currency.</p></div>
        <span className="insight-total">{projectCount(activeProjects.length)} · {insights.stages.reduce((sum, stage) => sum + stage.missingValueCount, 0)} without value</span>
      </div>
      <section className="card insight-card">
        <div className="insight-bars">{insights.stages.map(stage => <MetricBar
          key={stage.stage}
          label={stage.label}
          metric={stage}
          currencyCode={currencyCode}
          width={stage.count / maxStageCount * 100}
          onClick={() => onOpenStage(stage.stage)} />)}</div>
      </section>
    </section>

    <section className="insights-section">
      <div className="insights-section-heading"><h2>Opportunities</h2></div>
      <button type="button" className="card insight-opportunities" onClick={onOpenOpportunities}>
        <span>Lead + Opportunity + Budget approved</span>
        <strong>{opportunityMetric.count}</strong>
        <span>{formatBaseValue(opportunityMetric.valueBase, currencyCode)}</span>
        <small>{projectCount(opportunityMetric.missingValueCount)} without value</small>
      </button>
    </section>

    <section className="insights-section">
      <div className="insights-section-heading"><div><h2>Closed projects</h2><p className="muted">Completed and Lost by the date of the latest Stage change to the current closed stage. If missing, the project’s last activity date is used.</p></div></div>
      {closedError && <p className="error" role="alert">Could not load closed projects and stage changes. {closedError}</p>}
      {!closedData && !closedError
        ? <p role="status" className="muted">Loading closed projects…</p>
        : closedData && <div className="insight-quarter-grid">{insights.closedQuarters.map(quarter => {
          const maximum = Math.max(1, quarter.completed.count, quarter.lost.count)
          return <section className="card insight-card" key={quarter.key}>
            <h3>{quarter.label}</h3>
            <div className="insight-bars">
              <MetricBar label="Completed" metric={quarter.completed} currencyCode={currencyCode} width={quarter.completed.count / maximum * 100}
                onClick={() => onOpenClosed(choices.completed, quarter.key)} />
              <MetricBar label="Lost" metric={quarter.lost} currencyCode={currencyCode} width={quarter.lost.count / maximum * 100}
                onClick={() => onOpenClosed(choices.lost, quarter.key)} />
            </div>
          </section>
        })}</div>}
    </section>

    <section className="insights-section">
      <div className="insights-section-heading"><div><h2>Active projects by country and category</h2><p className="muted">All active projects, grouped by client country and product category.</p></div></div>
      <div className="insight-breakdowns">
        <Breakdown title="Projects by client country" groups={insights.countries} currencyCode={currencyCode} onOpen={onOpenCountry} />
        <Breakdown title="Projects by product category" groups={insights.productCategories} currencyCode={currencyCode} onOpen={onOpenProductCategory} />
      </div>
    </section>
  </div>
}
