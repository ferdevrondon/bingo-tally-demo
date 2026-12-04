import { Skeleton } from "@/components/ui/skeleton"

// What a route shows while its server data loads (loading.tsx): a heading line
// and a few blocks, so the page doesn't look frozen when navigating.
export function PageSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="flex flex-col gap-6 px-4 py-4 lg:px-6"
      role="status"
      aria-busy="true"
      aria-label="Cargando"
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    </div>
  )
}
