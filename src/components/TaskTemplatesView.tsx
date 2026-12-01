import { useEffect, useState } from 'react'
import { Dredz_tasktemplatesdredz_pm_category } from '../generated/models/Dredz_tasktemplatesModel'
import { choiceLabel, taskTemplateCategoryNames } from '../config/dataverse'
import { createTaskTemplate, hideTaskTemplate, loadTaskTemplates, restoreTaskTemplate, updateTaskTemplate } from '../data/taskTemplates'
import type { TaskTemplate, TaskTemplateInput } from '../data/taskTemplates'
import { errorMessage } from '../data/projects'
import { Icon, Modal } from './ui'

function TaskTemplateForm({ template, onCancel, onSaved }: {
  template?: TaskTemplate
  onCancel: () => void
  onSaved: () => void
}) {
  const [input, setInput] = useState<TaskTemplateInput>(() => ({
    name: template?.name ?? '',
    category: template?.category,
    order: template?.order,
    estimatedHours: template?.estimatedHours,
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  return <section className="panel form-panel dictionary-form" aria-label={`${template ? 'Edit' : 'New'} task template`}>
    <h2>{template ? 'Edit task template' : 'New task template'}</h2>
    <form onSubmit={async event => {
      event.preventDefault()
      if (saving) return
      setSaving(true)
      setError('')
      try {
        if (template) await updateTaskTemplate(template.id, input)
        else await createTaskTemplate(input)
        onSaved()
      } catch (saveError) {
        setError(`Could not ${template ? 'save' : 'create'} the task template. ${errorMessage(saveError)}`)
      } finally { setSaving(false) }
    }}>
      <fieldset disabled={saving}>
        <div className="form-grid">
          <label className="wide">Name *<input autoFocus required value={input.name} onChange={event => setInput(previous => ({ ...previous, name: event.target.value }))} /></label>
          <label>Category<select value={input.category ?? ''} onChange={event => setInput(previous => ({
            ...previous,
            category: event.target.value === '' ? undefined : Number(event.target.value) as TaskTemplateInput['category'],
          }))}>
            <option value="">Uncategorized</option>
            {Object.entries(Dredz_tasktemplatesdredz_pm_category).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Order<input type="number" min="0" step="1" value={input.order ?? ''} onChange={event => setInput(previous => ({
            ...previous,
            order: event.target.value === '' ? undefined : Number(event.target.value),
          }))} /></label>
          <label>Estimated hours<input type="number" min="0" step="0.25" value={input.estimatedHours ?? ''} onChange={event => setInput(previous => ({
            ...previous,
            estimatedHours: event.target.value === '' ? undefined : Number(event.target.value),
          }))} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit">{saving ? 'Saving…' : template ? 'Save changes' : 'Add template'}</button>
          <button type="button" className="secondary" disabled={saving} onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  </section>
}

export function TaskTemplatesView() {
  const [templates, setTemplates] = useState<TaskTemplate[]>([])
  const [showHidden, setShowHidden] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<TaskTemplate | null | undefined>(undefined)
  const [confirmHide, setConfirmHide] = useState<TaskTemplate | null>(null)
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    let active = true
    loadTaskTemplates(showHidden).then(rows => {
      if (active) { setTemplates(rows); setError(''); setLoading(false) }
    }).catch(loadError => {
      if (active) { setError(errorMessage(loadError)); setLoading(false) }
    })
    return () => { active = false }
  }, [showHidden, revision])

  function refresh() {
    setLoading(true)
    setRevision(value => value + 1)
  }

  return <div className="task-templates-view">
    <div className="card-head">
      <span className="muted">Templates are grouped by category and order.</span>
      <div className="actions">
        <button className={`toggle-pill ${showHidden ? 'active' : ''}`} aria-pressed={showHidden} disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => {
          setLoading(true)
          setShowHidden(value => !value)
          setEditor(undefined)
          setConfirmHide(null)
          setActionError('')
        }}>{showHidden ? 'Hide inactive' : 'Show hidden'}</button>
        <button disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => { setEditor(null); setNotice('') }}><Icon name="plus" size={16} />Add</button>
      </div>
    </div>
    {notice && <p className="success" role="status">{notice}</p>}
    {error && <div className="error" role="alert">Could not load task templates. {error}<button className="secondary" onClick={refresh}>Try again</button></div>}
    {actionError && !confirmHide && <p className="error" role="alert">{actionError}</p>}
    {editor !== undefined && <Modal onClose={() => setEditor(undefined)}>
      <TaskTemplateForm key={editor?.id ?? 'new'} template={editor ?? undefined} onCancel={() => setEditor(undefined)} onSaved={() => {
        setEditor(undefined)
        setNotice(editor ? 'Task template updated.' : 'Task template added.')
        refresh()
      }} />
    </Modal>}
    {confirmHide && <section className="delete-confirmation" role="alertdialog" aria-label="Hide task template">
      <p>Hide “{confirmHide.name}”? It will remain in Dataverse but will not be suggested for new projects.</p>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      <div className="actions">
        <button disabled={busyId !== ''} onClick={async () => {
          setBusyId(confirmHide.id)
          setActionError('')
          try {
            await hideTaskTemplate(confirmHide.id)
            setConfirmHide(null)
            setNotice('Task template hidden.')
            refresh()
          } catch (hideError) { setActionError(`Could not hide the task template. ${errorMessage(hideError)}`) }
          finally { setBusyId('') }
        }}>{busyId ? 'Saving…' : 'Confirm'}</button>
        <button className="secondary" disabled={busyId !== ''} onClick={() => setConfirmHide(null)}>Cancel</button>
      </div>
    </section>}
    {loading && <p role="status">Loading task templates…</p>}
    {!loading && !error && <div className="table-scroll">
      <table>
        <thead><tr><th>Category</th><th>Order</th><th>Name</th><th>Estimated hours</th>{showHidden && <th>State</th>}<th></th></tr></thead>
        <tbody>{templates.map(template => <tr key={template.id}>
          <td>{template.category == null ? 'Uncategorized' : choiceLabel(taskTemplateCategoryNames, template.category)}</td>
          <td>{template.order ?? '—'}</td>
          <td>{template.name}</td>
          <td>{template.estimatedHours ?? '—'}</td>
          {showHidden && <td>{template.statecode === 0 ? 'Active' : 'Hidden'}</td>}
          <td><div className="task-actions">
            <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => {
              setEditor(template)
              setNotice('')
              setActionError('')
              setConfirmHide(null)
            }}>Edit</button>
            {template.statecode === 0
              ? <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={() => {
                setConfirmHide(template)
                setActionError('')
              }}>Hide</button>
              : <button className="secondary" disabled={busyId !== '' || editor !== undefined || confirmHide !== null} onClick={async () => {
                setBusyId(template.id)
                setActionError('')
                try {
                  await restoreTaskTemplate(template.id)
                  setNotice('Task template restored.')
                  refresh()
                } catch (restoreError) { setActionError(`Could not restore the task template. ${errorMessage(restoreError)}`) }
                finally { setBusyId('') }
              }}>Restore</button>}
          </div></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </div>
}
