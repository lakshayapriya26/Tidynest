import { useEffect, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import packageMetadata from '../../package.json'
import { sampleRepository } from '../data/sampleRepository'
import type { Category, WatchedFolder } from '../types'
import type { AppSettings, ThemePreference } from '../lib/appSettings'

interface SettingsProps {
  settings: AppSettings
  onSettingsChange: (settings: AppSettings) => void
}

const isDesktop = isTauri()
const SAMPLE_FOLDER_CHOICES = [
  '/Demo Folders/Design Assets',
  '/Demo Folders/Project Materials',
  '/Demo Folders/Reference Media',
]

function folderName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).pop() || path
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border border-slate-700 bg-slate-875 p-5 shadow-sm">
      <h2 className="border-b border-slate-700 pb-3 text-lg font-semibold text-gray-50">{title}</h2>
      {children}
    </section>
  )
}

function Description({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-sm leading-6 text-gray-400">{children}</p>
}

export function Settings({ settings, onSettingsChange }: SettingsProps) {
  const [folders, setFolders] = useState<WatchedFolder[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [folderError, setFolderError] = useState('')
  const [folderNotice, setFolderNotice] = useState('')

  useEffect(() => {
    Promise.all([sampleRepository.getWatchedFolders(), sampleRepository.getCategories()])
      .then(([watchedFolders, allCategories]) => {
        setFolders(watchedFolders)
        setCategories(allCategories)
      })
      .catch(error => setFolderError(`Could not load sample folders: ${String(error)}`))
  }, [])

  const updateSettings = (update: Partial<AppSettings>) => {
    onSettingsChange({ ...settings, ...update })
  }

  const addSampleFolder = async (path: string) => {
    setFolderError('')
    setFolderNotice('')
    try {
      const folder = await sampleRepository.addWatchedFolder(path)
      setFolders(await sampleRepository.getWatchedFolders())
      updateSettings({ defaultWatchedFolderId: settings.defaultWatchedFolderId ?? folder.id })
      setFolderNotice(`${folderName(path)} added as a virtual demo folder.`)
    } catch (error) {
      setFolderError(`Could not add sample folder: ${String(error)}`)
    }
  }

  const removeFolder = async (folderId: number) => {
    setFolderError('')
    setFolderNotice('')
    try {
      await sampleRepository.removeWatchedFolder(folderId)
      const updatedFolders = await sampleRepository.getWatchedFolders()
      setFolders(updatedFolders)
      if (settings.defaultWatchedFolderId === folderId) {
        updateSettings({ defaultWatchedFolderId: updatedFolders[0]?.id ?? null })
      }
      setFolderNotice('Removed from the watched list only. No folder contents were changed.')
    } catch (error) {
      setFolderError(`Could not remove watched folder: ${String(error)}`)
    }
  }

  const availableSampleFolders = SAMPLE_FOLDER_CHOICES.filter(
    path => !folders.some(folder => folder.path === path),
  )

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-50">Settings</h2>
        <p className="mt-1 text-sm text-gray-400">Preferences are saved in this browser on this device.</p>
      </div>

      <Section title="Appearance">
        <fieldset>
          <legend className="font-medium text-gray-200">Theme</legend>
          <Description>Changes apply immediately. System default follows your operating system or browser preference.</Description>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {([
              ['dark', 'Dark mode'],
              ['light', 'Light mode'],
              ['system', 'System default'],
            ] as const).map(([value, label]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-lavender-400 ${
                  settings.theme === value
                    ? 'border-[#F59E0B] bg-[#FDE68A] text-[#422006]'
                    : 'border-slate-600 bg-slate-900 text-gray-200 hover:border-lavender-400'
                }`}
              >
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={settings.theme === value}
                  onChange={() => updateSettings({ theme: value as ThemePreference })}
                />
                <span className="font-medium">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="Watched folders">
        {!isDesktop && (
          <div className="rounded-lg border border-amber-700/70 bg-amber-950/40 p-3 text-sm text-amber-200">
            DEMO MODE — these are virtual sample folders only. The browser cannot browse, add, or scan folders on your laptop.
          </div>
        )}
        {isDesktop && (
          <div className="flex flex-col gap-3 rounded-lg border border-slate-600 bg-slate-900 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-gray-300">
              Native folder selection and scanning are pending compilation and desktop testing; this page does not claim they are available.
            </p>
            <button type="button" disabled className="shrink-0 rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-500 disabled:cursor-not-allowed">
              Select folder (pending)
            </button>
          </div>
        )}
        {folderError && <p role="alert" className="text-sm text-red-300">{folderError}</p>}
        {folderNotice && <p role="status" className="text-sm text-emerald-300">{folderNotice}</p>}
        <div className="space-y-3">
          {folders.length === 0 && <p className="text-sm text-gray-400">No sample folders are currently watched.</p>}
          {folders.map(folder => (
            <article key={folder.id} className="flex flex-col gap-3 rounded-lg border border-slate-700 bg-slate-900/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-100">{folderName(folder.path)}</p>
                <p className="mt-1 break-all text-sm text-gray-400">{folder.path}</p>
                <p className="mt-2 text-xs text-gray-500">
                  Status: {isDesktop ? 'Native integration pending' : 'Virtual sample folder'}
                  {' · '}
                  Last scanned: {folder.last_scanned_at ? new Date(folder.last_scanned_at).toLocaleString() : 'Not scanned'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-gray-300">
                  <input
                    type="radio"
                    name="default-watched-folder"
                    checked={settings.defaultWatchedFolderId === folder.id}
                    onChange={() => updateSettings({ defaultWatchedFolderId: folder.id })}
                  />
                  Default
                </label>
                <button
                  type="button"
                  onClick={() => removeFolder(folder.id)}
                  className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-300 hover:border-red-500 hover:text-red-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
                >
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
        {!isDesktop && (
          <div className="flex flex-wrap gap-2">
            {availableSampleFolders.map(path => (
              <button
                key={path}
                type="button"
                onClick={() => addSampleFolder(path)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-gray-200 hover:border-lavender-400 hover:bg-slate-850 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
              >
                Add sample: {folderName(path)}
              </button>
            ))}
            {availableSampleFolders.length === 0 && <p className="text-sm text-gray-400">All virtual sample folders are already added.</p>}
          </div>
        )}
      </Section>

      <Section title="Organization preferences">
        <label className="block">
          <span className="font-medium text-gray-200">Default destination</span>
          <Description>Used as the starting destination in Organize. It does not move files by itself.</Description>
          <input
            value={settings.defaultDestination}
            onChange={event => updateSettings({ defaultDestination: event.target.value })}
            className="mt-3 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-gray-100 focus:outline-none focus:ring-2 focus:ring-lavender-400"
          />
        </label>
        <fieldset>
          <legend className="font-medium text-gray-200">Category folder structure</legend>
          <Description>These folder names populate each category destination in Organize.</Description>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {categories.map(category => (
              <label key={category.id} className="text-sm text-gray-300">
                {category.name}
                <input
                  value={settings.categoryFolderNames[category.id] ?? category.name}
                  onChange={event => updateSettings({
                    categoryFolderNames: {
                      ...settings.categoryFolderNames,
                      [category.id]: event.target.value,
                    },
                  })}
                  className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-gray-100 focus:outline-none focus:ring-2 focus:ring-lavender-400"
                />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-medium text-gray-200">Duplicate filenames</legend>
          <Description>Rename keeps both files; Skip leaves the conflicting sample move unapplied.</Description>
          <div className="mt-3 flex flex-wrap gap-4">
            {(['rename', 'skip'] as const).map(value => (
              <label key={value} className="flex items-center gap-2 text-gray-300">
                <input
                  type="radio"
                  name="duplicate-handling"
                  checked={settings.duplicateHandling === value}
                  onChange={() => updateSettings({ duplicateHandling: value })}
                />
                {value === 'rename' ? 'Create a safe alternative name' : 'Skip the conflicting file'}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-3 rounded-lg border border-slate-700 p-3">
          <input
            type="checkbox"
            checked={settings.confirmBeforeMove}
            onChange={event => updateSettings({ confirmBeforeMove: event.target.checked })}
          />
          <span>
            <span className="font-medium text-gray-200">Require an extra confirmation after preview</span>
            <Description>The complete preview and an explicit Apply click are always required; this preference adds a final confirmation prompt.</Description>
          </span>
        </label>
      </Section>

      <Section title="Privacy and security">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-gray-300">
          <li>TidyNest is designed as a local-first application.</li>
          <li>Personal files should remain on your computer. Browser demo actions only update virtual sample records.</li>
          <li>Actual desktop file operations require the native Tauri application and remain pending compilation and desktop testing.</li>
          <li>The app provides no automatic file deletion.</li>
          <li>Organization changes require reviewing the plan and an explicit Apply action; the optional extra confirmation is controlled above.</li>
        </ul>
      </Section>

      <Section title="Application information">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <div><dt className="text-sm text-gray-400">Application</dt><dd className="mt-1 font-medium text-gray-100">TidyNest</dd></div>
          <div><dt className="text-sm text-gray-400">Tagline</dt><dd className="mt-1 font-medium text-gray-100">Your files. Their happy place.</dd></div>
          <div><dt className="text-sm text-gray-400">Description</dt><dd className="mt-1 text-sm text-gray-200">A local-first file browsing and organization app.</dd></div>
          <div><dt className="text-sm text-gray-400">Configured version</dt><dd className="mt-1 font-medium text-gray-100">{packageMetadata.version}</dd></div>
          <div><dt className="text-sm text-gray-400">Technology</dt><dd className="mt-1 text-sm text-gray-200">React, TypeScript, Vite, Tailwind CSS 4, Tauri 2 and Rust (native features pending testing)</dd></div>
          <div><dt className="text-sm text-gray-400">Current mode</dt><dd className="mt-1 font-medium text-gray-100">{isDesktop ? 'Desktop' : 'Browser Demo'}</dd></div>
        </dl>
      </Section>
    </div>
  )
}
