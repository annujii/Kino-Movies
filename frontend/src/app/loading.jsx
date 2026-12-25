export default function Loading() {
  return (
    <div className="page-shell pt-28 pb-16 space-y-8 animate-fade-in">
      <div className="h-9 w-56 rounded-full skeleton-shimmer" />
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-2.5 gap-y-4 sm:gap-x-4 sm:gap-y-7">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="space-y-2 sm:space-y-3">
            <div className="aspect-[2/3] w-full rounded-[10px] sm:rounded-[14px] skeleton-shimmer" />
            <div className="h-4 sm:h-5 w-3/4 rounded skeleton-shimmer" />
            <div className="h-3 sm:h-3.5 w-1/2 rounded skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  );
}
