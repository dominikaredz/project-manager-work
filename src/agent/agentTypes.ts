export type Guid = string
export type IdRef = Guid | `$${number}`

export type ChatTurn = {
  role: 'user' | 'assistant'
  text: string
}

export interface AgentContext {
  today: string
  currentUserId: Guid | null
  projectId?: Guid | null
  ideaId?: Guid | null
  taskId?: Guid | null
  clientId?: Guid | null
}

export type ActionType =
  | 'createProject' | 'updateProject' | 'changeProjectStage' | 'convertIdeaToProject'
  | 'createTask' | 'updateTask' | 'changeTaskStatus' | 'addTasksFromTemplates'
  | 'addProjectActivity' | 'addIdeaNote'
  | 'createIdea' | 'updateIdea' | 'changeIdeaStage'
  | 'createClient' | 'updateClient' | 'createProduct' | 'updateProduct'
  | 'createTaskTemplate' | 'updateTaskTemplate'

export interface PreviewLine {
  field: string
  from: string | null
  to: string | null
}

export interface AgentAction {
  type: ActionType
  params: Record<string, unknown>
  preview: PreviewLine[]
}

export interface AgentRecord {
  table: string
  id: Guid
  name: string
  fields: Record<string, string | null>
}

export interface AgentPlan {
  summary: string
  actions: AgentAction[]
}

export interface AgentResponse {
  status: 'answer' | 'plan' | 'ambiguous' | 'not_found' | 'needs_input' | 'error'
  message: string
  records: AgentRecord[]
  plan: AgentPlan | null
  conversationId?: string
}