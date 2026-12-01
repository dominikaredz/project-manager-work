import { useReducer, useState } from 'react'
import type { FormEvent } from 'react'
import { executePlan } from '../agent/agentExecutor'
import { askAssistant } from '../agent/agentService'
import { validatePlan } from '../agent/agentValidation'
import { createAgentDataApi } from '../agent/agentDataApi'
import { assistantTurn, chatHistoryReducer } from '../agent/chatHistory'
import type { AgentContext, AgentPlan, AgentRecord, AgentResponse } from '../agent/agentTypes'
import type { StepResult } from '../agent/agentExecutor'
import { errorMessage } from '../data/projects'
import { Icon } from './ui'
import './CopilotAgentView.css'

type ChatMessage = {
  role: 'user' | 'assistant'
  text: string
  records?: AgentRecord[]
}

type CopilotContext = Partial<Omit<AgentContext, 'today'>>

export function CopilotAgentView({ context, onPlanExecuted }: {
  context: CopilotContext
  onPlanExecuted: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [history, dispatchHistory] = useReducer(chatHistoryReducer, [])
  const [text, setText] = useState('')
  const [pendingPlan, setPendingPlan] = useState<AgentPlan | null>(null)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [stepResults, setStepResults] = useState<StepResult[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const userText = text.trim()
    if (!userText || busy || pendingPlan) return
    setText('')
    setError('')
    setNotice('')
    setStepResults([])
    setMessages(previous => [...previous, { role: 'user', text: userText }])
    dispatchHistory({ type: 'append', turn: { role: 'user', text: userText } })
    setBusy(true)
    try {
      const response: AgentResponse = await askAssistant(userText, context, history)
      dispatchHistory({ type: 'append', turn: assistantTurn(response) })
      setMessages(previous => [...previous, {
        role: 'assistant',
        text: response.message || (response.status === 'plan' ? response.plan?.summary ?? 'The assistant returned a plan without details.' : ''),
        records: response.records,
      }])
      if (response.status === 'error') setError(response.message || 'The assistant could not complete the request.')
      if (response.status === 'plan') {
        if (!response.plan) {
          setValidationErrors(['The assistant did not return a valid plan.'])
        } else {
          const errors = validatePlan(response.plan.actions)
          setValidationErrors(errors)
          if (errors.length === 0) setPendingPlan(response.plan)
        }
      }
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function confirmPlan() {
    if (!pendingPlan || busy) return
    const errors = validatePlan(pendingPlan.actions)
    if (errors.length) {
      setValidationErrors(errors)
      setPendingPlan(null)
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    setValidationErrors([])
    try {
      const results = await executePlan(createAgentDataApi(), pendingPlan.actions)
      setStepResults(results)
      const completed = results.filter(result => result.ok).length
      if (completed) onPlanExecuted()
      const failed = results.find(result => !result.ok)
      setNotice(failed
        ? `${completed} step(s) completed before the plan stopped.`
        : `Plan completed: ${completed} step(s).`)
      if (failed) setError(`Step ${failed.index + 1} failed: ${failed.error ?? 'Unknown error.'}`)
    } catch (executionError) {
      setError(errorMessage(executionError))
    } finally {
      dispatchHistory({ type: 'reset' })
      setPendingPlan(null)
      setBusy(false)
    }
  }

  function newConversation() {
    dispatchHistory({ type: 'reset' })
    setMessages([])
    setText('')
    setPendingPlan(null)
    setValidationErrors([])
    setStepResults([])
    setError('')
    setNotice('')
  }

  return <section className="copilot-agent" aria-label="Copilot project assistant">
    <div className="card copilot-chat-card">
      <div className="card-head">
        <div><p className="eyebrow">Project assistant</p><h2>Copilot</h2></div>
        <div className="actions">
          <span className="chip chip-brand">Preview before changes</span>
          <button type="button" className="secondary" disabled={busy} onClick={newConversation}>New conversation</button>
        </div>
      </div>
      <div className="copilot-messages" aria-live="polite">
        {messages.length === 0 && <p className="empty">Ask about your projects, tasks, ideas, or team records.</p>}
        {messages.map((message, index) => <article className={`copilot-message copilot-message-${message.role}`} key={`${message.role}-${index}`}>
          <p className="copilot-message-role">{message.role === 'user' ? 'You' : 'Copilot'}</p>
          {message.text && <p>{message.text}</p>}
          {message.records && message.records.length > 0 && <ul className="copilot-records">
            {message.records.map(record => <li key={`${record.table}-${record.id}`}>
              <strong>{record.name}</strong><span>{record.table}</span>
              {Object.entries(record.fields).map(([field, value]) => <small key={field}>{field}: {value ?? '—'}</small>)}
            </li>)}
          </ul>}
        </article>)}
        {busy && <p role="status" className="muted">Copilot is working…</p>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="success" role="status">{notice}</p>}
      {validationErrors.length > 0 && <div className="error" role="alert">
        <strong>The assistant proposed an invalid plan:</strong>
        <ul>{validationErrors.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>
      </div>}
      {stepResults.length > 0 && <ol className="copilot-step-results" aria-label="Plan execution results">
        {stepResults.map(result => <li className={result.ok ? 'success' : 'error'} key={`${result.index}-${result.type}`}>
          {result.type}: {result.ok ? result.details ?? 'Completed.' : result.error}
        </li>)}
      </ol>}
      {pendingPlan && <section className="copilot-plan" aria-labelledby="copilot-plan-title">
        <div className="card-head"><div><p className="eyebrow">Confirmation required</p><h3 id="copilot-plan-title">{pendingPlan.summary}</h3></div></div>
        <ol className="copilot-plan-actions">
          {pendingPlan.actions.map((action, index) => <li key={`${action.type}-${index}`}>
            <strong>{action.type}</strong>
            {action.preview.length > 0
              ? <ul>{action.preview.map((line, lineIndex) => <li key={`${line.field}-${lineIndex}`}>
                <span>{line.field}</span>: {line.from ?? '—'} → {line.to ?? '—'}
              </li>)}</ul>
              : <p className="muted">No field-by-field preview was provided.</p>}
          </li>)}
        </ol>
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => { dispatchHistory({ type: 'reset' }); setPendingPlan(null); setValidationErrors([]) }}>Cancel</button>
          <button type="button" disabled={busy} onClick={() => void confirmPlan()}><Icon name="check" size={16} />{busy ? 'Applying…' : 'Confirm and apply'}</button>
        </div>
      </section>}
      <form className="copilot-input" onSubmit={event => void sendMessage(event)}>
        <label htmlFor="copilot-prompt">Message</label>
        <textarea id="copilot-prompt" rows={3} value={text} onChange={event => setText(event.target.value)} disabled={busy || Boolean(pendingPlan)} placeholder="Ask a question or describe a change…" />
        <div className="actions"><span className="muted">Changes are applied only after confirmation.</span>
          <button type="submit" disabled={busy || Boolean(pendingPlan) || !text.trim()}><Icon name="arrowRight" size={16} />Send</button>
        </div>
      </form>
    </div>
  </section>
}