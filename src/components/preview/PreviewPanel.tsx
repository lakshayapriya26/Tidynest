import { isTauri } from '@tauri-apps/api/core'
import { AppWindow, Star, X } from 'lucide-react'
import { useState } from 'react'
import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord, Category } from '../../types'
import { ImagePreview } from './ImagePreview'
import { VideoPreview } from './VideoPreview'
import { AudioPreview } from './AudioPreview'
import { PdfPreview } from './PdfPreview'
import { UnsupportedPreview } from './UnsupportedPreview'
import { FileTypeIcon } from '../ui/FileTypeIcon'

interface PreviewPanelProps {
  file: FileRecord | null
  category: Category | null
  onClose: () => void
  onToggleFavorite: (fileId: number) => void
}

const isTauriEnvironment = isTauri()

export function PreviewPanel({ file, category, onClose, onToggleFavorite }: PreviewPanelProps) {
  const [zoom, setZoom] = useState(100)

  if (!file) return null

  const getFileType = () => {
    const ext = file.extension?.toLowerCase()
    if (!ext) return 'unknown'

    const imageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg']
    const videoExts = ['mp4', 'mov', 'webm', 'mkv', 'avi']
    const audioExts = ['mp3', 'wav', 'm4a', 'ogg', 'flac']
    const pdfExts = ['pdf']

    if (imageExts.includes(ext)) return 'image'
    if (videoExts.includes(ext)) return 'video'
    if (audioExts.includes(ext)) return 'audio'
    if (pdfExts.includes(ext)) return 'pdf'

    return 'unknown'
  }

  const fileType = getFileType()

  const renderPreview = () => {
    if (file.is_missing) {
      return (
        <div className="flex flex-1 items-center justify-center bg-page">
          <div className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blush/70 text-[#96655C]">
              <FileTypeIcon extension={file.extension} size="lg" />
            </div>
            <h3 className="mb-2 text-xl font-semibold text-ink">
              File Unavailable
            </h3>
            <p className="text-muted">
              This file is missing or no longer available.
            </p>
          </div>
        </div>
      )
    }

    // In demo mode, we can't actually load files from the filesystem
    // In desktop mode with Tauri, we would use the asset protocol
    if (!isTauriEnvironment) {
      return (
        <div className="flex flex-1 items-center justify-center bg-page">
          <div className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sage-light/60 text-sage-deep">
              <AppWindow size={30} strokeWidth={1.6} aria-hidden="true" />
            </div>
            <p className="mb-2 text-muted">
              Preview requires desktop app
            </p>
            <p className="text-sm text-muted">
              File previews are available in the Tauri desktop application
            </p>
          </div>
        </div>
      )
    }

    switch (fileType) {
      case 'image':
        return <ImagePreview file={file} zoom={zoom} />
      case 'video':
        return <VideoPreview file={file} />
      case 'audio':
        return <AudioPreview file={file} />
      case 'pdf':
        return <PdfPreview file={file} zoom={zoom} onZoomChange={setZoom} />
      default:
        return <UnsupportedPreview file={file} />
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line p-4">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-semibold text-ink">
              {file.name}
            </h3>
            <p className="text-sm text-muted">
              {category?.name || 'Unknown'} • {formatBytes(file.size_bytes)} • {formatDate(file.modified_at)}
            </p>
          </div>
          <div className="ml-4 flex items-center gap-1">
            <button
              onClick={() => onToggleFavorite(file.id)}
              className="rounded-lg p-2 transition-colors hover:bg-sage-light/60"
              title={file.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Star
                size={20}
                strokeWidth={1.8}
                aria-hidden="true"
                className={file.is_favorite ? 'fill-[#E8A77E] text-[#C97B4A]' : 'text-taupe'}
              />
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-muted transition-colors hover:bg-sage-light/60 hover:text-ink"
              title="Close"
            >
              <X size={20} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Preview Content */}
        <div className="flex flex-1 overflow-hidden bg-page">
          {renderPreview()}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-line p-4">
          <div className="flex items-center gap-4">
            <span className="rounded-full bg-sage-light px-2.5 py-0.5 text-xs font-medium text-sage-deep">
              {file.extension?.toUpperCase() || 'UNKNOWN'}
            </span>
            {fileType === 'image' || fileType === 'pdf' ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setZoom(Math.max(50, zoom - 25))}
                  className="rounded-lg border border-line bg-surface px-3 py-1 text-sm text-ink transition-colors hover:bg-sage-light/50"
                >
                  −
                </button>
                <span className="w-12 text-center text-sm text-muted">
                  {zoom}%
                </span>
                <button
                  onClick={() => setZoom(Math.min(200, zoom + 25))}
                  className="rounded-lg border border-line bg-surface px-3 py-1 text-sm text-ink transition-colors hover:bg-sage-light/50"
                >
                  +
                </button>
              </div>
            ) : null}
          </div>
          <button
            className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-sage-deep hover:text-surface"
          >
            Open File
          </button>
        </div>
      </div>
    </div>
  )
}
