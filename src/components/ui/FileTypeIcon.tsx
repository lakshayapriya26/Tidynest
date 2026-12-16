import {
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  type LucideIcon,
} from 'lucide-react'

interface FileTypeIconProps {
  extension?: string | null
  size?: 'sm' | 'md' | 'lg'
}

const extensionIconMap: Record<string, LucideIcon> = {
  jpg: FileImage, jpeg: FileImage, png: FileImage, webp: FileImage, gif: FileImage, bmp: FileImage, svg: FileImage, heic: FileImage,
  mp4: FileVideo, mov: FileVideo, webm: FileVideo, mkv: FileVideo, avi: FileVideo,
  mp3: FileAudio, wav: FileAudio, m4a: FileAudio, ogg: FileAudio, flac: FileAudio,
  pdf: FileText,
  doc: FileText, docx: FileText, txt: FileText, md: FileText, rtf: FileText,
  xls: FileSpreadsheet, xlsx: FileSpreadsheet, csv: FileSpreadsheet,
  zip: FileArchive, rar: FileArchive, '7z': FileArchive, tar: FileArchive, gz: FileArchive,
}

const tileStyles: Record<string, string> = {
  image: 'bg-sage-light/70 text-sage-deep',
  video: 'bg-beige text-[#8A6D3B]',
  audio: 'bg-blush text-[#96655C]',
  document: 'bg-sage-light/50 text-muted',
  archive: 'bg-line text-muted',
  other: 'bg-line/70 text-muted',
}

function kindFor(extension?: string | null): keyof typeof tileStyles {
  const ext = extension?.toLowerCase() ?? ''
  const icon = extensionIconMap[ext]
  if (icon === FileImage) return 'image'
  if (icon === FileVideo) return 'video'
  if (icon === FileAudio) return 'audio'
  if (icon === FileArchive) return 'archive'
  if (icon === FileText || icon === FileSpreadsheet) return 'document'
  return 'other'
}

const sizeClasses = {
  sm: { tile: 'h-8 w-8 rounded-lg', icon: 16 },
  md: { tile: 'h-11 w-11 rounded-xl', icon: 22 },
  lg: { tile: 'h-14 w-14 rounded-2xl', icon: 28 },
}

/** pastel tile with a meaningful Lucide file-type icon */
export function FileTypeIcon({ extension, size = 'md' }: FileTypeIconProps) {
  const ext = extension?.toLowerCase() ?? ''
  const Icon = extensionIconMap[ext] ?? File
  const kind = kindFor(extension)
  const dims = sizeClasses[size]
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${dims.tile} ${tileStyles[kind]}`}
      title={extension ? `.${extension}` : 'file'}
    >
      <Icon size={dims.icon} strokeWidth={1.8} aria-hidden="true" />
    </span>
  )
}
