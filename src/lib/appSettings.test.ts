// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_APP_SETTINGS, loadAppSettings, saveAppSettings } from './appSettings'

describe('app settings', () => {
  beforeEach(() => localStorage.clear())

  it('uses the default theme and preferences when no settings are saved', () => {
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS)
  })

  it('persists theme and organization preferences across reloads', () => {
    const updated = {
      ...DEFAULT_APP_SETTINGS,
      theme: 'light' as const,
      defaultDestination: '/Demo Destination',
      duplicateHandling: 'skip' as const,
    }

    saveAppSettings(updated)

    expect(loadAppSettings()).toEqual(updated)
  })
})
