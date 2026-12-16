import type { ProposedMove } from '../types'

// Preview items that must not be moved are excluded from the apply request so
// they never appear as failed operations in history. Items without a preview
// status (browser demo mode) are always approvable.
export function isApprovablePreviewMove(move: ProposedMove): boolean {
  return move.preview_status !== 'will_skip' && move.preview_status !== 'failed'
}

export function approvablePreviewMoves(moves: ProposedMove[]): ProposedMove[] {
  return moves.filter(isApprovablePreviewMove)
}
