import { useEffect, useState } from 'react'
import { choiceLabel, clientCountries, clientIndustries, productCategories, projectStages, projectStateCodes } from '../config/dataverse'
import { errorMessage } from '../data/projects'
import { hideDictionary, loadDictionaries, loadDictionaryProjects, restoreDictionary } from '../data/dictionaries'
import type { DictionaryItem, DictionaryKind, DictionaryProject } from '../data/dictionaries'
import { DictionaryForm } from './DictionaryForm'
import { Icon, Modal } from './ui'
import { TaskTemplatesView } from './TaskTemplatesView'

type DictionaryViewKind = DictionaryKind | 'taskTemplate'

const tabs: { kind: DictionaryViewKind; label: string }[] = [
  { kind: 'client', label: 'Clients' },
  { kind: 'product', label: 'Products' },
  { kind: 'taskTemplate', label: 'Task templates' },
]

export function DictionariesView({ onOpenProject, refreshKey }: {
  onOpenProject: (project: DictionaryProject) => void
  refreshKey: number
}) {
  const [kind, setKind] = useState<DictionaryViewKind>('client')
  const [showHidden, setShowHidden] = useState(false)
  const [items, setItems] = useState<DictionaryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<DictionaryItem | null | undefined>(undefined)
  const [confirmHide, setConfirmHide] = useState<DictionaryItem | null>(null)
  const [busyId, setBusyId] = useState('')
  const [selectedItem, setSelectedItem] = useState<DictionaryItem | null>(null)
  const [projectRetry, setProjectRetry] = useState(0)
  const [projectResult, setProjectResult] = useState<{ key: string; projects: DictionaryProject[]; error: string } | null>(null)
  const projectKey = selectedItem ? `${selectedItem.kind}:${selectedItem.id}:${refreshKey}:${projectRetry}` : ''

  useEffect(() => {
    let active = true
    if (kind === 'taskTemplate') return () => { active = false }
    loadDictionaries(kind, showHidden).then(rows => {
      if (active) { setItems(rows); setError(''); setLoading(false) }
    }).catch(error => {
      if (active) { setError(errorMessage(error)); setLoading(false) }
    })
    return () => { active = false }
  }, [kind, showHidden, revision, refreshKey])

  useEffect(() => {
    if (!selectedItem) return
    let active = true
    loadDictionaryProjects(selectedItem.kind, selectedItem.id).then(projects => {
      if (active) setProjectResult({ key: projectKey, projects, error: '' })
    }).catch(loadError => {
      if (active) setProjectResult({ key: projectKey, projects: [], error: errorMessage(loadError) })
    })
    return () => { active = false }
  }, [selectedItem, projectKey])

  const currentProjects = projectResult?.key === projectKey ? projectResult : null

  function refresh() {
    setLoading(true)
    setRevision(value => value + 1)
  }

  return <section className="card dictionaries-panel" aria-label="Catalog">
    <div className="card-head">
    <div className="segmented" role="tablist" aria-label="Catalog type">
      {tabs.map(tab => <button key={tab.kind} role="tab" aria-selected={kind === tab.kind} className={kind === tab.kind ? 'active' : ''} disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => {
        if (kind === tab.kind) return
        setLoading(true)
        setKind(tab.kind)
        setSelectedItem(null)
        setEditor(undefined)
        setConfirmHide(null)
        setNotice('')
        setActionError('')
      }}>{tab.label}</button>)}
    </div>
    {kind !== 'taskTemplate' && <div className="actions">
      <button className={`toggle-pill ${showHidden ? 'active' : ''}`} aria-pressed={showHidden} disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => {
        setLoading(true)
        setShowHidden(value => !value)
        setEditor(undefined)
        setSelectedItem(null)
        setConfirmHide(null)
        setActionError('')
      }}>{showHidden ? 'Hide inactive' : 'Show hidden'}</button>
      <button disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => { setEditor(null); setNotice('') }}><Icon name="plus" size={16} />Add</button>
    </div>}
    </div>
    {kind === 'taskTemplate' ? <TaskTemplatesView /> : <>
    {notice && <p className="success" role="status">{notice}</p>}
    {error && <div className="error" role="alert">Could not load the dictionary. {error}<button className="secondary" onClick={refresh}>Try again</button></div>}
    {actionError && !confirmHide && <p className="error" role="alert">{actionError}</p>}
    {editor !== undefined && <Modal onClose={() => setEditor(undefined)}><DictionaryForm key={`${kind}-${editor?.id ?? 'new'}`} kind={kind} entry={editor ?? undefined} onCancel={() => setEditor(undefined)} onSaved={() => {
      setEditor(undefined)
      setSelectedItem(null)
      setNotice(editor ? 'Changes saved.' : 'Record added.')
      refresh()
    }} /></Modal>}
    {confirmHide && <section className="delete-confirmation" role="alertdialog" aria-labelledby="hide-dictionary-title">
      <p id="hide-dictionary-title">Hide “{confirmHide.name}”? The record will remain in Dataverse but will not be available in selection lists.</p>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      <div className="actions">
        <button disabled={busyId !== ''} onClick={async () => {
          setBusyId(confirmHide.id)
          setActionError('')
          try {
            await hideDictionary(kind, confirmHide.id)
            setConfirmHide(null)
            setSelectedItem(null)
            setNotice('Record hidden.')
            refresh()
          } catch (error) { setActionError(`Could not hide the record. ${errorMessage(error)}`) }
          finally { setBusyId('') }
        }}>{busyId ? 'Saving…' : 'Confirm'}</button>
        <button className="secondary" disabled={busyId !== ''} onClick={() => setConfirmHide(null)}>Cancel</button>
      </div>
    </section>}
    {loading && <p role="status">Loading dictionary…</p>}
    {!loading && !error && <div className="table-scroll">
      <table>
        <thead><tr>
          <th>Name</th>
          {kind === 'client' && <><th>Country</th><th>Industry</th><th>Contact person</th></>}
          {kind === 'product' && <th>Category</th>}
          {showHidden && <th>State</th>}
          <th></th>
        </tr></thead>
        <tbody>{items.map(item => <tr key={item.id}>
          <td><button className="link-button" aria-pressed={selectedItem?.id === item.id && selectedItem.kind === item.kind}
            disabled={busyId !== '' || editor !== undefined || confirmHide !== null}
            onClick={() => setSelectedItem(item)}>{item.name}</button></td>
          {kind === 'client' && <>
            <td>{choiceLabel(clientCountries, item.country)}</td>
            <td>{choiceLabel(clientIndustries, item.industry)}</td>
            <td>{item.contact || '—'}</td>
          </>}
          {kind === 'product' && <td>{choiceLabel(productCategories, item.category)}</td>}
          {showHidden && <td>{item.statecode === 0 ? 'Active' : 'Hidden'}</td>}
          <td><div className="task-actions">
            <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => { setEditor(item); setNotice(''); setActionError(''); setConfirmHide(null) }}>Edit</button>
            {item.statecode === 0
              ? <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => { setConfirmHide(item); setActionError('') }}>Hide</button>
              : <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={async () => {
                setBusyId(item.id)
                setActionError('')
                try {
                  await restoreDictionary(kind, item.id)
                  setSelectedItem(null)
                  setNotice('Record restored.')
                  refresh()
                } catch (error) { setActionError(`Could not restore the record. ${errorMessage(error)}`) }
                finally { setBusyId('') }
              }}>Restore</button>}
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {selectedItem && <section className="catalog-projects" aria-label={`Projects for ${selectedItem.name}`}>
      <div className="card-head"><h2>Projects for {selectedItem.name}</h2><button className="icon-button" aria-label="Close projects" onClick={() => setSelectedItem(null)}><Icon name="x" /></button></div>
      {!currentProjects && <p className="muted" role="status">Loading projects…</p>}
      {currentProjects?.error && <div className="error" role="alert">Could not load projects. {currentProjects.error}<button className="secondary" onClick={() => setProjectRetry(value => value + 1)}>Try again</button></div>}
      {currentProjects && !currentProjects.error && ([['Active projects', projectStateCodes.active], ['Archived projects', projectStateCodes.inactive]] as const).map(([label, state]) => {
        const projects = currentProjects.projects.filter(project => project.statecode === state)
        return <div key={state}>
          <h3>{label}</h3>
          {projects.length === 0 ? <p className="muted">No projects.</p> : <ul>
            {projects.map(project => <li key={project.dredz_project1id}>
              <button className="link-button" onClick={() => onOpenProject(project)}>{project.dredz_pm_name}</button>
              <span className="muted"> · {choiceLabel(projectStages, project.dredz_pm_stage)}</span>
            </li>)}
          </ul>}
        </div>
      })}
    </section>}
    </>}
  </section>
}
