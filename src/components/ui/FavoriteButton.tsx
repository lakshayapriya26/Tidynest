import { Star } from 'lucide-react'

interface FavoriteButtonProps {
  isFavorite: boolean
  onToggle: () => void
  className?: string
}

export function FavoriteButton({ isFavorite, onToggle, className = '' }: FavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={`rounded-lg p-1 transition-colors hover:bg-blush/60 ${className}`}
      aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
      aria-pressed={isFavorite}
    >
      <Star
        size={18}
        strokeWidth={1.8}
        aria-hidden="true"
        className={isFavorite ? 'fill-[#E8A77E] text-[#C97B4A]' : 'text-taupe'}
      />
    </button>
  )
}
