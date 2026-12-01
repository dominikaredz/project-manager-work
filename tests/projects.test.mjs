import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { registerChatHistoryTests } from '../src/agent/chatHistory.test.mjs'

const mockPath = fileURLToPath(new URL('./power-data.mjs', import.meta.url))
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true },
  resolve: { alias: [{ find: '@microsoft/power-apps/data', replacement: mockPath }] },
})
const data = await server.ssrLoadModule('/src/data/projects.ts')
const projectFilters = await server.ssrLoadModule('/src/data/projectFilters.ts')
const myTasks = await server.ssrLoadModule('/src/data/myTasks.ts')
const delegation = await server.ssrLoadModule('/src/data/delegation.ts')
const taskFilters = await server.ssrLoadModule('/src/data/taskFilters.ts')
const projectDetails = await server.ssrLoadModule('/src/data/projectDetails.ts')
const projectPipeline = await server.ssrLoadModule('/src/data/projectPipeline.ts')
const projectInsights = await server.ssrLoadModule('/src/data/projectInsights.ts')
const projectTimeline = await server.ssrLoadModule('/src/data/projectTimeline.ts')
const dashboard = await server.ssrLoadModule('/src/data/dashboard.ts')
const ideas = await server.ssrLoadModule('/src/data/ideas.ts')
const appMembers = await server.ssrLoadModule('/src/data/appMembers.ts')
const dataverse = await server.ssrLoadModule('/src/config/dataverse.ts')
const dictionaries = await server.ssrLoadModule('/src/data/dictionaries.ts')
const taskTemplates = await server.ssrLoadModule('/src/data/taskTemplates.ts')
const { validatePlan } = await server.ssrLoadModule('/src/agent/agentValidation.ts')
const agentService = await server.ssrLoadModule('/src/agent/agentService.ts')
const chatHistory = await server.ssrLoadModule('/src/agent/chatHistory.ts')
const { MyTasksView } = await server.ssrLoadModule('/src/components/MyTasksView.tsx')
const { Dashboard } = await server.ssrLoadModule('/src/components/Dashboard.tsx')
const { OneOnOneView } = await server.ssrLoadModule('/src/components/OneOnOneView.tsx')
const { InsightsView } = await server.ssrLoadModule('/src/components/InsightsView.tsx')
const { state } = await server.ssrLoadModule(mockPath)
after(() => server.close())
beforeEach(() => {
  state.calls.length = 0
  state.pages.length = 0
  state.createError = null
  state.updateError = null
  state.deleteError = null
  state.executeError = null
})
registerChatHistoryTests({ service: agentService, history: chatHistory, state })

const projectId = '11111111-1111-1111-1111-111111111111'
const personId = '22222222-2222-2222-2222-222222222222'
const clientId = '33333333-3333-3333-3333-333333333333'
const currencyId = '44444444-4444-4444-4444-444444444444'
const project = {
  name: ' Projekt testowy ', kind: 707970001, stage: 707970000,
  clientId: '', productId: '', ownerId: personId, endDate: '', startDate: '',
  description: '', pinned: false, value: '', currencyId: '',
}
const task = {
  name: ' Zadanie testowe ', projectId, ownerId: personId, requestedById: personId,
  dueDate: '2026-12-01', status: 707970000, priority: 707970001,
  description: '', estimatedHours: '',
}

test('internal project omits client and currency, even with stale selections', async () => {
  await data.createProject({ ...project, clientId, currencyId })
  const { table, record } = state.calls[0]
  assert.equal(table, 'dredz_project1s')
  assert.equal(record.dredz_pm_name, 'Projekt testowy')
  assert.equal(record.statecode, 0)
  assert.equal(record.dredz_pm_lastactivity, data.today())
  assert.equal('dredz_pm_clientid@odata.bind' in record, false)
  assert.equal('transactioncurrencyid@odata.bind' in record, false)
})

test('client project requires a client and uses the configured bind', async () => {
  await assert.rejects(data.createProject({ ...project, kind: 707970000 }), /Select a client/)
  assert.equal(state.calls.length, 0)
  await data.createProject({ ...project, kind: 707970000, clientId, ownerId: personId })
  assert.equal(state.calls[0].record['dredz_pm_clientid@odata.bind'], `/dredz_clients(${clientId})`)
  assert.equal(state.calls[0].record['dredz_pm_owner@odata.bind'], `/systemusers(${personId})`)
})

test('projects require an owner on create and update', async () => {
  await assert.rejects(data.createProject({ ...project, ownerId: '' }), /Select an owner/)
  await assert.rejects(data.updateProject(projectId, { ...project, ownerId: '' }), /Select an owner/)
  assert.equal(state.calls.length, 0)
})

test('project updates validate client projects and clear empty lookups', async () => {
  await assert.rejects(data.updateProject(projectId, { ...project, kind: 707970000 }), /Select a client/)
  assert.equal(state.calls.length, 0)
  await data.updateProject(projectId, { ...project, clientId, kind: 707970000 })
  assert.equal(state.calls[0].operation, 'update')
  assert.equal(state.calls[0].table, 'dredz_project1s')
  assert.equal(state.calls[0].id, projectId)
  assert.equal(state.calls[0].record['dredz_pm_clientid@odata.bind'], `/dredz_clients(${clientId})`)
  await data.updateProject(projectId, project)
  assert.equal(state.calls[1].record['dredz_pm_clientid@odata.bind'], null)
  assert.equal(state.calls[1].record['dredz_pm_productid@odata.bind'], null)
  assert.equal(state.calls[1].record['dredz_pm_owner@odata.bind'], `/systemusers(${personId})`)
  assert.equal(state.calls[1].record.dredz_pm_name, 'Projekt testowy')
})

test('inline project updates validate the full input but patch only the changed field', async () => {
  await data.updateProjectField(projectId, { ...project, name: 'Updated name' }, 'name')
  assert.deepEqual(state.calls[0].record, { dredz_pm_name: 'Updated name' })
  await assert.rejects(data.updateProjectField(projectId, { ...project, name: ' ' }, 'name'), /Enter a project name/)
  assert.equal(state.calls.length, 1)
})

test('inline project value updates include its currency and closed stages use lifecycle flow', async () => {
  await data.updateProjectField(projectId, { ...project, value: '0', currencyId }, 'value')
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_value: 0,
    'transactioncurrencyid@odata.bind': `/transactioncurrencies(${currencyId})`,
  })
  await assert.rejects(data.updateProjectField(projectId, { ...project, stage: 707970005 }, 'stage'), /project close dialog/)
  assert.equal(state.calls.length, 1)
})

test('inline stage changes write a dated Stage change entry to the project timeline', async () => {
  await data.updateProjectField(projectId, { ...project, stage: 707970001 }, 'stage', 707970000)
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_stage: 707970001,
    dredz_pm_lastactivity: data.today(),
  })
  assert.equal(state.calls[1].table, 'dredz_activities')
  assert.equal(state.calls[1].record.dredz_pm_name, 'Stage: Lead → Opportunity')
  assert.equal(state.calls[1].record.dredz_pm_date, data.today())
  assert.equal(state.calls[1].record.dredz_pm_kind, dataverse.activityKindValue(dataverse.activityKindNames.stageChange))
})

test('moving a pipeline project updates its stage and last activity together', async () => {
  await data.moveProjectToStage(projectId, 707970002, 707970000)
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_stage: 707970002,
    dredz_pm_lastactivity: data.today(),
  })
  assert.equal(state.calls[1].table, 'dredz_activities')
  assert.equal(state.calls[1].record.dredz_pm_name, 'Stage: Lead → Budget approved')
  assert.equal(state.calls[1].record.dredz_pm_kind, dataverse.activityKindValue(dataverse.activityKindNames.stageChange))
  assert.equal(state.calls[1].record.dredz_pm_date, data.today())
  await assert.rejects(data.moveProjectToStage(projectId, 707970005, 707970002), /active project stage/)
  assert.equal(state.calls.length, 2)
})

test('closing a project updates its stage, state, status, and activity in one request', async () => {
  await data.closeProject(projectId, 707970005, 707970000)
  assert.equal(state.calls.length, 2)
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_stage: 707970005,
    statecode: 1,
    statuscode: 2,
    dredz_pm_lastactivity: data.today(),
  })
  state.calls.length = 0
  await data.closeProject(projectId, 707970006, 707970005)
  assert.equal(state.calls[0].record.dredz_pm_stage, 707970006)
  assert.equal(state.calls[0].record.statecode, 1)
  await assert.rejects(data.closeProject(projectId, 707970001, 707970006), /Completed or Lost/)
  assert.equal(state.calls.length, 2)
})

test('restoring a project activates it and sets its chosen open stage and activity', async () => {
  await data.restoreProject(projectId, 707970004, 707970005)
  assert.equal(state.calls.length, 2)
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_stage: 707970004,
    statecode: 0,
    statuscode: 1,
    dredz_pm_lastactivity: data.today(),
  })
  await assert.rejects(data.restoreProject(projectId, 707970005, 707970004), /active project stage/)
  assert.equal(state.calls.length, 2)
})

test('adding a project update links it, trims its fields, and refreshes project activity', async () => {
  const saved = await data.createProjectActivity(projectId, {
    name: ' TEST client call ',
    kind: dataverse.activityKindValue('Client conversation'),
    date: '2026-11-26',
    summary: ' Discussed next steps. ',
    file: { name: 'notes.txt', arrayBuffer: async () => new ArrayBuffer(0) },
  })
  assert.equal(state.calls[0].table, 'dredz_activities')
  assert.equal(state.calls[0].record.dredz_pm_name, 'TEST client call')
  assert.equal(state.calls[0].record.dredz_pm_summary, 'Discussed next steps.')
  assert.equal(state.calls[0].record['dredz_pm_projectid@odata.bind'], `/dredz_project1s(${projectId})`)
  assert.equal('dredz_pm_ideaid@odata.bind' in state.calls[0].record, false)
  assert.deepEqual(state.calls[1], {
    operation: 'upload',
    table: 'dredz_activities',
    id: '66666666-6666-6666-6666-666666666666',
    columnName: 'dredz_pm_attachments',
    fileName: 'notes.txt',
  })
  assert.equal(state.calls[2].record.dredz_pm_lastactivity, data.today())
  assert.equal(saved.attachmentError, undefined)
  assert.equal(saved.lastActivityError, undefined)
})

