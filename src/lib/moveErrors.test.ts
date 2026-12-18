import { describe, expect, it } from 'vitest'
import { describeMoveError } from './moveErrors'

describe('describeMoveError', () => {
  it('humanizes a missing moved file', () => {
    expect(
      describeMoveError('Moved file is inaccessible: The system cannot find the file specified. (os error 2)'),
    ).toBe(
      'The moved file could not be found at its recorded location — it may have been moved, renamed, or deleted outside TidyNest.',
    )
  })

  it('humanizes overwrite refusals', () => {
    expect(describeMoveError('Original destination conflict: refusing to overwrite')).toContain(
      'already exists at the target location',
    )
    expect(describeMoveError('Destination changed after preview; refusing to overwrite')).toContain(
      'already exists at the target location',
    )
  })

  it('humanizes the already-at-original-location undo error', () => {
    expect(
      describeMoveError(
        'Moved file is missing and a file already exists at the original location; the restore was not attempted',
      ),
    ).toContain('may already be back in place')
  })

  it('humanizes out-of-scope paths', () => {
    expect(describeMoveError('Moved file is outside the selected folders')).toContain(
      'outside the folders currently selected',
    )
  })

  it('humanizes duplicate undo paths', () => {
    expect(describeMoveError('Duplicate undo path; refusing to move a file more than once')).toContain(
      'more than once',
    )
  })

  it('passes unknown errors through unchanged', () => {
    expect(describeMoveError('Cannot create destination folder: access denied')).toBe(
      'Cannot create destination folder: access denied',
    )
  })

  it('handles empty input', () => {
    expect(describeMoveError(null)).toBe('')
    expect(describeMoveError(undefined)).toBe('')
    expect(describeMoveError('')).toBe('')
  })
})
