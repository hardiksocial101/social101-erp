// Re-mounts on navigation, so each section eases in instead of snapping.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-rise">{children}</div>;
}