test('activity queries request Created By details and newest-first ordering', async () => {
  state.pages.push({
    success: true,
    data: [
      { dredz_activityid: 'older', dredz_pm_date: '2026-11-20', createdon: '2026-11-20T09:00:00Z' },
      { dredz_activityid: 'newer', dredz_pm_date: '2026-11-26', createdon: '2026-11-26T09:00:00Z' },
    ],
  })

  const activities = await data.loadProjectActivities(projectId)
  assert.equal(activities.length, 2)
  const query = state.calls[0].options
  assert.deepEqual(query.expand, ['createdby($select=fullname)'])
  assert.equal(query.filter, `statecode eq 0 and _dredz_pm_projectid_value eq ${projectId}`)
  assert.deepEqual(query.orderBy, ['dredz_pm_date desc', 'createdon desc'])
})

test('stage change query batches project IDs, follows pages, and surfaces errors', async () => {
  const ids = Array.from({ length: 21 }, (_, index) => `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`)
  state.pages.push(
    { success: true, data: [{ dredz_activityid: 'first' }], skipToken: 'next' },
    { success: true, data: [{ dredz_activityid: 'second' }] },
    { success: true, data: [{ dredz_activityid: 'third' }] },
  )
  const rows = await data.loadProjectStageChanges(ids)
  assert.deepEqual(rows.map(row => row.dredz_activityid), ['first', 'second', 'third'])
  assert.match(state.calls[0].options.filter, new RegExp(`dredz_pm_kind eq ${dataverse.activityKindValue(dataverse.activityKindNames.stageChange)}`))
  assert.match(state.calls[0].options.filter, new RegExp(ids[0]))
  assert.doesNotMatch(state.calls[0].options.filter, new RegExp(ids[20]))
  assert.equal(state.calls[1].options.skipToken, 'next')
  assert.match(state.calls[2].options.filter, new RegExp(ids[20]))
  state.pages.push({ success: false, error: new Error('TEST stage query failed') })
  await assert.rejects(data.loadProjectStageChanges([projectId]), /TEST stage query failed/)
  await assert.rejects(data.loadProjectStageChanges(['invalid']), /invalid/)
})

test('latest activity kind query requests only the newest project entry', async () => {
  const escalationKind = dataverse.activityKindValue(dataverse.activityKindNames.escalation)
  state.pages.push({ success: true, data: [{ dredz_pm_kind: escalationKind }] })
  assert.equal(await data.loadLatestProjectActivityKind(projectId), escalationKind)
  assert.equal(state.calls[0].options.top, 1)
  assert.deepEqual(state.calls[0].options.orderBy, ['dredz_pm_date desc', 'createdon desc'])
})

test('Stage change is model-derived, hidden from manual updates, and latest Escalations are detected', () => {
  assert.equal(dataverse.activityKinds[dataverse.activityKindValue(dataverse.activityKindNames.stageChange)], 'Stage change')
  assert.ok(dataverse.manualActivityKindOptions().some(([, label]) => label === 'Decision'))
  assert.equal(dataverse.manualActivityKindOptions().some(([, label]) => label === 'Stage change'), false)

  const ids = ['escalation-project', 'resolved-project', 'no-activity']
  const latestKinds = new Map([
    [ids[0], dataverse.activityKindValue(dataverse.activityKindNames.escalation)],
    [ids[1], dataverse.activityKindValue(dataverse.activityKindNames.update)],
  ])
  assert.deepEqual(projectTimeline.projectIdsWithLatestEscalation(ids, latestKinds), [ids[0]])
})

test('timeline sorting uses date then creation time, and stale projects follow the configured threshold', () => {
  const sorted = projectTimeline.sortProjectActivities([
    { dredz_activityid: 'same-day-old', dredz_pm_date: '2026-11-27', createdon: '2026-11-27T08:00:00Z' },
    { dredz_activityid: 'older', dredz_pm_date: '2026-11-26', createdon: '2026-11-27T10:00:00Z' },
    { dredz_activityid: 'same-day-new', dredz_pm_date: '2026-11-27', createdon: '2026-11-27T11:00:00Z' },
    { dredz_activityid: 'undated-latest', createdon: '2026-11-28T11:00:00Z' },
  ])
  assert.deepEqual(sorted.map(activity => activity.dredz_activityid), ['undated-latest', 'same-day-new', 'same-day-old', 'older'])

  const now = new Date('2026-11-27T12:00:00+01:00')
  const stale = projectTimeline.projectsWithoutActivity([
    { dredz_project1id: 'recent', dredz_pm_name: 'Recent', dredz_pm_lastactivity: '2026-11-14' },
    { dredz_project1id: 'boundary', dredz_pm_name: 'Boundary', dredz_pm_lastactivity: '2026-11-13' },
    { dredz_project1id: 'stale', dredz_pm_name: 'Stale', dredz_pm_lastactivity: '2026-11-12' },
    { dredz_project1id: 'never', dredz_pm_name: 'Never' },
    { dredz_project1id: 'new', dredz_pm_name: 'New', createdon: '2026-11-25T09:30:00Z' },
    { dredz_project1id: 'old-created', dredz_pm_name: 'Old created', createdon: '2026-10-01T09:30:00Z' },
  ], now)
  assert.deepEqual(stale.map(item => item.project.dredz_project1id), ['never', 'old-created', 'stale'])
})

test('editing a project to either closed stage deactivates it', async () => {
  for (const stage of [707970005, 707970006]) {
    state.calls.length = 0
    await data.updateProject(projectId, { ...project, stage }, project.stage)
    assert.equal(state.calls.length, 2)
    assert.equal(state.calls[0].record.dredz_pm_stage, stage)
    assert.equal(state.calls[0].record.statecode, 1)
    assert.equal(state.calls[0].record.statuscode, 2)
    assert.equal(state.calls[0].record.dredz_pm_lastactivity, data.today())
  }
})

test('zero is a value and needs an explicitly selected currency', async () => {
  await assert.rejects(data.createProject({ ...project, value: '0' }), /Select a currency/)
  await assert.rejects(data.createProject({ ...project, value: '-1', currencyId }), /non-negative project value/)
  assert.equal(state.calls.length, 0)
  await data.createProject({ ...project, value: '0', currencyId })
  assert.equal(state.calls[0].record.dredz_pm_value, 0)
  assert.equal(state.calls[0].record['transactioncurrencyid@odata.bind'], `/transactioncurrencies(${currencyId})`)
})

test('task requires a project and updates its last activity after a successful create', async () => {
  await assert.rejects(data.createTask({ ...task, projectId: '' }), /Select a project/)
  assert.equal(state.calls.length, 0)
  const before = data.today()
  const result = await data.createTask(task)
  assert.equal(state.calls[0].table, 'dredz_task1s')
  assert.equal(state.calls[0].record['dredz_pm_projectid@odata.bind'], `/dredz_project1s(${projectId})`)
  assert.equal(state.calls[0].record['dredz_pm_owner@odata.bind'], `/systemusers(${personId})`)
  assert.equal(state.calls[0].record['dredz_pm_requestedby@odata.bind'], `/systemusers(${personId})`)
  assert.equal(state.calls[0].record.dredz_pm_status, 707970000)
  assert.equal(state.calls[1].operation, 'update')
  assert.equal(state.calls[1].table, 'dredz_project1s')
  assert.equal(state.calls[1].id, projectId)
  assert.ok([before, data.today()].includes(state.calls[1].record.dredz_pm_lastactivity))
  assert.equal(result.activityError, undefined)
  assert.equal(state.calls.some(call => call.table === 'dredz_activities'), false)
})

test('task edits clear empty fields and update project activity after saving', async () => {
  const result = await data.updateTask('55555555-5555-5555-5555-555555555555', { ...task, ownerId: '', requestedById: '', dueDate: '', estimatedHours: '' })
  assert.equal(state.calls[0].operation, 'update')
  assert.equal(state.calls[0].table, 'dredz_task1s')
  assert.equal(state.calls[0].record['dredz_pm_owner@odata.bind'], null)
  assert.equal(state.calls[0].record['dredz_pm_requestedby@odata.bind'], null)
  assert.equal(state.calls[0].record.dredz_pm_duedate, null)
  assert.equal(state.calls[0].record.dredz_pm_estimatedhours, null)
  assert.equal(state.calls[1].record.dredz_pm_lastactivity, data.today())
  assert.equal(state.calls.some(call => call.table === 'dredz_activities'), false)
  assert.equal(result.projectId, projectId)
})

test('quick task status update writes only status and then updates project activity', async () => {
  const result = await data.updateTaskStatus('55555555-5555-5555-5555-555555555555', projectId, 707970003)
  assert.equal(state.calls[0].operation, 'update')
  assert.equal(state.calls[0].table, 'dredz_task1s')
  assert.deepEqual(state.calls[0].record, { dredz_pm_status: 707970003 })
  assert.equal(state.calls[1].table, 'dredz_project1s')
  assert.equal(state.calls[1].record.dredz_pm_lastactivity, data.today())
  assert.equal(result.activityError, undefined)
  assert.equal(state.calls.some(call => call.table === 'dredz_activities'), false)
})

test('deleting a task updates its project last activity', async () => {
  const taskId = '55555555-5555-5555-5555-555555555555'
  const result = await data.deleteTask(taskId, projectId)
  assert.deepEqual(state.calls.slice(0, 2), [
    { operation: 'delete', table: 'dredz_task1s', id: taskId },
    { operation: 'update', table: 'dredz_project1s', id: projectId, record: { dredz_pm_lastactivity: data.today() } },
  ])
  assert.equal(result.projectId, projectId)
  assert.equal(result.activityError, undefined)
})

test('a failed task create surfaces the exact error and does not update the project', async () => {
  state.createError = new Error("Could not find a property named 'dredz_pm_projectid'")
  await assert.rejects(data.createTask(task), { message: state.createError.message })
  assert.deepEqual(state.calls.map(call => call.operation), ['create'])
})

test('partial success reports the update error; retry does not duplicate the task', async () => {
  state.updateError = new Error('Dataverse update failed')
  const result = await data.createTask(task)
  assert.equal(result.activityError, 'Dataverse update failed')
  state.updateError = null
  await data.updateLastActivity(result.projectId, result.activityDate)
  assert.deepEqual(state.calls.map(call => call.operation), ['create', 'update', 'update'])
})

