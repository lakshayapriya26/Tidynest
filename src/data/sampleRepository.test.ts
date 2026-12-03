// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { sampleRepository } from './sampleRepository'

describe('sample organization and undo', () => {
  beforeEach(() => {
    localStorage.clear()
    sampleRepository.resetDemoData()
  })

  it('creates history and applies a virtual move', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 1, destination_path: '/TidyNest Organized/Images/photo_001.jpg' },
    ])

    expect(operation.status).toBe('completed')
    expect(operation.total_files).toBe(1)
    expect(operation.successful_files).toBe(1)
    expect((await sampleRepository.getFileById(1))?.path).toBe('/TidyNest Organized/Images/photo_001.jpg')
  })

  it('renames duplicate virtual filenames instead of overwriting', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 1, destination_path: '/Downloads/screenshot.png' },
    ])

    expect(operation.file_operations[0].destination_path).toBe('/Downloads/screenshot (2).png')
  })

  it('skips duplicate filenames when that preference is selected', async () => {
    const operation = await sampleRepository.applyOrganization([
      {
        file_id: 1,
        destination_path: '/Downloads/screenshot.png',
        conflict_resolution: 'skip',
      },
    ])

    expect(operation.status).toBe('failed')
    expect(operation.file_operations[0].error).toContain('skipped by duplicate handling preference')
    expect((await sampleRepository.getFileById(1))?.path).toBe('/Downloads/photo_001.jpg')
  })

  it('undoes a move and records the operation status', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 1, destination_path: '/TidyNest Organized/Images/photo_001.jpg' },
    ])
    const undone = await sampleRepository.undoOrganization(operation.id)

    expect(undone.status).toBe('undone')
    expect((await sampleRepository.getFileById(1))?.path).toBe('/Downloads/photo_001.jpg')
  })

  it('blocks repeated undo', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 2, destination_path: '/TidyNest Organized/Images/screenshot.png' },
    ])
    await sampleRepository.undoOrganization(operation.id)

    await expect(sampleRepository.undoOrganization(operation.id)).rejects.toThrow('already been undone')
  })

  it('records partial failures and preserves successful moves', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 3, destination_path: '/TidyNest Organized/Images/wallpaper.webp' },
      { file_id: 999, destination_path: '/TidyNest Organized/Other/missing.xyz' },
    ])

    expect(operation.status).toBe('partially_completed')
    expect(operation.successful_files).toBe(1)
    expect(operation.failed_files).toBe(1)
  })

  it('blocks undo when an original path conflicts', async () => {
    const operation = await sampleRepository.applyOrganization([
      { file_id: 1, destination_path: '/TidyNest Organized/Images/photo_001.jpg' },
    ])
    await sampleRepository.applyOrganization([
      { file_id: 2, destination_path: '/Downloads/photo_001.jpg' },
    ])
    const undo = await sampleRepository.undoOrganization(operation.id)

    expect(undo.status).toBe('failed')
  })

  it('removes a watched demo folder without removing its sample files', async () => {
    await sampleRepository.removeWatchedFolder(1)

    expect(await sampleRepository.getWatchedFolders()).toHaveLength(0)
    expect((await sampleRepository.getFileById(1))?.path).toBe('/Downloads/photo_001.jpg')
  })
})
