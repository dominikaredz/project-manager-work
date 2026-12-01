import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { activityKindNames, activityKindValue, firstIdeaStageValue, ideaStageValue, ideaStages } from '../config/dataverse'
import { IdeaDetail } from './IdeaDetail'
import { createIdea, filterIdeas, loadIdeaProjects, loadIdeas, unassignedIdeaOwner, updateIdeaStage } from '../data/ideas'
import type { Idea, IdeaFilters, IdeaProject, IdeaStage } from '../data/ideas'
import type { Lookups } from '../data/projects'
import { createIdeaActivity, errorMessage, loadIdeaActivityFileCounts, lookupName, personName, today, uploadActivityAttachment } from '../data/projects'
import { Icon } from './ui'

const emptyFilters: IdeaFilters = { stage: '', ownerId: '', effortMin: '', effortMax: '' }

export function IdeasView({ lookups, currentPersonId, refreshKey, onConvertToProject, onOpenProject }: {
  lookups: Lookups
  currentPersonId: string
  refreshKey: number
  onConvertToProject: (idea: Idea) => void
  onOpenProject: (id: string) => void
}) {
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [linkedProjects, setLinkedProjects] = useState<IdeaProject[]>([])
  const [fileCounts, setFileCounts] = useState<Map<string, number>>(new Map())
  const [fileCountsError, setFileCountsError] = useState('')
  const [filters, setFilters] = useState<IdeaFilters>(emptyFilters)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [linkedProjectsError, setLinkedProjectsError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [initialFile, setInitialFile] = useState<File>()
  const [savingIdea, setSavingIdea] = useState(false)
  const [savingStatusId, setSavingStatusId] = useState('')
  const [selectedIdeaId, setSelectedIdeaId] = useState('')
  const [activityRevision, setActivityRevision] = useState(0)
  const [initialAttachmentError, setInitialAttachmentError] = useState('')
  const [initialAttachmentRetry, setInitialAttachmentRetry] = useState<{ activityId: string; file: File } | null>(null)
  const [retryingAttachment, setRetryingAttachment] = useState(false)

  useEffect(() => {
    let active = true
    loadIdeas().then(async rows => {
      if (!active) return
      setIdeas(rows)
      setLoading(false)
      const ideaIds = rows.map(idea => idea.dredz_ideaid)
      const [projectsResult, fileCountsResult] = await Promise.allSettled([
        loadIdeaProjects(ideaIds),
        loadIdeaActivityFileCounts(ideaIds),
      ])
      if (!active) return
      if (projectsResult.status === 'fulfilled') {
        setLinkedProjects(projectsResult.value)
        setLinkedProjectsError('')
      } else setLinkedProjectsError(errorMessage(projectsResult.reason))
      if (fileCountsResult.status === 'fulfilled') {
        setFileCounts(fileCountsResult.value)
        setFileCountsError('')
      } else setFileCountsError(errorMessage(fileCountsResult.reason))
    }).catch(loadError => {
      if (active) { setError(errorMessage(loadError)); setLoading(false) }
    })
    return () => { active = false }
  }, [revision, refreshKey, activityRevision])

  const visibleIdeas = filterIdeas(ideas, filters)
  const filtersActive = Object.values(filters).some(value => value !== '')
  const convertedStage = ideaStageValue('Converted')

  function refresh() {
    setLoading(true)
    setRevision(value => value + 1)
  }

  async function addIdea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingIdea) return
    setSavingIdea(true)
    setActionError('')
    setInitialAttachmentError('')
    setInitialAttachmentRetry(null)
    try {
      const created = await createIdea({
        name: title,
        description,
        stage: firstIdeaStageValue(),
        ...(currentPersonId ? { ownerId: currentPersonId } : {}),
      })
      let initialNoteCreated = false
      if (initialFile) {
        try {
          const result = await createIdeaActivity(created.dredz_ideaid, {
            name: 'Initial attachment',
            kind: activityKindValue(activityKindNames.update),
            date: today(),
            summary: '',
            file: initialFile,
          })
          initialNoteCreated = true
          if (result.attachmentError) {
            setInitialAttachmentError(`Idea was saved, but its file could not be uploaded. ${result.attachmentError}`)
            setInitialAttachmentRetry({ activityId: result.activity.dredz_activityid, file: initialFile })
          }
        } catch (noteError) {
          setInitialAttachmentError(`Idea was saved, but its first note could not be created. ${errorMessage(noteError)} Add the file from the idea details.`)
        }
      }
      setTitle('')
      setDescription('')
      setInitialFile(undefined)
      setShowQuickAdd(false)
      setNotice(initialFile ? initialNoteCreated ? 'Idea added with an initial note.' : 'Idea added; the initial note needs attention.' : 'Idea added.')
      refresh()
    } catch (saveError) {
      setActionError(`Could not add the idea. ${errorMessage(saveError)}`)
    } finally { setSavingIdea(false) }
  }

  async function retryInitialAttachment() {
    if (!initialAttachmentRetry || retryingAttachment) return
    setRetryingAttachment(true)
    setInitialAttachmentError('')
    try {
      await uploadActivityAttachment(initialAttachmentRetry.activityId, initialAttachmentRetry.file)
      setInitialAttachmentRetry(null)
      setInitialAttachmentError('')
      setNotice('Initial file uploaded.')
      setActivityRevision(value => value + 1)
    } catch (uploadError) {
      setInitialAttachmentError(`Could not upload the file. ${errorMessage(uploadError)}`)
    } finally { setRetryingAttachment(false) }
  }

  async function changeStage(idea: Idea, stage: IdeaStage) {
    if (savingStatusId) return
    setSavingStatusId(idea.dredz_ideaid)
    setActionError('')
    try {
      await updateIdeaStage(idea.dredz_ideaid, stage)
      setNotice('Idea status updated.')
      refresh()
    } catch (saveError) {
      setActionError(`Could not update the idea status. ${errorMessage(saveError)}`)
    } finally { setSavingStatusId('') }
  }

  const selectedIdea = ideas.find(idea => idea.dredz_ideaid === selectedIdeaId)

  return <section className="ideas-view" aria-label="Ideas backlog">
    <div className="card ideas-toolbar">
      <div className="card-head">
        <div><p className="eyebrow">Ideas backlog</p><h2>Ideas</h2></div>
        {!showQuickAdd && <button onClick={() => { setShowQuickAdd(true); setNotice(''); setActionError('') }}><Icon name="plus" size={16} />Add idea</button>}
      </div>
      <div className="idea-filters">
        <label>Status<select value={filters.stage} onChange={event => setFilters(previous => ({ ...previous, stage: event.target.value }))}>
          <option value="">All statuses</option>
          {Object.entries(ideaStages).map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}
        </select></label>
        <label>Person<select value={filters.ownerId} onChange={event => setFilters(previous => ({ ...previous, ownerId: event.target.value }))}>
          <option value="">All people</option>
          <option value={unassignedIdeaOwner}>Unassigned</option>
          {lookups.people.map(person => <option key={person.id} value={person.id}>{personName(person.name)}</option>)}
        </select></label>
        <label>Effort from<input type="number" min="0" step="0.25" value={filters.effortMin} onChange={event => setFilters(previous => ({ ...previous, effortMin: event.target.value }))} /></label>
        <label>Effort to<input type="number" min="0" step="0.25" value={filters.effortMax} onChange={event => setFilters(previous => ({ ...previous, effortMax: event.target.value }))} /></label>
        {filtersActive && <button className="secondary" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
      </div>
    </div>

    {notice && <p className="success" role="status">{notice}</p>}
    {actionError && <p className="error" role="alert">{actionError}</p>}
    {initialAttachmentError && <div className="error" role="alert">
      {initialAttachmentError}
      {initialAttachmentRetry && <button type="button" className="secondary" disabled={retryingAttachment} onClick={() => void retryInitialAttachment()}>{retryingAttachment ? 'Retrying…' : 'Retry upload'}</button>}
    </div>}
    {fileCountsError && <p className="error" role="alert">Could not load idea file counts. {fileCountsError}</p>}
    {error && <div className="error" role="alert">Could not load ideas. {error}<button className="secondary" onClick={refresh}>Try again</button></div>}
    {linkedProjectsError && <div className="error" role="alert">Could not load projects linked to ideas. {linkedProjectsError}<button className="secondary" onClick={refresh}>Try again</button></div>}

    {showQuickAdd && <form className="card idea-quick-add" onSubmit={event => void addIdea(event)}>
      <div className="card-head"><h2>Quick add idea</h2></div>
      <label>Title *<input autoFocus required value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>Description<textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} /></label>
      <label>Optional file<input type="file" onChange={event => setInitialFile(event.target.files?.[0])} /></label>
      {initialFile && <p className="muted">First note attachment: {initialFile.name}</p>}
      <div className="actions">
        <button type="submit" disabled={savingIdea}>{savingIdea ? 'Saving…' : 'Add idea'}</button>
        <button type="button" className="secondary" disabled={savingIdea} onClick={() => { setShowQuickAdd(false); setInitialFile(undefined) }}>Cancel</button>
      </div>
    </form>}

    {loading ? <p className="muted" role="status">Loading ideas…</p>
      : visibleIdeas.length === 0
        ? <p className="empty">{filtersActive ? 'No ideas match these filters.' : 'No ideas yet.'}</p>
        : <div className="ideas-grid">{visibleIdeas.map(idea => {
          const projects = linkedProjects.filter(project => project._dredz_pm_ideaid_value === idea.dredz_ideaid)
          const fileCount = fileCounts.get(idea.dredz_ideaid) ?? 0
          return <article className="card idea-card" key={idea.dredz_ideaid} tabIndex={0} aria-label={`Open ${idea.dredz_pm_name} details`}
            onClick={event => {
              if (event.target instanceof Element && event.target.closest('button,select,input,textarea,a,label')) return
              setSelectedIdeaId(idea.dredz_ideaid)
            }}
            onKeyDown={event => {
              if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
              event.preventDefault()
              setSelectedIdeaId(idea.dredz_ideaid)
            }}>
            <div className="idea-card-head">
              <div><h3><button type="button" className="link-button idea-title-button" onClick={() => setSelectedIdeaId(idea.dredz_ideaid)}>{idea.dredz_pm_name}</button></h3><span className="chip chip-neutral">{idea.dredz_pm_stage == null ? 'Not set' : ideaStages[idea.dredz_pm_stage]}</span></div>
              <label>Status<select aria-label={`Status of ${idea.dredz_pm_name}`} value={idea.dredz_pm_stage ?? ''} disabled={savingStatusId === idea.dredz_ideaid} onChange={event => {
                if (event.target.value !== '') void changeStage(idea, Number(event.target.value) as IdeaStage)
              }}>
                {idea.dredz_pm_stage == null && <option value="">Not set</option>}
                {Object.entries(ideaStages).map(([stage, label]) => <option key={stage} value={stage}>{label}</option>)}
              </select></label>
            </div>
            {idea.dredz_pm_description && <p className="idea-description">{idea.dredz_pm_description}</p>}
            <dl className="idea-metadata">
              <div><dt>Person</dt><dd>{personName(lookupName(lookups.peopleNames, idea._dredz_pm_owner_value))}</dd></div>
              <div><dt>Product</dt><dd>{lookupName(lookups.productNames, idea._dredz_pm_productid_value)}</dd></div>
              <div><dt>Effort</dt><dd>{idea.dredz_pm_effort ?? '—'}</dd></div>
              <div><dt>Files</dt><dd>{fileCountsError ? 'Unavailable' : fileCount}</dd></div>
            </dl>
            {projects.length > 0 && <div className="idea-linked-projects">
              <span className="muted">Projects</span>
              {projects.map(project => <button type="button" className="link-button" key={project.dredz_project1id} onClick={() => onOpenProject(project.dredz_project1id)}>{project.dredz_pm_name}</button>)}
            </div>}
            {idea.dredz_pm_stage !== convertedStage && projects.length === 0 && <button className="secondary" disabled={savingIdea || savingStatusId !== ''} onClick={() => onConvertToProject(idea)}>
              Convert to project
            </button>}
          </article>
        })}</div>}
    {selectedIdea && <IdeaDetail
      key={selectedIdea.dredz_ideaid}
      idea={selectedIdea}
      lookups={lookups}
      projects={linkedProjects}
      refreshKey={activityRevision}
      onClose={() => setSelectedIdeaId('')}
      onUpdated={updated => setIdeas(previous => previous.map(item => item.dredz_ideaid === updated.dredz_ideaid ? updated : item))}
      onActivitiesChanged={() => setActivityRevision(value => value + 1)}
      onOpenProject={id => { setSelectedIdeaId(''); onOpenProject(id) }}
      onConvertToProject={idea => { setSelectedIdeaId(''); onConvertToProject(idea) }} />}
  </section>
}
