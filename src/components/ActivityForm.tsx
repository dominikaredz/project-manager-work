import { useState } from 'react'
import { activityKindNames, activityKindValue, manualActivityKindOptions } from '../config/dataverse'
import { createIdeaActivity, createProjectActivity, errorMessage, today, updateLastActivity, uploadActivityAttachment } from '../data/projects'
import type { ActivityTarget, ProjectActivityInput, ProjectActivitySaved } from '../data/projects'

export function ActivityForm({ target, onCancel, onSaved }: {
  target: ActivityTarget
  onCancel: () => void
  onSaved: () => void
}) {
  const [input, setInput] = useState<ProjectActivityInput>({
    name: '',
    kind: activityKindValue(activityKindNames.update),
    date: today(),
    summary: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<ProjectActivitySaved | null>(null)
  const [retrying, setRetrying] = useState(false)

  async function retryAttachment() {
    if (!saved || !input.file || retrying) return
    setRetrying(true)
    setError('')
    try {
      await uploadActivityAttachment(saved.activity.dredz_activityid, input.file)
      setSaved(previous => previous ? { ...previous, attachmentError: undefined } : previous)
      onSaved()
    } catch (error) {
      setError(`Could not upload the attachment. ${errorMessage(error)}`)
    } finally { setRetrying(false) }
  }

  async function retryLastActivity() {
    if (!saved || target.type !== 'project' || retrying) return
    setRetrying(true)
    setError('')
    try {
      await updateLastActivity(target.id, today())
      setSaved(previous => previous ? { ...previous, lastActivityError: undefined } : previous)
      onSaved()
    } catch (error) {
      setError(`Could not update the project's last activity. ${errorMessage(error)}`)
    } finally { setRetrying(false) }
  }

  const hasSaveWarnings = Boolean(saved?.attachmentError || saved?.lastActivityError)
  const isIdea = target.type === 'idea'

  return <section className="panel form-panel activity-form" aria-labelledby="activity-form-title">
    <h2 id="activity-form-title">{isIdea ? 'Add note' : 'Add update'}</h2>
    <p>{target.name}</p>
    {saved
      ? <>
        <p className="success" role="status">Update saved.</p>
        {saved.attachmentError && <p className="error" role="alert">The update was saved, but its attachment could not be uploaded. {saved.attachmentError}</p>}
        {saved.lastActivityError && <p className="error" role="alert">The update was saved, but the project's last activity could not be refreshed. {saved.lastActivityError}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          {saved.attachmentError && input.file && <button type="button" className="secondary" disabled={retrying} onClick={() => void retryAttachment()}>{retrying ? 'Retrying…' : 'Retry attachment'}</button>}
          {saved.lastActivityError && <button type="button" className="secondary" disabled={retrying} onClick={() => void retryLastActivity()}>{retrying ? 'Retrying…' : 'Retry activity date'}</button>}
          <button type="button" onClick={onCancel}>{hasSaveWarnings ? 'Close' : 'Done'}</button>
        </div>
      </>
      : <form onSubmit={async event => {
        event.preventDefault()
        if (saving) return
        setSaving(true)
        setError('')
        try {
          const result = isIdea
            ? await createIdeaActivity(target.id, input)
            : await createProjectActivity(target.id, input)
          onSaved()
          if (result.attachmentError || result.lastActivityError) setSaved(result)
          else onCancel()
        } catch (error) {
          setError(`Could not save the ${isIdea ? 'note' : 'update'}. ${errorMessage(error)}`)
        } finally { setSaving(false) }
      }}>
        <fieldset disabled={saving}>
          <div className="form-grid">
            <label className="wide">Title *<input autoFocus required value={input.name} onChange={event => setInput(previous => ({ ...previous, name: event.target.value }))} /></label>
            <label>Kind<select value={input.kind} onChange={event => setInput(previous => ({ ...previous, kind: Number(event.target.value) as ProjectActivityInput['kind'] }))}>
              {manualActivityKindOptions().map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            </select></label>
            <label>Date<input type="date" required value={input.date} onChange={event => setInput(previous => ({ ...previous, date: event.target.value }))} /></label>
            <label className="wide">Description<textarea rows={4} value={input.summary} onChange={event => setInput(previous => ({ ...previous, summary: event.target.value }))} /></label>
            <label className="wide">Attachment<input type="file" onChange={event => setInput(previous => ({ ...previous, file: event.target.files?.[0] }))} /></label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions"><button type="submit">{saving ? 'Saving…' : isIdea ? 'Save note' : 'Save update'}</button><button type="button" className="secondary" onClick={onCancel}>Cancel</button></div>
        </fieldset>
      </form>}
  </section>
}
