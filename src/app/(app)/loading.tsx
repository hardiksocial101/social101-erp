// Shown the instant a link is clicked, while the next page's data is fetched.
export default function Loading() {
  const block = "animate-pulse rounded-2xl bg-muted";
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <div className="space-y-2">
        <div className={`${block} h-8 w-52`} />
        <div className={`${block} h-4 w-72 max-w-full`} />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${block} h-28`} />
        ))}
      </div>
      <div className={`${block} h-72`} />
    </div>
  );
}
