// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { fileRepository, isDesktopEnvironment } from './repository'
import { sampleRepository } from './sampleRepository'

describe('repository selection', () => {
  it('uses the sample repository in browser mode', () => {
    expect(isDesktopEnvironment).toBe(false)
    expect(fileRepository).toBe(sampleRepository)
  })
})
