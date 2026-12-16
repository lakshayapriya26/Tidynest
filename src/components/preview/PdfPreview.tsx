import { useEffect, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import { convertFileSrc } from '@tauri-apps/api/core'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { FileRecord } from '../../types'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface PdfPreviewProps {
  file: FileRecord
  zoom: number
  onZoomChange: (zoom: number) => void
}

export function PdfPreview({ file, zoom }: PdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [numPages, setNumPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const fileUrl = convertFileSrc(file.path)

  useEffect(() => {
    const loadPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({ url: fileUrl })
        const pdf = await loadingTask.promise
        setNumPages(pdf.numPages)
        
        if (canvasRef.current) {
          const page = await pdf.getPage(currentPage)
          const canvas = canvasRef.current
          const context = canvas.getContext('2d')
          
          if (context) {
            const viewport = page.getViewport({ scale: zoom / 100 })
            canvas.height = viewport.height
            canvas.width = viewport.width
            
            const renderContext = {
              canvasContext: context,
              viewport: viewport,
              canvas: canvas,
            }
            
            await page.render(renderContext).promise
          }
        }
      } catch (err) {
        setError('Failed to load PDF')
        console.error('PDF load error:', err)
      }
    }

    loadPdf()
  }, [fileUrl, currentPage, zoom])

  const handlePrevPage = () => {
    setCurrentPage((prev) => Math.max(1, prev - 1))
  }

  const handleNextPage = () => {
    setCurrentPage((prev) => Math.min(numPages, prev + 1))
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center bg-page">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sage-light/60 text-sage-deep">
            <FileText size={30} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <p className="text-muted">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-page">
      <div className="flex flex-1 items-center justify-center overflow-auto p-4">
        <canvas ref={canvasRef} className="shadow-card" />
      </div>

      {numPages > 0 && (
        <div className="flex items-center justify-center gap-4 border-t border-line bg-surface p-4">
          <button
            onClick={handlePrevPage}
            disabled={currentPage <= 1}
            className="rounded-lg bg-sage px-4 py-2 text-ink transition-colors hover:bg-sage-deep hover:text-surface disabled:bg-line disabled:text-muted"
          >
            Previous
          </button>
          <span className="text-muted">
            Page {currentPage} of {numPages}
          </span>
          <button
            onClick={handleNextPage}
            disabled={currentPage >= numPages}
            className="rounded-lg bg-sage px-4 py-2 text-ink transition-colors hover:bg-sage-deep hover:text-surface disabled:bg-line disabled:text-muted"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
