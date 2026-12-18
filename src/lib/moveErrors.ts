const MOVE_ERROR_MESSAGES: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /inaccessible|cannot find the file|os error 2/i,
    message:
      'The moved file could not be found at its recorded location — it may have been moved, renamed, or deleted outside TidyNest.',
  },
  {
    pattern: /refusing to overwrite/i,
    message:
      'A file already exists at the target location; the move was refused to avoid overwriting it.',
  },
  {
    pattern: /already exists at the original location/i,
    message:
      'A file already exists where the file would be restored, and the moved file was not found at its recorded destination — it may already be back in place or was moved outside TidyNest.',
  },
  {
    pattern: /outside the selected folder/i,
    message: 'The recorded path is outside the folders currently selected in Settings.',
  },
  {
    pattern: /duplicate undo path/i,
    message: 'This file appears more than once in the undo request and was skipped.',
  },
]

export function describeMoveError(raw: string | null | undefined): string {
  if (!raw) return ''
  for (const { pattern, message } of MOVE_ERROR_MESSAGES) {
    if (pattern.test(raw)) return message
  }
  return raw
}