test('project queries exclude inactive, Completed and Lost records and follow paging', async () => {
  state.pages.push(
    { success: true, data: [{ dredz_project1id: projectId }], skipToken: 'next-page' },
    { success: true, data: [{ dredz_project1id: clientId }] },
  )
  const rows = await data.loadProjects()
  assert.equal(rows.length, 2)
  assert.equal(state.calls[1].options.skipToken, 'next-page')
  assert.equal(state.calls[0].options.filter, 'statecode eq 0 and (dredz_pm_stage eq null or (dredz_pm_stage ne 707970005 and dredz_pm_stage ne 707970006))')
  assert.ok(state.calls[0].options.select.includes('_dredz_pm_owner_value'))
  assert.ok(state.calls[0].options.select.includes('dredz_pm_value_base'))
  state.calls.length = 0
  await data.loadProjects(true)
  assert.equal(state.calls[0].options.filter, 'statecode eq 1')
  assert.deepEqual(state.calls[0].options.orderBy, ['dredz_pm_lastactivity desc', 'dredz_pm_name asc'])
  state.calls.length = 0
  await data.loadTasks(projectId)
  assert.equal(state.calls[0].options.filter, `statecode eq 0 and _dredz_pm_projectid_value eq ${projectId}`)
  assert.ok(state.calls[0].options.select.includes('dredz_pm_status'))
})

test('project search matches names without Polish diacritics', () => {
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'Zarządzanie Łodzią', _dredz_pm_clientid_value: clientId },
    { dredz_project1id: personId, dredz_pm_name: 'Other project' },
  ]
  const filters = { ...projectFilters.emptyProjectFilters(), search: 'zarzadzanie lodzia' }
  const result = projectFilters.filterProjects(rows, filters, { clientNames: [{ id: clientId, name: 'TEST Żółty Klient' }] })
  assert.deepEqual(result.map(row => row.dredz_project1id), [projectId])
})

test('project filters combine stage, type, client, product, and owner', () => {
  const rows = [
    {
      dredz_project1id: projectId, dredz_pm_name: 'TEST matching', dredz_pm_stage: 707970000, dredz_pm_kind: 707970000,
      _dredz_pm_clientid_value: clientId, _dredz_pm_productid_value: currencyId, _dredz_pm_owner_value: personId,
    },
    {
      dredz_project1id: personId, dredz_pm_name: 'TEST different owner', dredz_pm_stage: 707970000, dredz_pm_kind: 707970000,
      _dredz_pm_clientid_value: clientId, _dredz_pm_productid_value: currencyId, _dredz_pm_owner_value: clientId,
    },
  ]
  const filters = {
    ...projectFilters.emptyProjectFilters(),
    stage: '707970000', kind: '707970000', clientId, productId: currencyId, ownerId: personId,
  }
  const result = projectFilters.filterProjects(rows, filters, { clientNames: [] })
  assert.deepEqual(result.map(row => row.dredz_project1id), [projectId])
})

test('country filter uses the project client country and excludes clientless projects', () => {
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST Slovakia', _dredz_pm_clientid_value: clientId },
    { dredz_project1id: personId, dredz_pm_name: 'TEST Greece', _dredz_pm_clientid_value: currencyId },
    { dredz_project1id: currencyId, dredz_pm_name: 'TEST Internal project' },
  ]
  const lookups = {
    clientNames: [],
    clientCountries: [
      { id: clientId, country: 707970000 },
      { id: currencyId, country: 707970001 },
    ],
  }
  const slovakia = projectFilters.filterProjects(
    rows,
    { ...projectFilters.emptyProjectFilters(), country: '707970000' },
    lookups,
  )
  const allCountries = projectFilters.filterProjects(rows, projectFilters.emptyProjectFilters(), lookups)
  assert.deepEqual(slovakia.map(row => row.dredz_project1id), [projectId])
  assert.deepEqual(allCountries.map(row => row.dredz_project1id), [projectId, personId, currencyId])
})

test('insight drill-down filters match opportunity groups, uncategorized products, and closed quarters', () => {
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST lead', dredz_pm_stage: 707970000, _dredz_pm_productid_value: clientId },
    { dredz_project1id: personId, dredz_pm_name: 'TEST opportunity', dredz_pm_stage: 707970001, _dredz_pm_productid_value: currencyId },
    { dredz_project1id: currencyId, dredz_pm_name: 'TEST budget', dredz_pm_stage: 707970002 },
    { dredz_project1id: '55555555-5555-5555-5555-555555555555', dredz_pm_name: 'TEST POC', dredz_pm_stage: 707970003 },
    { dredz_project1id: '66666666-6666-6666-6666-666666666666', dredz_pm_name: 'TEST Lost Q3', dredz_pm_stage: 707970006, dredz_pm_lastactivity: '2026-08-01' },
  ]
  const lookups = { clientNames: [], clientCountries: [], productCategories: [{ id: clientId, category: 707970000 }] }
  const opportunities = projectFilters.filterProjects(rows, { ...projectFilters.emptyProjectFilters(), stageGroup: 'opportunities' }, lookups)
  const uncategorized = projectFilters.filterProjects(rows, { ...projectFilters.emptyProjectFilters(), productCategory: projectFilters.NO_PROJECT_FILTER }, lookups)
  const lostLastQuarter = projectFilters.filterProjects(rows, { ...projectFilters.emptyProjectFilters(), stage: '707970006', closedQuarter: '2026-Q3' }, lookups)
  assert.deepEqual(opportunities.map(row => row.dredz_project1id), [projectId, personId, currencyId])
  assert.deepEqual(uncategorized.map(row => row.dredz_project1id), [personId, currencyId, '55555555-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666'])
  assert.deepEqual(lostLastQuarter.map(row => row.dredz_project1id), ['66666666-6666-6666-6666-666666666666'])
})

test('No client and No owner filters match projects with missing lookups', () => {
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST no client', _dredz_pm_owner_value: personId },
    { dredz_project1id: personId, dredz_pm_name: 'TEST no owner', _dredz_pm_clientid_value: clientId },
  ]
  const noClient = projectFilters.filterProjects(
    rows,
    { ...projectFilters.emptyProjectFilters(), clientId: projectFilters.NO_PROJECT_FILTER },
    { clientNames: [] },
  )
  const noOwner = projectFilters.filterProjects(
    rows,
    { ...projectFilters.emptyProjectFilters(), ownerId: projectFilters.NO_PROJECT_FILTER },
    { clientNames: [] },
  )
  assert.deepEqual(noClient.map(row => row.dredz_project1id), [projectId])
  assert.deepEqual(noOwner.map(row => row.dredz_project1id), [personId])
})

test('My projects includes owned projects and projects with active tasks assigned to the person', () => {
  const rows = [
    { dredz_project1id: projectId, _dredz_pm_owner_value: personId },
    { dredz_project1id: clientId, _dredz_pm_owner_value: clientId },
    { dredz_project1id: currencyId, _dredz_pm_owner_value: clientId },
    { dredz_project1id: '77777777-7777-7777-7777-777777777777', _dredz_pm_owner_value: clientId },
  ]
  const activeTasks = [
    { _dredz_pm_projectid_value: currencyId, _dredz_pm_owner_value: personId },
    { _dredz_pm_projectid_value: clientId, _dredz_pm_owner_value: clientId },
    { _dredz_pm_projectid_value: '77777777-7777-7777-7777-777777777777', _dredz_pm_owner_value: personId, dredz_pm_status: 707970003 },
  ]
  const result = projectFilters.filterMyProjects(rows, personId, activeTasks)
  assert.deepEqual(result.map(row => row.dredz_project1id), [projectId, currencyId])
})

