import { useEffect, useRef, useState } from 'react'
import { choices, openProjectStages, projectKinds, projectStages } from '../config/dataverse'
import { createProject, errorMessage, updateProject } from '../data/projects'
import type { Lookups, Option, Project, ProjectInput } from '../data/projects'
import { createTasksFromTemplates, loadTaskTemplates, matchTaskTemplatesByCategory } from '../data/taskTemplates'
import type { TaskTemplate, TaskTemplateCreationSummary } from '../data/taskTemplates'
import type { Idea } from '../data/ideas'
import { ChoiceField, LookupField } from './FormFields'
import { DictionaryForm } from './DictionaryForm'
import type { DictionaryItem, DictionaryKind } from '../data/dictionaries'

export function ProjectForm({ lookups, project, sourceIdea, defaultOwnerId, onIdeaConverted, onSaved, onCancel }: {
  lookups: Lookups
  project?: Project
  sourceIdea?: Idea
  defaultOwnerId?: string
  onIdeaConverted?: (ideaId: string, projectId: string) => Promise<void>
  onSaved: (closed: boolean, taskSummary?: TaskTemplateCreationSummary, projectId?: string) => void
  onCancel: () => void
}) {
  const [input, setInput] = useState<ProjectInput>(() => project ? {
    name: project.dredz_pm_name,
    kind: project.dredz_pm_kind ?? choices.internal,
    clientId: project._dredz_pm_clientid_value ?? '',
    productId: project._dredz_pm_productid_value ?? '',
    ownerId: project._dredz_pm_owner_value ?? '',
    stage: project.dredz_pm_stage ?? choices.lead,
    endDate: project.dredz_pm_enddate?.slice(0, 10) ?? '',
    startDate: project.dredz_pm_startdate?.slice(0, 10) ?? '',
    description: project.dredz_pm_description ?? '',
    pinned: project.dredz_pm_pinned ?? false,
    value: project.dredz_pm_value == null ? '' : String(project.dredz_pm_value),
    currencyId: project._transactioncurrencyid_value ?? '',
  } : sourceIdea ? {
    name: sourceIdea.dredz_pm_name,
    kind: choices.internal,
    clientId: '',
    productId: lookups.products.some(option => option.id === sourceIdea._dredz_pm_productid_value)
      ? sourceIdea._dredz_pm_productid_value ?? ''
      : '',
    ownerId: lookups.people.some(option => option.id === sourceIdea._dredz_pm_owner_value)
      ? sourceIdea._dredz_pm_owner_value ?? ''
      : defaultOwnerId ?? '',
    stage: choices.lead,
    endDate: '',
    startDate: '',
    description: sourceIdea.dredz_pm_description ?? '',
    pinned: false,
    value: '',
    currencyId: '',
  } : {
    name: '', kind: choices.internal, clientId: '', productId: '', ownerId: '', stage: choices.lead,
    endDate: '', startDate: '', description: '', pinned: false, value: '', currencyId: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [quickCreate, setQuickCreate] = useState<DictionaryKind | null>(null)
  const [addedClients, setAddedClients] = useState<Option[]>([])
  const [addedProducts, setAddedProducts] = useState<Option[]>([])
  const [suggestionData, setSuggestionData] = useState<{ productId: string; templates: TaskTemplate[]; loading: boolean; error: string } | null>(null)
  const [templateSelection, setTemplateSelection] = useState<{ productId: string; ids: string[] } | null>(null)
  const createdConversionProjectId = useRef('')
  const isEditing = Boolean(project)
  const clientOptions = [...lookups.clients, ...addedClients]
  const productOptions = [...lookups.products, ...addedProducts]
  const personOptions = lookups.people
  const productCategory = lookups.productCategories.find(item => item.id === input.productId)?.category
  const suggestionDataForProduct = suggestionData?.productId === input.productId ? suggestionData : null
  const suggestedTemplates = suggestionDataForProduct?.templates ?? []
  const suggestedTemplateIds = suggestedTemplates.map(template => template.id)
  const selectedTemplateIds = templateSelection?.productId === input.productId ? templateSelection.ids : suggestedTemplateIds
  const suggestionsLoading = Boolean(!project && !sourceIdea && input.productId && (!suggestionDataForProduct || suggestionDataForProduct.loading))

  useEffect(() => {
    if (isEditing || sourceIdea || !input.productId) return
    let active = true
    loadTaskTemplates().then(templates => {
      if (!active) return
      setSuggestionData({
        productId: input.productId,
        templates: matchTaskTemplatesByCategory(templates, productCategory),
        loading: false,
        error: '',
      })
    }).catch(loadError => {
      if (active) setSuggestionData({ productId: input.productId, templates: [], loading: false, error: errorMessage(loadError) })
    })
    return () => { active = false }
  }, [input.productId, productCategory, isEditing, sourceIdea])

  const selectedClientHidden = Boolean(project && input.clientId === project._dredz_pm_clientid_value && !clientOptions.some(option => option.id === input.clientId))
  const selectedProductHidden = Boolean(project && input.productId === project._dredz_pm_productid_value && !productOptions.some(option => option.id === input.productId))
  const selectedOwnerHidden = Boolean(project && input.ownerId === project._dredz_pm_owner_value && !personOptions.some(option => option.id === input.ownerId))
  const hiddenClientName = lookups.clientNames.find(option => option.id === input.clientId)?.name
  const hiddenProductName = lookups.productNames.find(option => option.id === input.productId)?.name
  const hiddenOwnerName = lookups.peopleNames.find(option => option.id === input.ownerId)?.name
  function dictionarySaved(item: DictionaryItem) {
    const option = { id: item.id, name: item.name }
    if (item.kind === 'client') {
      setAddedClients(previous => [...previous, option])
      change('clientId', item.id)
    } else {
      setAddedProducts(previous => [...previous, option])
      change('productId', item.id)
    }
    setQuickCreate(null)
  }
  function change<K extends keyof ProjectInput>(key: K, value: ProjectInput[K]) {
    setInput(previous => ({ ...previous, [key]: value }))
  }
  return <section className="panel form-panel" aria-labelledby="project-form-title">
    <h2 id="project-form-title">{project ? 'Edit project' : 'New project'}</h2>
    <form onSubmit={async event => {
      event.preventDefault()
      if (saving) return
      setSaving(true)
      setError('')
      try {
        if (project) await updateProject(project.dredz_project1id, input, project.dredz_pm_stage ?? choices.lead)
        else if (sourceIdea) {
          if (!createdConversionProjectId.current) {
            const createdProject = await createProject(input, sourceIdea.dredz_ideaid)
            createdConversionProjectId.current = createdProject.dredz_project1id
          }
          if (!onIdeaConverted) throw new Error('The idea conversion handler is unavailable.')
          await onIdeaConverted(sourceIdea.dredz_ideaid, createdConversionProjectId.current)
          onSaved(false, undefined, createdConversionProjectId.current)
          return
        }
        else {
          const createdProject = await createProject(input)
          const selectedTemplates = suggestedTemplates.filter(template => selectedTemplateIds.includes(template.id))
          const taskSummary = selectedTemplates.length
            ? await createTasksFromTemplates(createdProject.dredz_project1id, input.ownerId, selectedTemplates, [])
            : undefined
          onSaved(false, taskSummary)
          return
        }
        onSaved(input.stage === choices.completed || input.stage === choices.lost)
      } catch (error) {
        setError(sourceIdea && createdConversionProjectId.current
          ? `The project was created and linked, but the idea could not be marked Converted. Retry to update its status only. ${errorMessage(error)}`
          : `Could not ${project ? 'save' : 'create'} the project. ${errorMessage(error)}`)
      } finally { setSaving(false) }
    }}>
      <fieldset disabled={saving || Boolean(createdConversionProjectId.current)}>
        <div className="form-grid">
          <label className="wide">Project name *<input autoFocus required value={input.name} onChange={event => change('name', event.target.value)} /></label>
          <ChoiceField label="Type" value={input.kind} labels={projectKinds} onChange={value => {
            setInput(previous => ({ ...previous, kind: value, clientId: value === choices.client ? previous.clientId : '' }))
          }} />
          {input.kind === choices.client && <div className="lookup-create-field">
            {selectedClientHidden && <p className="muted">Current client: {hiddenClientName} (hidden)</p>}
            <LookupField label="Client" required={!selectedClientHidden} value={selectedClientHidden ? '' : input.clientId} options={clientOptions} onChange={value => change('clientId', value)} />
            <button type="button" className="link-button" onClick={() => setQuickCreate('client')}>+ New client</button>
          </div>}
          <div className="lookup-create-field">
            {selectedProductHidden && <p className="muted">Current product: {hiddenProductName} (hidden)</p>}
            <LookupField label="Product" value={selectedProductHidden ? '' : input.productId} options={productOptions} onChange={value => change('productId', value)} />
            <button type="button" className="link-button" onClick={() => setQuickCreate('product')}>+ New product</button>
          </div>
          {!project && !sourceIdea && input.productId && <>
            <label className="checkbox"><input type="checkbox"
              checked={suggestedTemplates.length > 0 && selectedTemplateIds.length === suggestedTemplates.length}
              disabled={suggestionsLoading}
              onChange={event => setTemplateSelection({ productId: input.productId, ids: event.target.checked ? suggestedTemplateIds : [] })}
            />Add {selectedTemplateIds.length} suggested tasks</label>
            {suggestionsLoading && <p className="muted" role="status">Loading suggested task templates…</p>}
            {suggestionDataForProduct?.error && <p className="error" role="alert">Could not load suggested tasks. {suggestionDataForProduct.error}</p>}
            {!suggestionsLoading && !suggestionDataForProduct?.error && suggestedTemplates.length === 0 && <p className="muted">No task templates match this product category.</p>}
            {suggestedTemplates.length > 0 && <fieldset className="wide suggested-task-list">
              <legend>Suggested tasks</legend>
              {suggestedTemplates.map(template => <label className="checkbox" key={template.id}>
                <input type="checkbox" checked={selectedTemplateIds.includes(template.id)} onChange={event => setTemplateSelection({
                  productId: input.productId,
                  ids: event.target.checked
                    ? [...selectedTemplateIds, template.id]
                    : selectedTemplateIds.filter(id => id !== template.id),
                })} />
                {template.name}{template.estimatedHours == null ? '' : ` · ${template.estimatedHours} h`}
              </label>)}
            </fieldset>}
          </>}
          <ChoiceField label="Stage" value={input.stage} labels={project ? projectStages : openProjectStages} onChange={value => change('stage', value)} />
          <div className="lookup-create-field">
            {selectedOwnerHidden && <p className="muted">Current owner: {hiddenOwnerName ?? 'not available in the active user list'} (hidden)</p>}
            <LookupField label="Owner" required value={selectedOwnerHidden ? '' : input.ownerId} options={personOptions} onChange={value => change('ownerId', value)} />
          </div>
          <label>Planned end date<input type="date" value={input.endDate} onChange={event => change('endDate', event.target.value)} /></label>
        </div>
        {quickCreate && <DictionaryForm key={quickCreate} kind={quickCreate} compact onCancel={() => setQuickCreate(null)} onSaved={dictionarySaved} />}
        <details><summary>More fields</summary><div className="form-grid">
          <label>Start date<input type="date" value={input.startDate} onChange={event => change('startDate', event.target.value)} /></label>
          <label>Value<input type="number" min="0" step="0.01" value={input.value} onChange={event => {
            setInput(previous => ({ ...previous, value: event.target.value, currencyId: event.target.value === '' ? '' : previous.currencyId }))
          }} /></label>
          {input.value !== '' && <LookupField label="Currency" required value={input.currencyId} options={lookups.currencies} onChange={value => change('currencyId', value)} />}
          <label className="wide">Description<textarea rows={3} value={input.description} onChange={event => change('description', event.target.value)} /></label>
          <label className="checkbox"><input type="checkbox" checked={input.pinned} onChange={event => change('pinned', event.target.checked)} />Pin project</label>
        </div></details>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving}>{saving ? 'Saving…' : createdConversionProjectId.current ? 'Retry conversion' : project ? 'Save changes' : 'Create project'}</button>
        <button type="button" className="secondary" disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  </section>
}
