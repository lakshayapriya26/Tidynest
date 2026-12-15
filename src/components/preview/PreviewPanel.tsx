import { isTauri } from '@tauri-apps/api/core'
import { useState } from 'react'
import { formatBytes, formatDate } from '../../lib/utils'
import type { FileRecord, Category } from '../../types'
import { ImagePreview } from './ImagePreview'
import { VideoPreview } from './VideoPreview'
import { AudioPreview } from './AudioPreview'
import { PdfPreview } from './PdfPreview'
import { UnsupportedPreview } from './UnsupportedPreview'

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
        <div className="flex-1 flex items-center justify-center bg-slate-900">
          <div className="text-center p-8">
            <div className="text-6xl mb-4">⚠️</div>
            <h3 className="text-xl font-semibold text-gray-50 mb-2">
              File Unavailable
            </h3>
            <p className="text-gray-400">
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
        <div className="flex-1 flex items-center justify-center bg-slate-900">
          <div className="text-center p-8">
            <div className="text-6xl mb-4">📁</div>
            <p className="text-gray-400 mb-2">
              Preview requires desktop app
            </p>
            <p className="text-sm text-gray-500">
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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[#FEF3C7] rounded-lg shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden border-2 border-[#F59E0B]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#F59E0B] bg-[#FDE68A]">
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-[#422006] truncate">
              {file.name}
            </h3>
            <p className="text-sm text-[#422006] opacity-80">
              {category?.name || 'Unknown'} • {formatBytes(file.size_bytes)} • {formatDate(file.modified_at)}
            </p>
          </div>
          <div className="flex items-center gap-2 ml-4">
            <button
              onClick={() => onToggleFavorite(file.id)}
              className="p-2 hover:bg-[#F59E0B]/20 rounded-lg transition-colors"
              title={file.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <span className="text-xl">{file.is_favorite ? '⭐' : '☆'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-[#F59E0B]/20 rounded-lg transition-colors"
              title="Close"
            >
              <span className="text-xl">✕</span>
            </button>
          </div>
        </div>

        {/* Preview Content */}
        <div className="flex-1 overflow-hidden flex bg-[#FEF3C7]">
          {renderPreview()}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-[#F59E0B] bg-[#FDE68A]">
          <div className="flex items-center gap-4">
            <span className="text-sm text-[#422006]">
              {file.extension?.toUpperCase() || 'UNKNOWN'}
            </span>
            {fileType === 'image' || fileType === 'pdf' ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setZoom(Math.max(50, zoom - 25))}
                  className="px-3 py-1 text-sm bg-white border border-[#F59E0B] text-[#422006] hover:bg-[#F59E0B]/10 rounded transition-colors"
                >
                  −
                </button>
                <span className="text-sm text-[#422006] w-12 text-center">
                  {zoom}%
                </span>
                <button
                  onClick={() => setZoom(Math.min(200, zoom + 25))}
                  className="px-3 py-1 text-sm bg-white border border-[#F59E0B] text-[#422006] hover:bg-[#F59E0B]/10 rounded transition-colors"
                >
                  +
                </button>
              </div>
            ) : null}
          </div>
          <button
            className="px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-white rounded-lg text-sm font-medium transition-colors"
          >
            Open File
          </button>
        </div>
      </div>
    </div>
  )
}
