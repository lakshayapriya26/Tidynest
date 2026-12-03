export function Placeholder({ title }: { title: string }) {
  return (
    <div className="bg-slate-875 rounded-lg shadow-sm border border-slate-700 p-12 text-center">
      <div className="text-6xl mb-4">🚧</div>
      <h2 className="text-2xl font-bold text-gray-50 mb-2">
        {title}
      </h2>
      <p className="text-gray-400">
        This page is coming soon
      </p>
    </div>
  )
}