test('my task sections use Monday-to-Sunday weeks and omit completed tasks', () => {
  const rows = [
    { dredz_task1id: 'overdue', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-17' },
    { dredz_task1id: 'today', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-18' },
    { dredz_task1id: 'sunday', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-22' },
    { dredz_task1id: 'next-monday', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-23' },
    { dredz_task1id: 'next-sunday', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-29' },
    { dredz_task1id: 'later', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-30' },
    { dredz_task1id: 'no-date', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId },
    { dredz_task1id: 'done', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-18', dredz_pm_status: 707970003 },
  ]
  const sections = myTasks.groupMyTasks(rows, [{ dredz_project1id: projectId }], personId, new Date('2026-11-18T12:00:00+01:00'))
  assert.deepEqual(sections.overdue.map(row => row.dredz_task1id), ['overdue'])
  assert.deepEqual(sections.thisWeek.map(row => row.dredz_task1id), ['today', 'sunday'])
  assert.deepEqual(sections.nextWeek.map(row => row.dredz_task1id), ['next-monday', 'next-sunday'])
  assert.deepEqual(sections.later.map(row => row.dredz_task1id), ['later'])
  assert.deepEqual(sections.noDueDate.map(row => row.dredz_task1id), ['no-date'])
})

test('days without project activity are calculated by local calendar date', () => {
  const now = new Date('2026-11-20T12:00:00+01:00')
  assert.equal(myTasks.daysSinceActivity('2026-11-05', now), 15)
  assert.equal(myTasks.daysSinceActivity('2026-11-06', now), 14)
  assert.equal(myTasks.daysSinceActivity(undefined, now), undefined)
})

test('incomplete task count includes null statuses and reads every related task', async () => {
  state.pages.push({ success: true, data: [{ dredz_task1id: personId }, { dredz_task1id: clientId }] })
  assert.equal(await data.countIncompleteTasks(projectId), 2)
  assert.equal(state.calls[0].options.filter, `_dredz_pm_projectid_value eq ${projectId} and (dredz_pm_status eq null or dredz_pm_status ne 707970003)`)
})

test('lookups load enabled read-write SystemUsers and match the SDK identity', async () => {
  const azureObjectId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  state.pages.push(
    { success: true, data: [{ dredz_clientid: clientId, dredz_pm_name: 'TEST Client', dredz_pm_country: 707970002, statecode: 0 }] },
    { success: true, data: [{ dredz_productid: projectId, dredz_pm_name: 'TEST Product', dredz_pm_category: 707970001, statecode: 0 }] },
    { success: true, data: [{
      systemuserid: personId,
      fullname: 'TEST User',
      internalemailaddress: 'test@example.com',
      azureactivedirectoryobjectid: azureObjectId,
      isdisabled: false,
      accessmode: 0,
    }] },
    { success: true, data: [
      { systemuserid: personId, fullname: 'TEST User', internalemailaddress: 'test@example.com', azureactivedirectoryobjectid: azureObjectId, isdisabled: false, accessmode: 0 },
      { systemuserid: clientId, fullname: 'TEST Former user', isdisabled: true, accessmode: 0 },
    ] },
    { success: true, data: [{ transactioncurrencyid: currencyId, currencyname: 'Zloty', isocurrencycode: 'PLN', exchangerate: 1, statecode: 0 }] },
  )
  const lookups = await data.loadLookups()
  const clientQuery = state.calls.find(call => call.table === 'dredz_clients')
  const productQuery = state.calls.find(call => call.table === 'dredz_products')
  const userQuery = state.calls.find(call => call.table === 'systemusers')
  const currencyQuery = state.calls.find(call => call.table === 'transactioncurrencies')
  assert.ok(clientQuery.options.select.includes('dredz_pm_country'))
  assert.ok(productQuery.options.select.includes('dredz_pm_category'))
  assert.ok(currencyQuery.options.select.includes('exchangerate'))
  assert.deepEqual(userQuery.options.select, ['systemuserid', 'fullname', 'internalemailaddress', 'azureactivedirectoryobjectid', 'isdisabled', 'accessmode'])
  assert.equal(userQuery.options.filter, 'isdisabled eq false and accessmode eq 0')
  assert.deepEqual(userQuery.options.orderBy, ['fullname asc'])
  assert.deepEqual(lookups.people, [{
    id: personId,
    name: 'TEST User (test@example.com)',
    email: 'test@example.com',
    azureObjectId,
  }])
  assert.equal(lookups.peopleNames.find(user => user.id === clientId)?.name, 'TEST Former user')
  assert.deepEqual(lookups.clientCountries, [{ id: clientId, country: 707970002 }])
  assert.deepEqual(lookups.productCategories, [{ id: projectId, category: 707970001 }])
  assert.equal(lookups.baseCurrencyCode, 'PLN')
  assert.equal(data.findSystemUser(lookups.people, { systemUserId: personId })?.id, personId)
  assert.equal(data.findSystemUser(lookups.people, { objectId: azureObjectId })?.id, personId)
  assert.equal(data.findSystemUser(lookups.people, { userPrincipalName: 'TEST@example.com' })?.id, personId)
})

test('app assignments and app owner match active users by Entra object ID', () => {
  const ownerObject = 'AAAAAAAA-AAAA-AAAA-AAAA-AAAAAAAAAAAA'
  const memberObject = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
  const users = [
    { id: personId, name: 'TEST Owner', azureObjectId: ownerObject.toLowerCase() },
    { id: clientId, name: 'TEST Member', azureObjectId: memberObject.toUpperCase() },
    { id: projectId, name: 'TEST Other', azureObjectId: 'cccccccc-cccc-cccc-cccc-cccccccccccc' },
    { id: currencyId, name: 'TEST Missing object ID' },
  ]
  const members = appMembers.appMemberIds({ value: [
    { properties: { principal: { id: memberObject, type: 'User' } } },
  ] }, ownerObject)
  const result = appMembers.selectAppMembers(users, members)
  assert.equal(result.warning, false)
  assert.deepEqual(result.people.map(user => user.id), [personId, clientId])
})

test('app groups, malformed assignments and incomplete pages fall back to all active users', () => {
  const users = [{ id: personId, name: 'TEST User' }]
  const owner = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  for (const response of [
    { value: [{ properties: { principal: { id: owner, type: 'Group' } } }] },
    { value: [{ properties: { principal: { id: 'invalid', type: 'User' } } }] },
    { value: [], nextLink: 'next-page' },
    {},
  ]) {
    const result = appMembers.selectAppMembers(users, appMembers.appMemberIds(response, owner))
    assert.equal(result.warning, true)
    assert.deepEqual(result.people, users)
  }
})

test('failed membership requests fall back and are cached for the session', async () => {
  state.executeError = new Error('TEST connector failure')
  const [first, second] = await Promise.all([appMembers.loadAppMembers(), appMembers.loadAppMembers()])
  assert.equal(first.warning, true)
  assert.equal(second, first)
  assert.equal(state.calls.filter(call => call.operationName === 'Get-AppRoleAssignment').length, 1)
  assert.equal(state.calls.filter(call => call.operationName === 'Get-App').length, 1)
  assert.equal(appMembers.selectAppMembers([{ id: personId, name: 'TEST User' }], first).people.length, 1)
})

test('task search ignores Polish diacritics', () => {
  const tasks = [
    { dredz_task1id: 'łukasz', dredz_pm_name: 'TEST przygotowanie Łódź' },
    { dredz_task1id: 'other', dredz_pm_name: 'TEST Krakow' },
  ]
  assert.deepEqual(taskFilters.filterTasks(tasks, { search: 'lodz', status: '', priority: '', ownerId: '', requestedById: '', projectId: '', due: '' }).map(task => task.dredz_task1id), ['łukasz'])
  assert.deepEqual(taskFilters.filterTasks(tasks, { search: 'kraków', status: '', priority: '', ownerId: '', requestedById: '', projectId: '', due: '' }).map(task => task.dredz_task1id), ['other'])
})

test('task filters combine search, status, priority, people and project', () => {
  const tasks = [
    { dredz_task1id: 'matching', dredz_pm_name: 'TEST Łączenie', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, _dredz_pm_requestedby_value: clientId, dredz_pm_status: 707970001, dredz_pm_priority: 707970002 },
    { dredz_task1id: 'wrong-status', dredz_pm_name: 'TEST Łączenie', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, _dredz_pm_requestedby_value: clientId, dredz_pm_status: 707970000, dredz_pm_priority: 707970002 },
  ]
  const result = taskFilters.filterTasks(tasks, {
    search: 'laczenie',
    status: '707970001',
    priority: '707970002',
    ownerId: personId,
    requestedById: clientId,
    projectId,
    due: '',
  })
  assert.deepEqual(result.map(task => task.dredz_task1id), ['matching'])
})

test('Kanban task scopes split My tasks, My projects and All projects', () => {
  const myProjectId = projectId
  const contributedProjectId = clientId
  const otherProjectId = currencyId
  const projects = [
    { dredz_project1id: myProjectId, _dredz_pm_owner_value: personId, statecode: 0 },
    { dredz_project1id: contributedProjectId, _dredz_pm_owner_value: clientId, statecode: 0 },
    { dredz_project1id: otherProjectId, _dredz_pm_owner_value: clientId, statecode: 0 },
  ]
  const tasks = [
    { dredz_task1id: 'owned-project-task', _dredz_pm_projectid_value: myProjectId, _dredz_pm_owner_value: clientId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'my-assigned-task', _dredz_pm_projectid_value: contributedProjectId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970001 },
    { dredz_task1id: 'other-project-task', _dredz_pm_projectid_value: otherProjectId, _dredz_pm_owner_value: clientId, dredz_pm_status: 707970002 },
  ]
  assert.deepEqual(taskFilters.filterTasksByKanbanScope(tasks, projects, tasks, 'mineTasks', personId).map(task => task.dredz_task1id), ['my-assigned-task'])
  assert.deepEqual(taskFilters.filterTasksByKanbanScope(tasks, projects, tasks, 'mineProjects', personId).map(task => task.dredz_task1id), ['owned-project-task', 'my-assigned-task'])
  assert.deepEqual(taskFilters.filterTasksByKanbanScope(tasks, projects, tasks, 'allProjects', personId).map(task => task.dredz_task1id), ['owned-project-task', 'my-assigned-task', 'other-project-task'])
})

test('task list and board apply the same scope and filters', () => {
  const rows = [
    { dredz_task1id: 'mine', dredz_pm_name: 'TEST matching', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970001 },
    { dredz_task1id: 'other', dredz_pm_name: 'TEST excluded', _dredz_pm_projectid_value: clientId, _dredz_pm_owner_value: clientId, dredz_pm_status: 707970001 },
    { dredz_task1id: 'done', dredz_pm_name: 'TEST completed', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970003 },
  ]
  const props = {
    projects: [{ dredz_project1id: projectId, dredz_pm_name: 'Project A', _dredz_pm_owner_value: personId }, { dredz_project1id: clientId, dredz_pm_name: 'Project B', _dredz_pm_owner_value: clientId }],
    tasks: rows, tasksError: '', lookups: { people: [], peopleNames: [], clientNames: [], productNames: [] },
    personId, personLoading: false, personError: '', onOpenProject() {}, onOpenTask() {},
    onShowAllProjects() {}, onTaskChanged() {}, onScope() {}, onFilters() {}, disabled: false,
    scope: 'mineTasks', filters: { ...taskFilters.emptyTaskFilters(), status: '707970001' },
  }
  for (const mode of ['list', 'board']) {
    const markup = renderToStaticMarkup(createElement(MyTasksView, { ...props, mode }))
    if (mode === 'list') assert.match(markup, /Tasks by status/)
    else assert.doesNotMatch(markup, /Tasks by status/)
    assert.match(markup, /TEST matching/)
    assert.doesNotMatch(markup, /TEST excluded|TEST completed/)
    const allMarkup = renderToStaticMarkup(createElement(MyTasksView, {
      ...props, mode, scope: 'allProjects', filters: taskFilters.emptyTaskFilters(),
    }))
    assert.match(allMarkup, /TEST matching/)
    assert.match(allMarkup, /TEST excluded/)
    assert.match(allMarkup, /TEST completed/)
  }
})

test('task filters include Unassigned owners', () => {
  const tasks = [
    { dredz_task1id: 'assigned', dredz_pm_name: 'TEST assigned', _dredz_pm_owner_value: personId },
    { dredz_task1id: 'unassigned', dredz_pm_name: 'TEST unassigned' },
  ]
  const result = taskFilters.filterTasks(tasks, {
    search: '', status: '', priority: '', ownerId: taskFilters.NO_OWNER_FILTER,
    requestedById: '', projectId: '', due: '',
  })
  assert.deepEqual(result.map(task => task.dredz_task1id), ['unassigned'])
})

test('project task summary counts statuses, overdue, hours and man-days', () => {
  const now = new Date('2026-11-23T12:00:00+01:00')
  const tasks = [
    { dredz_task1id: 'done', dredz_pm_status: 707970003, dredz_pm_duedate: '2026-11-20', dredz_pm_estimatedhours: 8 },
    { dredz_task1id: 'overdue', dredz_pm_status: 707970001, dredz_pm_duedate: '2026-11-22', dredz_pm_estimatedhours: 4 },
    { dredz_task1id: 'open-no-hours', dredz_pm_status: 707970002, dredz_pm_duedate: '2026-11-24' },
  ]
  assert.deepEqual(projectDetails.summarizeProjectTasks(tasks, now), {
    total: 3,
    done: 1,
    overdue: 1,
    estimatedHours: 12,
    manDays: 1.5,
    percentDone: 33,
    byStatus: { 707970003: 1, 707970001: 1, 707970002: 1 },
  })
})

test('empty project task summary has zero progress and work', () => {
  assert.equal(projectDetails.summarizeProjectTasks([]).percentDone, 0)
  assert.equal(projectDetails.summarizeProjectTasks([]).estimatedHours, 0)
  assert.equal(projectDetails.summarizeProjectTasks([]).manDays, 0)
})

test('pipeline groups projects by open stage and totals values per currency', () => {
  const columns = projectPipeline.groupProjectsByStage([
    { dredz_project1id: projectId, dredz_pm_name: 'TEST lead one', dredz_pm_stage: 707970000, dredz_pm_value: 10, _transactioncurrencyid_value: currencyId },
    { dredz_project1id: personId, dredz_pm_name: 'TEST lead two', dredz_pm_stage: 707970000, dredz_pm_value: 20, _transactioncurrencyid_value: currencyId },
    { dredz_project1id: clientId, dredz_pm_name: 'TEST opportunity', dredz_pm_stage: 707970001, dredz_pm_value: 5, _transactioncurrencyid_value: clientId },
    { dredz_project1id: '77777777-7777-7777-7777-777777777777', dredz_pm_name: 'TEST closed', dredz_pm_stage: 707970005, dredz_pm_value: 100, _transactioncurrencyid_value: currencyId },
  ])
  assert.equal(columns.length, 5)
  assert.deepEqual(columns[0].projects.map(project => project.dredz_project1id), [projectId, personId])
  assert.deepEqual(columns[0].totals, [{ currencyId, value: 30 }])
  assert.deepEqual(columns[1].totals, [{ currencyId: clientId, value: 5 }])
  assert.equal(columns[4].projects.length, 0)
})

test('project insights aggregate base values by stage, country, category, and quarter', () => {
  const activeProjects = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST lead', dredz_pm_stage: 707970000, dredz_pm_value_base: 100, _dredz_pm_clientid_value: clientId, _dredz_pm_productid_value: personId },
    { dredz_project1id: personId, dredz_pm_name: 'TEST opportunity', dredz_pm_stage: 707970001, _dredz_pm_clientid_value: currencyId, _dredz_pm_productid_value: projectId },
    { dredz_project1id: currencyId, dredz_pm_name: 'TEST budget', dredz_pm_stage: 707970002, dredz_pm_value_base: 50 },
  ]
  const closedProjects = [
    { dredz_project1id: '55555555-5555-5555-5555-555555555555', dredz_pm_name: 'TEST completed', dredz_pm_stage: 707970005, dredz_pm_value_base: 25, dredz_pm_lastactivity: '2026-11-01' },
    { dredz_project1id: '66666666-6666-6666-6666-666666666666', dredz_pm_name: 'TEST lost', dredz_pm_stage: 707970006, dredz_pm_value_base: 10, dredz_pm_lastactivity: '2026-08-01' },
    { dredz_project1id: '77777777-7777-7777-7777-777777777777', dredz_pm_name: 'TEST older', dredz_pm_stage: 707970005, dredz_pm_value_base: 40, dredz_pm_lastactivity: '2026-05-01' },
  ]
  const lookups = {
    clientCountries: [{ id: clientId, country: 707970000 }, { id: currencyId, country: 707970001 }],
    productCategories: [{ id: personId, category: 707970000 }, { id: projectId, category: 707970002 }],
  }
  const insights = projectInsights.aggregateProjectInsights(activeProjects, closedProjects, lookups, new Date('2026-11-27T12:00:00'))
  assert.deepEqual(insights.stages.slice(0, 3).map(stage => [stage.count, stage.valueBase, stage.missingValueCount]), [
    [1, 100, 0], [1, 0, 1], [1, 50, 0],
  ])
  assert.deepEqual([insights.opportunities.count, insights.opportunities.valueBase, insights.opportunities.missingValueCount], [3, 150, 1])
  assert.deepEqual(insights.countries.map(group => [group.label, group.count]), [['Greece', 1], ['Internal (no client)', 1], ['Slovakia', 1]])
  assert.deepEqual(insights.productCategories.map(group => [group.label, group.count]), [['Fabric', 1], ['Power Apps', 1], ['Uncategorized', 1]])
  assert.deepEqual(insights.closedQuarters.map(quarter => [quarter.key, quarter.completed.count, quarter.lost.count]), [
    ['2026-Q4', 1, 0], ['2026-Q3', 0, 1],
  ])
})

test('closed quarter uses latest matching stage transition, with last activity only as fallback', () => {
  const completed = { dredz_project1id: projectId, dredz_pm_name: 'TEST completed', dredz_pm_stage: dataverse.choices.completed, dredz_pm_lastactivity: '2026-11-01' }
  const fallback = { dredz_project1id: clientId, dredz_pm_name: 'TEST lost', dredz_pm_stage: dataverse.choices.lost, dredz_pm_lastactivity: '2026-10-01' }
  const activities = [
    { _dredz_pm_projectid_value: projectId, dredz_pm_kind: dataverse.activityKindValue(dataverse.activityKindNames.stageChange), dredz_pm_name: 'Stage: Lead → Completed', dredz_pm_date: '2026-04-01' },
    { _dredz_pm_projectid_value: projectId, dredz_pm_kind: dataverse.activityKindValue(dataverse.activityKindNames.stageChange), dredz_pm_name: 'Stage: In progress → Completed', dredz_pm_date: '2026-08-01' },
    { _dredz_pm_projectid_value: projectId, dredz_pm_kind: dataverse.activityKindValue(dataverse.activityKindNames.stageChange), dredz_pm_name: 'Stage: Completed → Lost', dredz_pm_date: '2026-11-01' },
    { _dredz_pm_projectid_value: projectId, dredz_pm_kind: dataverse.activityKindValue(dataverse.activityKindNames.update), dredz_pm_name: 'Stage: Lost → Completed', dredz_pm_date: '2026-12-01' },
    { _dredz_pm_projectid_value: clientId, dredz_pm_kind: dataverse.activityKindValue(dataverse.activityKindNames.stageChange), dredz_pm_name: 'Stage: Lead → Lost' },
  ]
  const stageDates = projectTimeline.closedProjectStageDates([completed, fallback], activities)
  assert.equal(stageDates.get(projectId), '2026-08-01')
  assert.equal(stageDates.has(clientId), false)
  const lookups = { clientNames: [], clientCountries: [], productCategories: [] }
  const insights = projectInsights.aggregateProjectInsights([], [completed, fallback], lookups, new Date('2026-11-27T12:00:00'), stageDates)
  assert.deepEqual(insights.closedQuarters.map(quarter => [quarter.key, quarter.completed.count, quarter.lost.count]), [
    ['2026-Q4', 0, 1], ['2026-Q3', 1, 0],
  ])
  const q3 = projectFilters.filterProjects([completed, fallback], { ...projectFilters.emptyProjectFilters(), stage: String(dataverse.choices.completed), closedQuarter: '2026-Q3' }, lookups, stageDates)
  const q4 = projectFilters.filterProjects([completed, fallback], { ...projectFilters.emptyProjectFilters(), stage: String(dataverse.choices.lost), closedQuarter: '2026-Q4' }, lookups, stageDates)
  assert.deepEqual(q3.map(row => row.dredz_project1id), [projectId])
  assert.deepEqual(q4.map(row => row.dredz_project1id), [clientId])
})

test('country insight groups and drill-down distinguish missing clients from clients without country', () => {
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST internal' },
    { dredz_project1id: personId, dredz_pm_name: 'TEST client missing country', _dredz_pm_clientid_value: clientId },
    { dredz_project1id: currencyId, dredz_pm_name: 'TEST client with country', _dredz_pm_clientid_value: currencyId },
  ]
  const lookups = { clientNames: [], clientCountries: [{ id: clientId }, { id: currencyId, country: 707970000 }], productCategories: [] }
  const groups = projectInsights.aggregateProjectInsights(rows, [], lookups).countries
  for (const [label, expectedId] of [['Internal (no client)', projectId], ['Client without country', personId], ['Slovakia', currencyId]]) {
    const group = groups.find(item => item.label === label)
    assert.equal(group.count, 1)
    const filters = { ...projectFilters.emptyProjectFilters(), ...projectInsights.projectInsightFilterForGroup('country', group.key) }
    assert.deepEqual(projectFilters.filterProjects(rows, filters, lookups).map(row => row.dredz_project1id), [expectedId])
  }
  const previousFilter = { ...projectFilters.emptyProjectFilters(), country: projectFilters.NO_PROJECT_FILTER }
  assert.deepEqual(projectFilters.filterProjects(rows, previousFilter, lookups).map(row => row.dredz_project1id), [projectId, personId])
})

test('insights label active breakdowns and use singular project counts', () => {
  const markup = renderToStaticMarkup(createElement(InsightsView, {
    activeProjects: [{ dredz_project1id: projectId, dredz_pm_name: 'TEST project' }],
    lookups: { clientCountries: [], productCategories: [] }, revision: 0,
    onOpenStage() {}, onOpenOpportunities() {}, onOpenClosed() {}, onOpenCountry() {}, onOpenProductCategory() {},
  }))
  assert.match(markup, /Active projects by country and category/)
  assert.match(markup, /All active projects, grouped by client country and product category/)
  assert.match(markup, /1 project ·/)
  assert.doesNotMatch(markup, /1 projects/)
  assert.match(markup, /last activity date is used/)
})

test('task due filters use Monday-to-Sunday week boundaries', () => {
  const now = new Date('2026-11-23T12:00:00+01:00')
  const tasks = [
    { dredz_task1id: 'overdue', dredz_pm_name: 'TEST overdue', dredz_pm_duedate: '2026-11-22', dredz_pm_status: 707970000 },
    { dredz_task1id: 'this-week-start', dredz_pm_name: 'TEST this week start', dredz_pm_duedate: '2026-11-23', dredz_pm_status: 707970000 },
    { dredz_task1id: 'this-week-end', dredz_pm_name: 'TEST this week end', dredz_pm_duedate: '2026-11-29', dredz_pm_status: 707970000 },
    { dredz_task1id: 'next-week-start', dredz_pm_name: 'TEST next week start', dredz_pm_duedate: '2026-11-30', dredz_pm_status: 707970000 },
    { dredz_task1id: 'next-week-end', dredz_pm_name: 'TEST next week end', dredz_pm_duedate: '2026-12-06', dredz_pm_status: 707970000 },
    { dredz_task1id: 'no-due', dredz_pm_name: 'TEST no due' },
  ]
  const base = { search: '', status: '', priority: '', ownerId: '', requestedById: '', projectId: '' }
  assert.deepEqual(taskFilters.filterTasks(tasks, { ...base, due: 'overdue' }, now).map(task => task.dredz_task1id), ['overdue'])
  assert.deepEqual(taskFilters.filterTasks(tasks, { ...base, due: 'thisWeek' }, now).map(task => task.dredz_task1id), ['this-week-start', 'this-week-end'])
  assert.deepEqual(taskFilters.filterTasks(tasks, { ...base, due: 'nextWeek' }, now).map(task => task.dredz_task1id), ['next-week-start', 'next-week-end'])
  assert.deepEqual(taskFilters.filterTasks(tasks, { ...base, due: 'noDueDate' }, now).map(task => task.dredz_task1id), ['no-due'])
})

test('dashboard task counts match open-task filters at week boundaries', () => {
  const now = new Date('2026-11-25T12:00:00+01:00')
  const rows = [
    { dredz_task1id: 'overdue-last-week', dredz_pm_name: 'TEST overdue', dredz_pm_duedate: '2026-11-22', dredz_pm_status: 707970000 },
    { dredz_task1id: 'overdue-this-week', dredz_pm_name: 'TEST overdue this week', dredz_pm_duedate: '2026-11-23', dredz_pm_status: 707970001 },
    { dredz_task1id: 'sunday', dredz_pm_name: 'TEST Sunday', dredz_pm_duedate: '2026-11-29', dredz_pm_status: 707970002 },
    { dredz_task1id: 'next-week', dredz_pm_name: 'TEST next week', dredz_pm_duedate: '2026-11-30', dredz_pm_status: 707970000 },
    { dredz_task1id: 'done', dredz_pm_name: 'TEST done', dredz_pm_duedate: '2026-11-25', dredz_pm_status: 707970003 },
    { dredz_task1id: 'no-status', dredz_pm_name: 'TEST no status', dredz_pm_duedate: '2026-11-25' },
  ]
  const counts = dashboard.dashboardTaskCounts(rows, now)
  assert.deepEqual(counts, { overdue: 2, thisWeek: 3 })
  for (const [due, count] of [['overdue', counts.overdue], ['thisWeek', counts.thisWeek]]) {
    const filters = { ...taskFilters.emptyTaskFilters(), status: taskFilters.OPEN_TASKS_FILTER, due }
    assert.equal(taskFilters.filterTasks(rows, filters, now).length, count)
  }
})

test('dashboard project counts match attention filters and inactivity threshold', () => {
  const now = new Date('2026-11-25T12:00:00+01:00')
  const rows = [
    { dredz_project1id: projectId, dredz_pm_name: 'TEST old', dredz_pm_lastactivity: '2026-11-10' },
    { dredz_project1id: clientId, dredz_pm_name: 'TEST threshold', dredz_pm_lastactivity: '2026-11-11' },
    { dredz_project1id: currencyId, dredz_pm_name: 'TEST missing date' },
  ]
  const escalations = new Set([clientId, 'not-in-scope'])
  assert.deepEqual(dashboard.dashboardProjectCounts(rows, escalations, now), { inactive: 2, escalations: 1 })
  assert.deepEqual(projectFilters.filterProjectsByAttention(rows, 'inactive', escalations, now).map(row => row.dredz_project1id), [currencyId, projectId])
  assert.deepEqual(projectFilters.filterProjectsByAttention(rows, 'escalation', escalations, now).map(row => row.dredz_project1id), [clientId])
})

test('dashboard renders four attention tiles and at most five project progress rows', () => {
  const projects = Array.from({ length: 6 }, (_, index) => ({
    dredz_project1id: `project-${index}`, dredz_pm_name: `TEST progress ${index}`,
    dredz_pm_lastactivity: '2099-01-01',
  }))
  const markup = renderToStaticMarkup(createElement(Dashboard, {
    projects, projectsLoading: false, tasks: [], tasksError: '', lookups: { people: [], peopleNames: [] },
    scope: 'all', onScope() {}, personId: '', personLoading: false, personError: '',
    onOpenProject() {}, onOpenTask() {}, onOpenTaskDue() {}, onOpenProjectAttention() {}, onAddUpdate() {},
    escalationProjectIds: new Set(), escalationsReady: true,
  }))
  assert.equal((markup.match(/class="card stat-card stat-card-button"/g) ?? []).length, 4)
  for (const label of ['Overdue', 'Due this week', 'Projects without activity', 'Escalations']) assert.match(markup, new RegExp(label))
  assert.match(markup, /TEST progress 4/)
  assert.doesNotMatch(markup, /TEST progress 5|Project board|Team on my projects/)
})

test('personal views show the identity error without allowing a change of signed-in person', () => {
  const identityError = 'Could not identify the signed-in user.'
  const shared = {
    projects: [], tasks: [], tasksError: '', lookups: { people: [{ id: personId, name: 'TEST User' }], peopleNames: [{ id: personId, name: 'TEST User' }], clientNames: [], productNames: [] },
    personId: '', personLoading: false, personError: identityError,
    onOpenProject() {}, onOpenTask() {}, onTaskChanged() {},
  }
  const views = [
    createElement(Dashboard, { ...shared, projectsLoading: false, scope: 'mine', onScope() {}, onOpenTaskDue() {}, onOpenProjectAttention() {}, onAddUpdate() {}, escalationProjectIds: new Set(), escalationsReady: true }),
    createElement(MyTasksView, { ...shared, mode: 'list', scope: 'mineTasks', onScope() {}, filters: taskFilters.emptyTaskFilters(), onFilters() {}, onShowAllProjects() {}, disabled: false }),
    createElement(OneOnOneView, shared),
  ]
  for (const view of views) {
    const markup = renderToStaticMarkup(view)
    assert.match(markup, /Could not identify the signed-in user/)
    assert.doesNotMatch(markup, /Who are you|Use this person|Change person/)
  }
  const signedInTasks = renderToStaticMarkup(createElement(MyTasksView, {
    ...shared, personId, personError: '', mode: 'list', scope: 'mineTasks', onScope() {},
    filters: taskFilters.emptyTaskFilters(), onFilters() {}, onShowAllProjects() {}, disabled: false,
  }))
  assert.match(signedInTasks, /Tasks for <strong>TEST User/)
  assert.doesNotMatch(signedInTasks, /Change person|Use this person/)
})

test('one-on-one tasks separates both delegation directions and ignores inactive projects', () => {
  const meetingUserId = '77777777-7777-7777-7777-777777777777'
  const activeProjects = [
    { dredz_project1id: projectId, dredz_pm_kind: 707970001, statecode: 0 },
    { dredz_project1id: clientId, dredz_pm_kind: 707970000, statecode: 0 },
  ]
  const tasks = [
    { dredz_task1id: 'mine', dredz_pm_name: 'TEST delegated', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'client-task', dredz_pm_name: 'TEST client delegation', _dredz_pm_projectid_value: clientId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'theirs', dredz_pm_name: 'TEST received', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: meetingUserId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970001 },
    { dredz_task1id: 'inactive-project', dredz_pm_name: 'TEST ignored', _dredz_pm_projectid_value: 'inactive-project', _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
  ]
  const result = delegation.buildOneOnOneTasks(tasks, activeProjects, personId, meetingUserId, false)
  assert.deepEqual(result.delegatedByMe.map(task => task.dredz_task1id), ['client-task', 'mine'])
  assert.deepEqual(result.delegatedToMe.map(task => task.dredz_task1id), ['theirs'])
})

test('one-on-one excludes self-assigned tasks and tasks missing a requester or owner', () => {
  const meetingUserId = '77777777-7777-7777-7777-777777777777'
  const tasks = [
    { dredz_task1id: 'valid', dredz_pm_name: 'TEST valid', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'self', dredz_pm_name: 'TEST self-assigned', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'no-requester', dredz_pm_name: 'TEST no requester', _dredz_pm_projectid_value: projectId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'no-owner', dredz_pm_name: 'TEST no owner', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, dredz_pm_status: 707970000 },
  ]
  const projects = [{ dredz_project1id: projectId, statecode: 0 }]
  const meeting = delegation.buildOneOnOneTasks(tasks, projects, personId, meetingUserId, false)
  assert.deepEqual(meeting.delegatedByMe.map(task => task.dredz_task1id), ['valid'])
  assert.deepEqual(meeting.delegatedToMe, [])
  const overview = delegation.buildOneOnOneTasks(tasks, projects, personId, '', false)
  assert.deepEqual(overview.meetingPeople, [{ personId: meetingUserId, openCount: 1, overdueCount: 0 }])
})

test('one-on-one includes only Done tasks modified in the last configured 14 days', () => {
  const meetingUserId = '77777777-7777-7777-7777-777777777777'
  const now = new Date('2026-11-20T12:00:00.000Z')
  const tasks = [
    { dredz_task1id: 'inside-window', dredz_pm_name: 'TEST recent', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970003, modifiedon: '2026-11-06T12:00:00.000Z' },
    { dredz_task1id: 'outside-window', dredz_pm_name: 'TEST old', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970003, modifiedon: '2026-11-05T11:59:59.999Z' },
    { dredz_task1id: 'not-done', dredz_pm_name: 'TEST open', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970001, modifiedon: '2026-11-01T12:00:00.000Z' },
  ]
  const hidden = delegation.buildOneOnOneTasks(tasks, [{ dredz_project1id: projectId, statecode: 0 }], personId, meetingUserId, false, now)
  assert.deepEqual(hidden.delegatedByMe.map(task => task.dredz_task1id), ['not-done'])
  const shown = delegation.buildOneOnOneTasks(tasks, [{ dredz_project1id: projectId, statecode: 0 }], personId, meetingUserId, true, now)
  assert.deepEqual(shown.delegatedByMe.map(task => task.dredz_task1id), ['not-done', 'inside-window'])
})

test('one-on-one sorts by due date with undated tasks last', () => {
  const meetingUserId = '77777777-7777-7777-7777-777777777777'
  const tasks = [
    { dredz_task1id: 'no-date', dredz_pm_name: 'TEST no date', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'upcoming', dredz_pm_name: 'TEST upcoming', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_duedate: '2026-11-23', dredz_pm_status: 707970000 },
    { dredz_task1id: 'overdue', dredz_pm_name: 'TEST overdue', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: meetingUserId, dredz_pm_duedate: '2026-11-19', dredz_pm_status: 707970000 },
  ]
  const projects = [{ dredz_project1id: projectId, statecode: 0 }]
  const meeting = delegation.buildOneOnOneTasks(tasks, projects, personId, meetingUserId, false)
  assert.deepEqual(meeting.delegatedByMe.map(task => task.dredz_task1id), ['overdue', 'upcoming', 'no-date'])
})

test('one-on-one summarizes open and overdue tasks in both delegation directions', () => {
  const otherPersonId = '77777777-7777-7777-7777-777777777777'
  const secondPersonId = '88888888-8888-8888-8888-888888888888'
  const now = new Date('2026-11-20T12:00:00.000Z')
  const tasks = [
    { dredz_task1id: 'delegated-out-overdue', dredz_pm_name: 'TEST overdue out', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: otherPersonId, dredz_pm_duedate: '2026-11-19', dredz_pm_status: 707970000 },
    { dredz_task1id: 'delegated-out-open', dredz_pm_name: 'TEST open out', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: otherPersonId, dredz_pm_duedate: '2026-11-21', dredz_pm_status: 707970001 },
    { dredz_task1id: 'delegated-in-overdue', dredz_pm_name: 'TEST overdue in', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: otherPersonId, _dredz_pm_owner_value: personId, dredz_pm_duedate: '2026-11-18', dredz_pm_status: 707970002 },
    { dredz_task1id: 'delegated-in-second-person', dredz_pm_name: 'TEST open second person', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: secondPersonId, _dredz_pm_owner_value: personId, dredz_pm_status: 707970000 },
    { dredz_task1id: 'completed', dredz_pm_name: 'TEST completed', _dredz_pm_projectid_value: projectId, _dredz_pm_requestedby_value: personId, _dredz_pm_owner_value: otherPersonId, dredz_pm_status: 707970003 },
  ]
  const overview = delegation.buildOneOnOneTasks(tasks, [{ dredz_project1id: projectId, statecode: 0 }], personId, '', false, now)
  assert.deepEqual(overview.meetingPeople, [
    { personId: otherPersonId, openCount: 3, overdueCount: 2 },
    { personId: secondPersonId, openCount: 1, overdueCount: 0 },
  ])
})

test('team project finder requires an active internal project with the configured name', () => {
  const projects = [
    { dredz_project1id: 'external', dredz_pm_name: 'Team matters', dredz_pm_kind: 707970000, statecode: 0 },
    { dredz_project1id: 'inactive', dredz_pm_name: 'Team matters', dredz_pm_kind: 707970001, statecode: 1 },
    { dredz_project1id: projectId, dredz_pm_name: ' team matters ', dredz_pm_kind: 707970001, statecode: 0 },
  ]
  assert.equal(delegation.findTeamProject(projects)?.dredz_project1id, projectId)
  assert.equal(delegation.findTeamProject(projects.slice(0, 2)), undefined)
})

test('dictionary creation writes client details and product category', async () => {
  await dictionaries.createDictionary('client', {
    name: 'TEST Klient', country: 707970002, industry: 707970001, contact: 'TEST Kontakt',
  })
  await dictionaries.createDictionary('product', { name: 'TEST Produkt', category: 707970000 })
  assert.equal(state.calls[1].table, 'dredz_clients')
  assert.deepEqual(state.calls[1].record, {
    statecode: 0,
    dredz_pm_name: 'TEST Klient',
    dredz_pm_country: 707970002,
    dredz_pm_industry: 707970001,
    dredz_pm_contact: 'TEST Kontakt',
  })
  assert.equal(state.calls[3].table, 'dredz_products')
  assert.deepEqual(state.calls[3].record, {
    statecode: 0,
    dredz_pm_name: 'TEST Produkt',
    dredz_pm_category: 707970000,
  })
})

test('catalog project lookup filters clients and products and includes active and archived pages', async () => {
  for (const [kind, field] of [['client', '_dredz_pm_clientid_value'], ['product', '_dredz_pm_productid_value']]) {
    state.calls.length = 0
    state.pages.push(
      { success: true, data: [{ dredz_project1id: projectId, statecode: 0 }], skipToken: 'next-page' },
      { success: true, data: [{ dredz_project1id: currencyId, statecode: 1 }] },
    )
    const projects = await dictionaries.loadDictionaryProjects(kind, clientId)
    assert.deepEqual(projects.map(project => project.statecode), [0, 1])
    assert.equal(state.calls[0].table, 'dredz_project1s')
    assert.equal(state.calls[0].options.filter, `${field} eq ${clientId} and (statecode eq 0 or statecode eq 1)`)
    assert.equal(state.calls[1].options.skipToken, 'next-page')
  }
})

test('catalog project lookup rejects invalid IDs and surfaces connector failures', async () => {
  await assert.rejects(dictionaries.loadDictionaryProjects('client', 'invalid'), /record ID is invalid/)
  assert.equal(state.calls.length, 0)
  state.pages.push({ success: false, error: new Error('TEST project lookup failed') })
  await assert.rejects(dictionaries.loadDictionaryProjects('product', clientId), /TEST project lookup failed/)
})

test('dictionary creation blocks active names ignoring case and surrounding spaces', async () => {
  state.pages.push({ success: true, data: [{ dredz_clientid: clientId, dredz_pm_name: ' Acme ', statecode: 0 }] })
  await assert.rejects(dictionaries.createDictionary('client', { name: 'acme' }), /already exists/)
  assert.equal(state.calls.length, 1)
  assert.equal(state.calls[0].options.filter, 'statecode eq 0')
})

test('dictionaries can be hidden and restored without deletion', async () => {
  await dictionaries.hideDictionary('product', clientId)
  assert.deepEqual(state.calls[0], {
    operation: 'update',
    table: 'dredz_products',
    id: clientId,
    record: { statecode: 1, statuscode: 2 },
  })
  await dictionaries.restoreDictionary('product', clientId)
  assert.deepEqual(state.calls[1], {
    operation: 'update',
    table: 'dredz_products',
    id: clientId,
    record: { statecode: 0, statuscode: 1 },
  })
})

test('task templates load active rows in category and order sequence', async () => {
  state.pages.push({ success: true, data: [
    { dredz_tasktemplateid: 'later', dredz_pm_name: 'TEST Later', dredz_pm_category: 707970000, dredz_pm_order: 2, statecode: 0 },
    { dredz_tasktemplateid: 'first', dredz_pm_name: 'TEST First', dredz_pm_category: 707970000, dredz_pm_order: 1, statecode: 0 },
  ] })
  const rows = await taskTemplates.loadTaskTemplates()
  assert.deepEqual(rows.map(row => row.id), ['first', 'later'])
  assert.equal(state.calls[0].table, 'dredz_tasktemplates')
  assert.equal(state.calls[0].options.filter, 'statecode eq 0')
  assert.deepEqual(state.calls[0].options.orderBy, ['dredz_pm_category asc', 'dredz_pm_order asc', 'dredz_pm_name asc'])
})

test('task templates can be added, edited, hidden, and restored', async () => {
  const created = await taskTemplates.createTaskTemplate({
    name: ' TEST Template ', category: 707970000, order: 2, estimatedHours: 1.5,
  })
  assert.equal(created.id, '66666666-6666-6666-6666-666666666666')
  assert.deepEqual(state.calls[0].record, {
    statecode: 0, dredz_pm_name: 'TEST Template', dredz_pm_category: 707970000,
    dredz_pm_order: 2, dredz_pm_estimatedhours: 1.5,
  })
  const updated = await taskTemplates.updateTaskTemplate(created.id, { name: 'TEST Updated' })
  assert.equal(updated.name, 'TEST Updated')
  assert.equal(state.calls[1].record.dredz_pm_category, null)
  assert.equal(state.calls[1].record.dredz_pm_order, null)
  assert.equal(state.calls[1].record.dredz_pm_estimatedhours, null)
  await taskTemplates.hideTaskTemplate(created.id)
  await taskTemplates.restoreTaskTemplate(created.id)
  assert.deepEqual(state.calls[2].record, { statecode: 1, statuscode: 2 })
  assert.deepEqual(state.calls[3].record, { statecode: 0, statuscode: 1 })
})

test('task templates match product categories by label even when choice values differ', () => {
  const templates = [
    { name: 'TEST Matching', category: 17 },
    { name: 'TEST Other', category: 18 },
    { name: 'TEST Uncategorized' },
  ]
  const matches = taskTemplates.matchTaskTemplatesByCategory(
    templates,
    7,
    { 7: 'Power Apps' },
    { 17: 'Power Apps', 18: 'Power BI' },
  )
  assert.deepEqual(matches.map(template => template.name), ['TEST Matching'])
})

test('template task generation leaves dates empty and skips matching names', async () => {
  const templates = [
    { id: 'existing', name: ' TEST Existing ', category: 707970000, statecode: 0 },
    { id: 'new', name: 'TEST New task', category: 707970000, order: 1, estimatedHours: 2.5, statecode: 0 },
    { id: 'duplicate', name: 'test new TASK ', category: 707970000, order: 2, statecode: 0 },
  ]
  const summary = await taskTemplates.createTasksFromTemplates(
    projectId,
    personId,
    templates,
    [{ dredz_pm_name: 'TEST Existing' }],
  )
  assert.deepEqual(summary, { created: 1, skipped: 2, errors: [] })
  assert.equal(state.calls[0].table, 'dredz_task1s')
  assert.equal(state.calls[0].record.dredz_pm_name, 'TEST New task')
  assert.equal(state.calls[0].record['dredz_pm_projectid@odata.bind'], `/dredz_project1s(${projectId})`)
  assert.equal(state.calls[0].record['dredz_pm_owner@odata.bind'], `/systemusers(${personId})`)
  assert.equal(state.calls[0].record.dredz_pm_status, 707970000)
  assert.equal(state.calls[0].record.dredz_pm_estimatedhours, 2.5)
  assert.equal('dredz_pm_duedate' in state.calls[0].record, false)
  assert.equal(state.calls[1].table, 'dredz_project1s')
  assert.equal(state.calls[1].record.dredz_pm_lastactivity, data.today())
})

test('idea filters combine generated status, owner, and numeric effort range', () => {
  const rows = [
    { dredz_ideaid: 'match', dredz_pm_name: 'TEST Match', dredz_pm_stage: 707970001, _dredz_pm_owner_value: personId, dredz_pm_effort: 4 },
    { dredz_ideaid: 'low', dredz_pm_name: 'TEST Low', dredz_pm_stage: 707970001, _dredz_pm_owner_value: personId, dredz_pm_effort: 1 },
    { dredz_ideaid: 'other-owner', dredz_pm_name: 'TEST Other owner', dredz_pm_stage: 707970001, _dredz_pm_owner_value: clientId, dredz_pm_effort: 4 },
    { dredz_ideaid: 'unassigned', dredz_pm_name: 'TEST Unassigned', dredz_pm_stage: 707970001, dredz_pm_effort: 4 },
    { dredz_ideaid: 'other-stage', dredz_pm_name: 'TEST Other stage', dredz_pm_stage: 707970000, _dredz_pm_owner_value: personId, dredz_pm_effort: 4 },
  ]
  const matching = ideas.filterIdeas(rows, {
    stage: '707970001', ownerId: personId, effortMin: '2', effortMax: '5',
  })
  assert.deepEqual(matching.map(idea => idea.dredz_ideaid), ['match'])
  const unassigned = ideas.filterIdeas(rows, {
    stage: '', ownerId: ideas.unassignedIdeaOwner, effortMin: '', effortMax: '',
  })
  assert.deepEqual(unassigned.map(idea => idea.dredz_ideaid), ['unassigned'])
})

test('ideas can be created, converted, and connected from the project side', async () => {
  const idea = await ideas.createIdea({
    name: ' TEST Idea ', description: ' TEST description ', stage: dataverse.firstIdeaStageValue(), ownerId: personId,
  })
  assert.equal(idea.dredz_ideaid, '66666666-6666-6666-6666-666666666666')
  assert.deepEqual(state.calls[0].record, {
    dredz_pm_name: 'TEST Idea',
    dredz_pm_stage: dataverse.firstIdeaStageValue(),
    statecode: 0,
    dredz_pm_description: 'TEST description',
    'dredz_pm_owner@odata.bind': `/systemusers(${personId})`,
  })
  await data.createProject(project, idea.dredz_ideaid)
  assert.equal(state.calls[1].record['dredz_pm_ideaid@odata.bind'], `/dredz_ideas(${idea.dredz_ideaid})`)
  await ideas.updateIdeaStage(idea.dredz_ideaid, dataverse.ideaStageValue('Converted'))
  assert.deepEqual(state.calls[2].record, { dredz_pm_stage: dataverse.ideaStageValue('Converted') })
})

test('ideas find linked projects using the project source-idea lookup', async () => {
  state.pages.push({ success: true, data: [{ dredz_project1id: projectId, _dredz_pm_ideaid_value: clientId }] })
  const rows = await ideas.loadIdeaProjects([clientId])
  assert.equal(rows[0]._dredz_pm_ideaid_value, clientId)
  assert.equal(state.calls[0].table, 'dredz_project1s')
  assert.equal(state.calls[0].options.filter, `(_dredz_pm_ideaid_value eq ${clientId})`)
})

test('idea notes bind to the idea while project timeline entries bind to the project', async () => {
  const note = {
    name: 'TEST idea note',
    kind: dataverse.activityKindValue('Update'),
    date: '2026-11-27',
    summary: '',
    file: { name: 'idea.png', arrayBuffer: async () => new ArrayBuffer(0) },
  }
  await data.createIdeaActivity(clientId, note)
  assert.equal(state.calls[0].table, 'dredz_activities')
  assert.equal(state.calls[0].record['dredz_pm_ideaid@odata.bind'], `/dredz_ideas(${clientId})`)
  assert.equal('dredz_pm_projectid@odata.bind' in state.calls[0].record, false)
  assert.equal(state.calls[1].table, 'dredz_activities')
  assert.equal(state.calls[1].operation, 'upload')

  state.calls.length = 0
  await data.createProjectActivity(projectId, { ...note, file: undefined })
  assert.equal(state.calls[0].record['dredz_pm_projectid@odata.bind'], `/dredz_project1s(${projectId})`)
  assert.equal('dredz_pm_ideaid@odata.bind' in state.calls[0].record, false)
})

test('idea details update only the requested field and clear nullable fields', async () => {
  const values = { name: 'TEST updated idea', description: '', stage: dataverse.firstIdeaStageValue(), ownerId: '', productId: '', effort: '' }
  await ideas.updateIdeaField(clientId, 'name', values)
  assert.deepEqual(state.calls[0].record, { dredz_pm_name: 'TEST updated idea' })

  await ideas.updateIdeaField(clientId, 'effort', values)
  assert.deepEqual(state.calls[1].record, { dredz_pm_effort: null })
  await ideas.updateIdeaField(clientId, 'ownerId', values)
  assert.deepEqual(state.calls[2].record, { 'dredz_pm_owner@odata.bind': null })
})

test('idea activity file counts are grouped by idea lookup', async () => {
  state.pages.push({ success: true, data: [
    { _dredz_pm_ideaid_value: clientId, dredz_pm_attachments_name: 'one.png' },
    { _dredz_pm_ideaid_value: clientId, dredz_pm_attachments_name: 'two.pdf' },
    { _dredz_pm_ideaid_value: projectId, dredz_pm_attachments_name: 'project.txt' },
  ] })
  const counts = await data.loadIdeaActivityFileCounts([clientId])
  assert.equal(counts.get(clientId), 2)
  assert.match(state.calls[0].options.filter, /_dredz_pm_ideaid_value/)
})


test('agent plan validation accepts allowed choices and earlier action references', () => {
  const valid = validatePlan([
    { type: 'createProject', params: { name: 'Project', kind: 707970001, ownerId: personId }, preview: [] },
    { type: 'updateProject', params: { projectId: '$0', name: 'Renamed project' }, preview: [] },
  ])
  assert.deepEqual(valid, [])
})

test('agent plan validation enforces the total action limit', () => {
  const action = { type: 'updateProject', params: { projectId } }
  assert.deepEqual(validatePlan(Array.from({ length: 10 }, () => action)), [])
  assert.deepEqual(validatePlan(Array.from({ length: 11 }, () => action)), [
    'This plan has 11 actions; the assistant can perform at most 10 at once. Please split the request.',
  ])
})

test('agent plan validation enforces independent per-type creation limits', () => {
  const cases = [
    ['createProject', { name: 'Project', kind: 707970001, ownerId: personId }, 3, 'creates 4 projects', 'create'],
    ['convertIdeaToProject', { ideaId: clientId, name: 'Project', kind: 707970001, ownerId: personId }, 3, 'converts 4 ideas to projects', 'convert'],
    ['createTask', { projectId, name: 'Task' }, 10, 'creates 11 tasks', 'create'],
    ['createClient', { name: 'Client' }, 3, 'creates 4 clients', 'create'],
    ['createProduct', { name: 'Product' }, 3, 'creates 4 products', 'create'],
    ['createTaskTemplate', { name: 'Template' }, 3, 'creates 4 task templates', 'create'],
  ]
  for (const [type, params, limit, description, verb] of cases) {
    const actions = Array.from({ length: limit }, () => ({ type, params }))
    assert.deepEqual(validatePlan(actions), [], type)
    const errors = validatePlan([...actions, { type, params }])
    assert.ok(errors.includes(`This plan ${description}; the assistant can ${verb} at most ${limit} at once. Please split the request.`), type)
  }
  const mixed = [
    ...Array.from({ length: 3 }, () => ({ type: 'createProject', params: { name: 'Project', kind: 707970001, ownerId: personId } })),
    ...Array.from({ length: 3 }, () => ({ type: 'convertIdeaToProject', params: { ideaId: clientId, name: 'Project', kind: 707970001, ownerId: personId } })),
  ]
  assert.deepEqual(validatePlan(mixed), [])
})

test('agent plan validation rejects unknown fields, invalid choices, and forward references', () => {
  const errors = validatePlan([
    { type: 'changeTaskStatus', params: { taskId: '$1', status: 707970999, extra: true }, preview: [] },
  ])
  assert.ok(errors.some(error => error.includes('refers to a later action')))
  assert.ok(errors.some(error => error.includes('status has an invalid value')))
  assert.ok(errors.some(error => error.includes('unexpected field "extra"')))
})

test('agent plan validation excludes generated-only idea and activity stages', () => {
  const ideaErrors = validatePlan([
    { type: 'changeIdeaStage', params: { ideaId: projectId, stage: 707970003 }, preview: [] },
  ])
  const activityErrors = validatePlan([
    { type: 'addProjectActivity', params: { projectId, name: 'Stage update', kind: 707970004 }, preview: [] },
  ])
  assert.ok(ideaErrors.some(error => error.includes('stage has an invalid value')))
  assert.ok(activityErrors.some(error => error.includes('kind has an invalid value')))
})
