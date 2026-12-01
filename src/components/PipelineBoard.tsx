import { useState } from 'react'
import { choices, projectInactivityDays } from '../config/dataverse'
import { daysSinceActivity } from '../data/myTasks'
import { errorMessage, lookupName, personName } from '../data/projects'
import type { Lookups, Project, ProjectInput } from '../data/projects'
import { groupProjectsByStage } from '../data/projectPipeline'
import type { PipelineStage } from '../data/projectPipeline'
import { Icon } from './ui'

type Props = {
  projects: Project[]
  lookups: Lookups
  onOpenProject: (id: string) => void
  onMoveProject: (project: Project, stage: ProjectInput['stage']) => Promise<void>
  disabled: boolean
}

export function PipelineBoard({ projects, lookups, onOpenProject, onMoveProject, disabled }: Props) {
  const [optimisticStages, setOptimisticStages] = useState<Record<string, PipelineStage>>({})
  const [dragId, setDragId] = useState('')
  const [overStage, setOverStage] = useState<PipelineStage | null>(null)
  const [savingId, setSavingId] = useState('')
  const [moveError, setMoveError] = useState('')

  const visibleProjects = projects
    .map(project => optimisticStages[project.dredz_project1id] === undefined
      ? project
      : { ...project, dredz_pm_stage: optimisticStages[project.dredz_project1id] })
  const columns = groupProjectsByStage(visibleProjects)

  async function move(project: Project, stage: PipelineStage) {
    const currentStage = project.dredz_pm_stage ?? choices.lead
    if (disabled || savingId || stage === currentStage) return
    setOptimisticStages(previous => ({ ...previous, [project.dredz_project1id]: stage }))
    setSavingId(project.dredz_project1id)
    setMoveError('')
    try {
      await onMoveProject(project, stage)
    } catch (error) {
      setOptimisticStages(previous => {
        const next = { ...previous }
        delete next[project.dredz_project1id]
        return next
      })
      setMoveError(`Could not move the project. ${errorMessage(error)}`)
    } finally {
      setSavingId('')
    }
  }

  return <div className="pipeline-view">
    {moveError && <p className="error" role="alert">{moveError}</p>}
    <div className="pipeline-columns">
      {columns.map(column => {
        const totals = column.totals.map(total => {
          const currency = lookupName(lookups.currencies, total.currencyId)
          return `${total.value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}${currency === '—' ? '' : ` ${currency}`}`
        }).join(' · ')
        return <section key={column.stage} className={`pipeline-column ${overStage === column.stage ? 'drop-target' : ''}`} aria-label={column.label}
          onDragOver={event => { if (dragId) { event.preventDefault(); setOverStage(column.stage) } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverStage(null) }}
          onDrop={event => {
            event.preventDefault()
            const project = visibleProjects.find(row => row.dredz_project1id === dragId)
            setDragId('')
            setOverStage(null)
            if (project) void move(project, column.stage)
          }}>
          <header className="pipeline-column-head">
            <div><h2>{column.label}</h2><span className="count">{column.projects.length}</span></div>
            <p>{totals || '—'}</p>
          </header>
          <div className="pipeline-cards">
            {!column.projects.length && <p className="kanban-empty">No projects</p>}
            {column.projects.map(project => {
              const stageIndex = columns.findIndex(item => item.stage === (project.dredz_pm_stage ?? choices.lead))
              const client = lookupName(lookups.clientNames, project._dredz_pm_clientid_value)
              const owner = lookupName(lookups.peopleNames, project._dredz_pm_owner_value)
              const currency = lookupName(lookups.currencies, project._transactioncurrencyid_value)
              const value = project.dredz_pm_value == null
                ? '—'
                : `${project.dredz_pm_value.toLocaleString('en-GB', { maximumFractionDigits: 2 })}${currency === '—' ? '' : ` ${currency}`}`
              const inactiveDays = daysSinceActivity(project.dredz_pm_lastactivity)
              return <article key={project.dredz_project1id} role="button" tabIndex={0}
                className={`pipeline-card ${dragId === project.dredz_project1id ? 'dragging' : ''} ${savingId === project.dredz_project1id ? 'saving' : ''}`}
                draggable={!disabled && !savingId}
                onClick={() => onOpenProject(project.dredz_project1id)}
                onKeyDown={event => {
                  if (event.key === 'Enter') onOpenProject(project.dredz_project1id)
                  if (event.key === 'ArrowLeft' && stageIndex > 0) { event.preventDefault(); void move(project, columns[stageIndex - 1].stage) }
                  if (event.key === 'ArrowRight' && stageIndex < columns.length - 1) { event.preventDefault(); void move(project, columns[stageIndex + 1].stage) }
                }}
                onDragStart={event => { setDragId(project.dredz_project1id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', project.dredz_project1id) }}
                onDragEnd={() => { setDragId(''); setOverStage(null) }}>
                <h3>{project.dredz_pm_name}</h3>
                <p className="pipeline-card-client">{client === '—' ? 'Internal project' : client}</p>
                <div className="pipeline-card-meta">
                  <span><span className="muted">Owner</span>{owner === '—' ? 'Unassigned' : personName(owner)}</span>
                  <span><span className="muted">Value</span>{value}</span>
                </div>
                {inactiveDays !== undefined && inactiveDays > projectInactivityDays && <span className="pipeline-inactive"><Icon name="clock" size={13} />No activity for {inactiveDays} days</span>}
                <div className="pipeline-move">
                  <button className="icon-button" disabled={disabled || stageIndex === 0 || savingId !== ''} aria-label={`Move “${project.dredz_pm_name}” to ${columns[stageIndex - 1]?.label ?? ''}`} onClick={event => { event.stopPropagation(); if (stageIndex > 0) void move(project, columns[stageIndex - 1].stage) }}><Icon name="chevronLeft" size={14} /></button>
                  <button className="icon-button" disabled={disabled || stageIndex === columns.length - 1 || savingId !== ''} aria-label={`Move “${project.dredz_pm_name}” to ${columns[stageIndex + 1]?.label ?? ''}`} onClick={event => { event.stopPropagation(); if (stageIndex < columns.length - 1) void move(project, columns[stageIndex + 1].stage) }}><Icon name="chevronRight" size={14} /></button>
                </div>
              </article>
            })}
          </div>
        </section>
      })}
    </div>
  </div>
}
