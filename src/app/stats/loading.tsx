/** instant skeleton while the dynamic stats page computes its aggregates -
 *  the layout (header, backdrop) paints first, the numbers slot in after.
 *  Decorative only: aria-hidden, pulse disabled under reduced motion. */
export default function StatsLoading() {
  return (
    <div aria-hidden className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="h-3 w-40 animate-pulse rounded bg-white/[0.08] motion-reduce:animate-none" />
      <div className="mt-5 h-9 w-3/4 max-w-md animate-pulse rounded bg-white/[0.08] motion-reduce:animate-none" />
      <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.04] motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="mt-4 h-40 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.04] motion-reduce:animate-none" />
    </div>
  );
}
