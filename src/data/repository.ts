import { isTauri } from '@tauri-apps/api/core'
import type { FileRepository } from './FileRepository'
import { NativeFileRepository } from './NativeFileRepository'
import { sampleRepository } from './sampleRepository'

export const isDesktopEnvironment = isTauri()

export const fileRepository: FileRepository = isDesktopEnvironment
  ? new NativeFileRepository()
  : sampleRepository
