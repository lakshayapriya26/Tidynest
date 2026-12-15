// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FileRecord } from '../../types'
import { PreviewPanel } from './PreviewPanel'
import { ImagePreview } from './ImagePreview'
import { VideoPreview } from './VideoPreview'
import { AudioPreview } from './AudioPreview'

vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  convertFileSrc: (path: string) => `asset://localhost/${path}`,
}))

function makeFile(overrides: Partial<FileRecord> = {}): FileRecord {
  return {
    id: 1,
    folder_id: 1,
    path: 'C:\\Downloads\\sample.jpg',
    name: 'sample.jpg',
    extension: 'jpg',
    category_id: 1,
    size_bytes: 1024,
    created_at: null,
    modified_at: null,
    is_favorite: false,
    is_missing: false,
    scanned_at: '',
    smart_category: null,
    smart_category_manual: false,
    ...overrides,
  }
}

function renderPanel(file: FileRecord) {
  return render(
    <PreviewPanel
      file={file}
      category={null}
      onClose={() => {}}
      onToggleFavorite={() => {}}
    />,
  )
}

afterEach(cleanup)

describe('PreviewPanel missing files', () => {
  it('shows the unavailable state instead of a media preview', () => {
    renderPanel(makeFile({ is_missing: true, extension: 'jpg', name: 'gone.jpg' }))
    expect(screen.getByText('This file is missing or no longer available.')).toBeTruthy()
    expect(screen.getByText('File Unavailable')).toBeTruthy()
    // No fake image placeholder or media element is rendered.
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('video')).toBeNull()
    expect(document.querySelector('audio')).toBeNull()
  })
})

describe('media preview error states', () => {
  it('image preview shows an error when loading fails', () => {
    const { container } = render(<ImagePreview file={makeFile()} zoom={100} />)
    fireEvent.error(container.querySelector('img')!)
    expect(screen.getByText('Unable to load image')).toBeTruthy()
    expect(screen.getByText(/no longer accessible/)).toBeTruthy()
  })

  it('video preview shows an error when loading fails', () => {
    const { container } = render(
      <VideoPreview file={makeFile({ extension: 'mp4', name: 'clip.mp4' })} />,
    )
    fireEvent.error(container.querySelector('video')!)
    expect(screen.getByText('Unable to load video')).toBeTruthy()
    expect(screen.getByText(/no longer accessible/)).toBeTruthy()
  })

  it('audio preview shows an error when loading fails', () => {
    const { container } = render(
      <AudioPreview file={makeFile({ extension: 'mp3', name: 'song.mp3' })} />,
    )
    fireEvent.error(container.querySelector('audio')!)
    expect(screen.getByText('Unable to load audio')).toBeTruthy()
    expect(screen.getByText(/no longer accessible/)).toBeTruthy()
  })
})
