export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-inset" />
          <div className="h-4 w-80 rounded-md bg-inset" />
        </div>
        <div className="h-10 w-40 rounded-lg bg-inset" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-5">
            <div className="h-3 w-28 rounded bg-inset" />
            <div className="mt-3 h-7 w-16 rounded bg-inset" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="h-5 w-40 rounded bg-inset" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 w-full rounded-lg bg-inset" />
          ))}
        </div>
      </div>
    </div>
  );
}
export function FormSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-44 rounded-lg bg-inset" />
        <div className="h-4 w-72 rounded-md bg-inset" />
      </div>
      <div className="space-y-4 rounded-xl border border-line bg-surface p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-inset" />
          ))}
        </div>
        <div className="h-24 w-full rounded-lg bg-inset" />
        <div className="h-10 w-32 rounded-lg bg-inset" />
      </div>
    </div>
  );
}
export function RoomSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <div className="space-y-2">
          <div className="h-3 w-40 rounded bg-inset" />
          <div className="h-6 w-56 rounded bg-inset" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded-lg bg-inset" />
          <div className="h-8 w-28 rounded-lg bg-inset" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-56 rounded-xl border border-line bg-surface lg:col-span-5" />
        <div className="aspect-video rounded-xl border border-line bg-surface lg:col-span-7" />
      </div>
    </div>
  );
}
export function ReportSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-2xl border border-line bg-surface" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 rounded-xl border border-line bg-surface" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-40 rounded-xl border border-line bg-surface" />
        <div className="h-40 rounded-xl border border-line bg-surface" />
      </div>
    </div>
  );
}
