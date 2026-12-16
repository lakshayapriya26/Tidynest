import { Construction } from 'lucide-react'

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-12 text-center shadow-card">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-beige text-[#8A6D3B]">
        <Construction size={26} strokeWidth={1.6} aria-hidden="true" />
      </div>
      <h2 className="mb-2 text-2xl font-bold text-ink">
        {title}
      </h2>
      <p className="text-muted">
        This page is coming soon
      </p>
    </div>
  )
}
