import { describe, expect, it } from 'vitest'
import type { FileRecord } from '../types'
import {
  buildDestinationPath,
  isVirtualPathOccupied,
  resolveParentFolder,
  uniqueVirtualPath,
} from './smartCategories'

const ROOT = 'D:\\Organized'

function file(id: number, name: string, smart: string | null = null): FileRecord {
  return {
    id,
    folder_id: 1,
    path: `C:\\Downloads\\${name}`,
    name,
    extension: name.split('.').pop() ?? null,
    category_id: 1,
    size_bytes: 1,
    created_at: null,
    modified_at: null,
    is_favorite: false,
    is_missing: false,
    scanned_at: '',
    smart_category: smart,
    smart_category_manual: false,
  }
}

const NO_OVERRIDES: Record<number, string> = {}

describe('buildDestinationPath', () => {
  it('nests smart labels under their media-type parent', () => {
    expect(buildDestinationPath(ROOT, 'Images', 'Wallpapers', 'wallpaper.png'))
      .toBe('D:\\Organized\\Images\\Wallpapers\\wallpaper.png')
    expect(buildDestinationPath(ROOT, 'Videos', 'Screen Recordings', 'obs rec.mp4'))
      .toBe('D:\\Organized\\Videos\\Screen Recordings\\obs rec.mp4')
    expect(buildDestinationPath(ROOT, 'Audio', 'Sound Effects', 'whoosh.mp3'))
      .toBe('D:\\Organized\\Audio\\Sound Effects\\whoosh.mp3')
    expect(buildDestinationPath(ROOT, 'Documents', 'PDFs', 'report.pdf'))
      .toBe('D:\\Organized\\Documents\\PDFs\\report.pdf')
    expect(buildDestinationPath(ROOT, 'DaVinci Resolve Assets', 'LUTs', 'grade.cube'))
      .toBe('D:\\Organized\\DaVinci Resolve Assets\\LUTs\\grade.cube')
    expect(buildDestinationPath(ROOT, 'DaVinci Resolve Assets', 'Fusion Fuses', 'glow.fuse'))
      .toBe('D:\\Organized\\DaVinci Resolve Assets\\Fusion Fuses\\glow.fuse')
    expect(buildDestinationPath(ROOT, 'DaVinci Resolve Assets', 'Fusion Macros', 'macro.lua'))
      .toBe('D:\\Organized\\DaVinci Resolve Assets\\Fusion Macros\\macro.lua')
    expect(buildDestinationPath(ROOT, 'Other', 'Fonts', 'font.ttf'))
      .toBe('D:\\Organized\\Other\\Fonts\\font.ttf')
    expect(buildDestinationPath(ROOT, 'Other', 'Archives', 'a.zip'))
      .toBe('D:\\Organized\\Other\\Archives\\a.zip')
    expect(buildDestinationPath(ROOT, 'Other', 'Installers', 'setup.exe'))
      .toBe('D:\\Organized\\Other\\Installers\\setup.exe')
    expect(buildDestinationPath(ROOT, 'Other', 'Unknown Files', 'x.xyz'))
      .toBe('D:\\Organized\\Other\\Unknown Files\\x.xyz')
  })

  it('keeps Images and Videos Unknown Source in separate parents', () => {
    const image = buildDestinationPath(ROOT, 'Images', 'Unknown Source', 'IMG_1.png')
    const video = buildDestinationPath(ROOT, 'Videos', 'Unknown Source', 'clip.mp4')
    expect(image).toBe('D:\\Organized\\Images\\Unknown Source\\IMG_1.png')
    expect(video).toBe('D:\\Organized\\Videos\\Unknown Source\\clip.mp4')
    expect(image).not.toBe(video)
  })

  it('omits the subcategory when smart_category is null', () => {
    expect(buildDestinationPath(ROOT, 'Audio', null, 'track01.aac'))
      .toBe('D:\\Organized\\Audio\\track01.aac')
    expect(buildDestinationPath(ROOT, 'Documents', null, 'notes.txt'))
      .toBe('D:\\Organized\\Documents\\notes.txt')
    expect(buildDestinationPath(ROOT, 'DaVinci Resolve Assets', null, 'misc.drx'))
      .toBe('D:\\Organized\\DaVinci Resolve Assets\\misc.drx')
  })

  it('handles forward-slash roots and trailing separators', () => {
    expect(buildDestinationPath('/organized/', 'Images', 'Wallpapers', 'a.png'))
      .toBe('/organized/Images/Wallpapers/a.png')
  })
})

describe('resolveParentFolder', () => {
  it('maps every coarse category to its canonical parent', () => {
    expect(resolveParentFolder(1, 'Images', NO_OVERRIDES)).toBe('Images')
    expect(resolveParentFolder(2, 'Videos', NO_OVERRIDES)).toBe('Videos')
    expect(resolveParentFolder(3, 'Audio', NO_OVERRIDES)).toBe('Audio')
    expect(resolveParentFolder(4, 'Documents', NO_OVERRIDES)).toBe('Documents')
    expect(resolveParentFolder(6, 'Editing Assets', NO_OVERRIDES)).toBe('DaVinci Resolve Assets')
    expect(resolveParentFolder(5, 'Archives', NO_OVERRIDES)).toBe('Other')
    expect(resolveParentFolder(7, 'Installers', NO_OVERRIDES)).toBe('Other')
    expect(resolveParentFolder(8, 'Other', NO_OVERRIDES)).toBe('Other')
  })

  it('honors custom parent-folder overrides', () => {
    expect(resolveParentFolder(1, 'Images', { 1: 'My Photos' })).toBe('My Photos')
    expect(resolveParentFolder(4, 'Documents', { 4: 'Docs' })).toBe('Docs')
  })

  it('ignores overrides that merely repeat the legacy default name', () => {
    // Saved settings seeded before the rename still say "Editing Assets";
    // that must not shadow the canonical "DaVinci Resolve Assets" parent.
    expect(resolveParentFolder(6, 'Editing Assets', { 6: 'Editing Assets' }))
      .toBe('DaVinci Resolve Assets')
    expect(resolveParentFolder(5, 'Archives', { 5: 'Archives' })).toBe('Other')
    expect(resolveParentFolder(7, 'Installers', { 7: 'Installers' })).toBe('Other')
  })
})

describe('collision handling', () => {
  it('renames planned destinations instead of overwriting', () => {
    const occupied = 'D:\\Organized\\Images\\Wallpapers\\wallpaper.png'
    const existing = { ...file(1, 'wallpaper.png'), path: occupied }
    const planned = [
      { file_id: 2, destination_path: 'D:\\Organized\\Images\\Wallpapers\\wallpaper (2).png' },
    ]
    const requested = buildDestinationPath(ROOT, 'Images', 'Wallpapers', 'wallpaper.png')
    expect(isVirtualPathOccupied(requested, 3, [existing], planned)).toBe(true)
    expect(uniqueVirtualPath(requested, 3, [existing], planned))
      .toBe('D:\\Organized\\Images\\Wallpapers\\wallpaper (3).png')
  })
})
