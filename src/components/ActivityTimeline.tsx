import { useEffect, useRef, useState } from 'react'
import { activityKindNames, activityKindValue, activityKinds, choiceLabel } from '../config/dataverse'
import { dateLabel, downloadActivityAttachment, errorMessage, personName } from '../data/projects'
import type { Option, ProjectActivity } from '../data/projects'

function imageMimeType(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase()
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  if (extension === 'png') return 'image/png'
  if (extension === 'gif') return 'image/gif'
  if (extension === 'webp') return 'image/webp'
  if (extension === 'bmp') return 'image/bmp'
  if (extension === 'svg') return 'image/svg+xml'
  return ''
}

function objectUrlFor(bytes: Uint8Array, mimeType: string) {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return URL.createObjectURL(new Blob([buffer], { type: mimeType }))
}

export function ActivityTimeline({ activities, people, loading, error, emptyMessage, sectionName = 'notes and files' }: {
  activities: ProjectActivity[]
  people: Option[]
  loading: boolean
  error: string
  emptyMessage: string
  sectionName?: string
}) {
  const [attachmentError, setAttachmentError] = useState('')
  const [downloadingId, setDownloadingId] = useState('')
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const previousPreviewUrls = useRef(previewUrls)

  useEffect(() => {
    for (const [activityId, url] of Object.entries(previousPreviewUrls.current)) {
      if (previewUrls[activityId] !== url) URL.revokeObjectURL(url)
    }
    previousPreviewUrls.current = previewUrls
  }, [previewUrls])

  useEffect(() => () => {
    Object.values(previousPreviewUrls.current).forEach(url => URL.revokeObjectURL(url))
  }, [])

  async function getAttachmentUrl(activity: ProjectActivity, mimeType: string) {
    const bytes = await downloadActivityAttachment(activity.dredz_activityid)
    return objectUrlFor(bytes, mimeType)
  }

  async function previewImage(activity: ProjectActivity) {
    const fileName = activity.dredz_pm_attachments_name
    const mimeType = fileName ? imageMimeType(fileName) : ''
    if (!fileName || !mimeType || downloadingId) return
    setDownloadingId(activity.dredz_activityid)
    setAttachmentError('')
    try {
      const url = await getAttachmentUrl(activity, mimeType)
      setPreviewUrls(previous => ({ ...previous, [activity.dredz_activityid]: url }))
    } catch (error) {
      setAttachmentError(errorMessage(error))
    } finally { setDownloadingId('') }
  }

  function hidePreview(activityId: string) {
    setPreviewUrls(previous => {
      const next = { ...previous }
      delete next[activityId]
      return next
    })
  }

  async function downloadAttachment(activity: ProjectActivity) {
    if (downloadingId) return
    setDownloadingId(activity.dredz_activityid)
    setAttachmentError('')
    try {
      const url = await getAttachmentUrl(activity, 'application/octet-stream')
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = activity.dredz_pm_attachments_name || activity.dredz_pm_name
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setAttachmentError(errorMessage(error))
    } finally { setDownloadingId('') }
  }

  if (loading) return <p className="muted" role="status">Loading {sectionName}…</p>
  if (error) return <p className="error" role="alert">Could not load {sectionName}. {error}</p>
  if (!activities.length) return <p className="empty">{emptyMessage}</p>

  return <>
    <ol className="project-timeline">{activities.map(activity => {
      const author = activity.createdby?.fullname
        ?? people.find(person => person.id === activity._createdby_value)?.name
        ?? 'Unknown user'
      const fileName = activity.dredz_pm_attachments_name
      const mimeType = fileName ? imageMimeType(fileName) : ''
      const previewUrl = previewUrls[activity.dredz_activityid]
      return <li key={activity.dredz_activityid}>
        <div className="project-timeline-meta">
          <span className={`chip ${activity.dredz_pm_kind === activityKindValue(activityKindNames.escalation) ? 'chip-danger' : 'chip-neutral'}`}>
            {choiceLabel(activityKinds, activity.dredz_pm_kind)}
          </span>
          <time>{dateLabel(activity.dredz_pm_date ?? activity.createdon)}</time>
        </div>
        <h3>{activity.dredz_pm_name}</h3>
        {activity.dredz_pm_summary && <p>{activity.dredz_pm_summary}</p>}
        <span className="muted">Created by {personName(author)}</span>
        {fileName && <div className="activity-file-actions">
          {mimeType && <button type="button" className="link-button" disabled={Boolean(downloadingId)} onClick={() => previewUrl ? hidePreview(activity.dredz_activityid) : void previewImage(activity)}>
            {downloadingId === activity.dredz_activityid ? 'Loading preview…' : previewUrl ? 'Hide preview' : `Preview ${fileName}`}
          </button>}
          {previewUrl
            ? <a className="link-button project-timeline-attachment" href={previewUrl} download={fileName}>Download {fileName}</a>
            : <button type="button" className="link-button project-timeline-attachment" disabled={Boolean(downloadingId)} onClick={() => void downloadAttachment(activity)}>
              {downloadingId === activity.dredz_activityid ? 'Downloading…' : `Download ${fileName}`}
            </button>}
          {previewUrl && <img className="activity-image-preview" src={previewUrl} alt={fileName} />}
        </div>}
      </li>
    })}</ol>
    {attachmentError && <p className="error" role="alert">Could not open the attachment. {attachmentError}</p>}
  </>
}
