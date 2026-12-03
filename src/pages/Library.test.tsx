// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sampleRepository } from '../data/sampleRepository'
import { Library } from './Library'

describe('Library category navigation', () => {
  beforeEach(() => {
    localStorage.clear()
    sampleRepository.resetDemoData()
  })

  afterEach(cleanup)

  it('updates the displayed files when the selected category changes', async () => {
    const { rerender } = render(<Library />)
    await waitFor(() => expect(screen.getByText('Showing 16 files')).toBeTruthy())

    rerender(<Library categoryId={1} />)

    await waitFor(() => expect(screen.getByText('Showing 3 files')).toBeTruthy())
    expect(screen.queryByText('tutorial_part1.mp4')).toBeNull()
    expect(screen.getByText('photo_001.jpg')).toBeTruthy()
  })
})
