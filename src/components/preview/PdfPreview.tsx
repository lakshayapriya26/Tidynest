import { useEffect, useRef, useState } from 'react'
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
      <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <div className="text-center">
          <div className="text-6xl mb-4">📄</div>
          <p className="text-gray-600 dark:text-gray-400">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col bg-gray-100 dark:bg-gray-900 overflow-hidden">
      <div className="flex-1 flex items-center justify-center overflow-auto p-4">
        <canvas ref={canvasRef} className="shadow-lg" />
      </div>
      
      {numPages > 0 && (
        <div className="flex items-center justify-center gap-4 p-4 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={handlePrevPage}
            disabled={currentPage <= 1}
            className="px-4 py-2 bg-lavender-600 hover:bg-lavender-700 disabled:bg-gray-400 text-white rounded-lg transition-colors"
          >
            Previous
          </button>
          <span className="text-gray-600 dark:text-gray-400">
            Page {currentPage} of {numPages}
          </span>
          <button
            onClick={handleNextPage}
            disabled={currentPage >= numPages}
            className="px-4 py-2 bg-lavender-600 hover:bg-lavender-700 disabled:bg-gray-400 text-white rounded-lg transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
