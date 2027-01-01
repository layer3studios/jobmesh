// FILE: src/components/seeker/common/ListSkeleton.tsx
// Rows that hold the place of a list while it loads.
export default function ListSkeleton({ rowCount = 4, rowHeight = 64, label = 'Loading' }: { rowCount?: number; rowHeight?: number; label?: string }) {
  return (
    <div className="ct-skeleton" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rowCount }, (_, index) => (
        <div key={index} className="skeleton" style={{ height: rowHeight, borderRadius: 11, opacity: 1 - index * 0.15 }} />
      ))}
    </div>
  );
}
