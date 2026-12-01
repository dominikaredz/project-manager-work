import { choices } from '../config/dataverse'
import { lookupName, personName } from '../data/projects'
import type { Lookups, Project, Task } from '../data/projects'
import { Avatar, Icon } from './ui'

export function TeamWorkload({ projects, tasks, lookups, personId, title, onOpenTasks, onOpenAssignee }: {
  projects: Project[]; tasks: Task[] | null; lookups: Lookups; personId: string; title: string
  onOpenTasks: () => void; onOpenAssignee: (id: string) => void
}) {
  const projectIds = new Set(projects.map(project => project.dredz_project1id))
  const loadByPerson = new Map<string, number>()
  for (const task of tasks ?? []) {
    if (task._dredz_pm_projectid_value && projectIds.has(task._dredz_pm_projectid_value) && task.dredz_pm_status !== choices.done && task._dredz_pm_owner_value) {
      loadByPerson.set(task._dredz_pm_owner_value, (loadByPerson.get(task._dredz_pm_owner_value) ?? 0) + 1)
    }
  }
  const workload = [...loadByPerson.entries()].sort((left, right) => right[1] - left[1]).slice(0, 6)
  const maxLoad = Math.max(1, ...workload.map(([, value]) => value))
  return <section className="card dash-team">
    <div className="card-head"><h2>{title}</h2><button className="link-button" onClick={onOpenTasks}>View tasks <Icon name="arrowRight" size={13} /></button></div>
    {tasks && !workload.length && <p className="empty">No assigned tasks.</p>}
    {!tasks && <p className="muted" role="status">Loading tasks…</p>}
    <ul className="workload">{workload.map(([id, value]) => {
      const name = lookupName(lookups.peopleNames, id)
      return <li key={id} className={id === personId ? 'is-me' : undefined}><button type="button" className="workload-row" onClick={() => onOpenAssignee(id)} aria-label={`Open tasks for ${personName(name)}`}>
        <Avatar name={name} /><span className="workload-name">{personName(name)}{id === personId && ' (you)'}</span>
        <span className="bar bar-thin"><span style={{ width: `${value / maxLoad * 100}%` }} /></span><strong>{value}</strong>
      </button></li>
    })}</ul>
  </section>
}
