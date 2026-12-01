import { errorMessage, today } from '../data/projects'
import { MicrosoftCopilotStudioService } from '../generated/services/MicrosoftCopilotStudioService'
import type { ActionType, AgentAction, AgentContext, AgentPlan, AgentRecord, AgentResponse, ChatTurn, PreviewLine } from './agentTypes'

export const AGENT_NAME = 'dredz_ProjectManagerAgent'
const STATUSES = ['answer', 'plan', 'ambiguous', 'not_found', 'needs_input', 'error'] as const

function fail(message: string, conversationId?: string): AgentResponse {
  return { status: 'error', message, records: [], plan: null, ...(conversationId ? { conversationId } : {}) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPreviewLine(value: unknown): value is PreviewLine {
  return isRecord(value) && typeof value.field === 'string'
    && (typeof value.from === 'string' || value.from === null)
    && (typeof value.to === 'string' || value.to === null)
}

function parseAction(value: unknown): AgentAction | undefined {
  if (!isRecord(value) || typeof value.type !== 'string' || !isRecord(value.params) || !Array.isArray(value.preview)) return undefined
  if (!value.preview.every(isPreviewLine)) return undefined
  return { type: value.type as ActionType, params: value.params, preview: value.preview }
}

function parseRecord(value: unknown): AgentRecord | undefined {
  if (!isRecord(value) || typeof value.table !== 'string' || typeof value.id !== 'string'
    || typeof value.name !== 'string' || !isRecord(value.fields)) return undefined
  const fields: Record<string, string | null> = {}
  for (const [key, fieldValue] of Object.entries(value.fields)) {
    if (typeof fieldValue !== 'string' && fieldValue !== null) return undefined
    fields[key] = fieldValue
  }
  return { table: value.table, id: value.id, name: value.name, fields }
}

function responseText(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (!isRecord(value)) return undefined
  if (typeof value.lastResponse === 'string') return value.lastResponse
  if (typeof value.message === 'string') return value.message
  if (Array.isArray(value.responses)) {
    for (let index = value.responses.length - 1; index >= 0; index -= 1) {
      if (typeof value.responses[index] === 'string') return value.responses[index]
    }
  }
  return undefined
}

function responseConversationId(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.conversationId === 'string') return value.conversationId
  if (typeof value.ConversationId === 'string') return value.ConversationId
  return undefined
}

function parse(raw: unknown): AgentResponse {
  const conversationId = responseConversationId(raw)
  const text = responseText(raw)
  if (!text) return fail('The assistant returned no response.', conversationId)
  const cleaned = text.replace(/^`{3}(?:json)?\s*/i, '').replace(/`{3}\s*$/, '').trim()
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    return fail(cleaned || 'The assistant returned an invalid response.', conversationId)
  }
  if (!isRecord(parsed)) return fail('The assistant returned an invalid response.', conversationId)

  const status = STATUSES.find(candidate => candidate === parsed.status) ?? 'error'
  const records = Array.isArray(parsed.records)
    ? parsed.records.map(parseRecord).filter((record): record is AgentRecord => record !== undefined)
    : []
  let plan: AgentPlan | null = null
  if (isRecord(parsed.plan) && typeof parsed.plan.summary === 'string' && Array.isArray(parsed.plan.actions)) {
    const actions = parsed.plan.actions.map(parseAction)
    if (actions.every((action): action is AgentAction => action !== undefined)) plan = { summary: parsed.plan.summary, actions }
  }
  return {
    status,
    message: typeof parsed.message === 'string' ? parsed.message : '',
    records,
    plan: status === 'plan' ? plan : null,
    ...(conversationId ? { conversationId } : {}),
  }
}

export async function askAssistant(userText: string, context: Partial<AgentContext>, history: readonly ChatTurn[] = []): Promise<AgentResponse> {
  const payload = {
    userText,
    context: { today: today(), currentUserId: null, projectId: null, ideaId: null, taskId: null, clientId: null, ...context },
    history: history.slice(-10).map(({ role, text }) => ({ role, text: text.slice(0, 600) })),
  }
  const result = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2(AGENT_NAME, {
    message: JSON.stringify(payload),
    notificationUrl: 'https://notificationurlplaceholder',
  })
  if (!result.success) return fail(errorMessage(result.error ?? new Error('The assistant request failed.')))
  return parse(result.data)
}