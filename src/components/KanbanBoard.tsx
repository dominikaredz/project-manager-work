import { useState } from 'react'
import { choices, taskStatuses } from '../config/dataverse'
import { errorMessage, lookupName, updateTaskStatus } from '../data/projects'
import type { Lookups, Project, Task, TaskSaved } from '../data/projects'
import { Avatar, DueLabel, Icon, PriorityChip } from './ui'
import { statusToneOf } from './format'

type Status = NonNullable<Task['dredz_pm_status']>
const columns = Object.keys(taskStatuses).map(Number) as Status[]

export function KanbanBoard({ projects, tasks, lookups, projectFilter, disabled, onOpenTask, onChanged }: {
  projects: Project[]; tasks: Task[]; lookups: Lookups
  projectFilter: string; disabled: boolean
  onOpenTask: (id: string) => void; onChanged: (result: TaskSaved) => void
}) {
  const [moveError, setMoveError] = useState('')
  const [dragId, setDragId] = useState('')
  const [overColumn, setOverColumn] = useState<Status | null>(null)
  const [savingId, setSavingId] = useState('')
  const projectName = (id?: string) => projects.find(project => project.dredz_project1id === id)?.dredz_pm_name ?? '—'

  async function move(task: Task, status: Status) {
    if (disabled || savingId || task.dredz_pm_status === status || !task._dredz_pm_projectid_value) return
    setSavingId(task.dredz_task1id)
    setMoveError('')
    try { onChanged(await updateTaskStatus(task.dredz_task1id, task._dredz_pm_projectid_value, status)) }
    catch (error) { setMoveError(`Could not move the task. ${errorMessage(error)}`) }
    finally { setSavingId('') }
  }

  return <div className="kanban-view">
    {moveError && <div className="error" role="alert">{moveError}</div>}
    <div className="kanban">
      {columns.map((status, index) => {
        const items = tasks.filter(task => (task.dredz_pm_status ?? choices.notStarted) === status)
        return <section key={status} className={`kanban-column ${overColumn === status ? 'drop-target' : ''}`} aria-label={taskStatuses[status]}
          onDragOver={event => { if (dragId) { event.preventDefault(); setOverColumn(status) } }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOverColumn(null) }}
          onDrop={event => {
            event.preventDefault()
            const task = tasks.find(row => row.dredz_task1id === dragId)
            setOverColumn(null); setDragId('')
            if (task) void move(task, status)
          }}>
          <header className="kanban-head">
            <span className={`dot tone-bg-${statusToneOf(status)}`} />
            <h2>{taskStatuses[status]}</h2>
            <span className="count">{items.length}</span>
          </header>
          <div className="kanban-cards">
            {!items.length && <p className="kanban-empty">No tasks</p>}
            {items.map(task => {
              const done = task.dredz_pm_status === choices.done
              return <article key={task.dredz_task1id} role="button" tabIndex={0} className={`kanban-card ${dragId === task.dredz_task1id ? 'dragging' : ''} ${savingId === task.dredz_task1id ? 'saving' : ''} ${done ? 'done' : ''}`}
                draggable={!disabled && !savingId} onClick={() => onOpenTask(task.dredz_task1id)} onKeyDown={event => { if (event.key === 'Enter') onOpenTask(task.dredz_task1id) }}
                onDragStart={event => { setDragId(task.dredz_task1id); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDragId(''); setOverColumn(null) }}>
                <button className="kanban-title" disabled={disabled} onClick={event => { event.stopPropagation(); onOpenTask(task.dredz_task1id) }}>{task.dredz_pm_name}</button>
                {!projectFilter && <p className="kanban-project">{projectName(task._dredz_pm_projectid_value)}</p>}
                <div className="kanban-meta">
                  <PriorityChip priority={task.dredz_pm_priority} />
                  <DueLabel date={task.dredz_pm_duedate} done={done} />
                  <Avatar name={lookupName(lookups.peopleNames, task._dredz_pm_owner_value)} size="sm" />
                </div>
                <div className="kanban-move">
                  <button className="icon-button" disabled={disabled || index === 0 || savingId !== ''} aria-label={`Move “${task.dredz_pm_name}” to: ${taskStatuses[columns[index - 1]] ?? ''}`} onClick={event => { event.stopPropagation(); void move(task, columns[index - 1]) }}><Icon name="chevronLeft" size={14} /></button>
                  <button className="icon-button" disabled={disabled || index === columns.length - 1 || savingId !== ''} aria-label={`Move “${task.dredz_pm_name}” to: ${taskStatuses[columns[index + 1]] ?? ''}`} onClick={event => { event.stopPropagation(); void move(task, columns[index + 1]) }}><Icon name="chevronRight" size={14} /></button>
                </div>
              </article>
            })}
          </div>
        </section>
      })}
    </div>
  </div>
}
