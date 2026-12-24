// Instant skeleton while the catalog loads (Batch 26): tapping
// "الدورات" in the bottom nav / header now shows feedback
// immediately instead of leaving the previous page frozen.
export default function CatalogLoading() {
  return (
    <div className="student-lesson-page" dir="rtl" aria-hidden="true">
      <div className="student-lesson-shell">
        <div className="lesson-skeleton-line lesson-skeleton-title" />
        <div className="lesson-skeleton-line" style={{ width: "60%" }} />
        <div className="lesson-skeleton-video" />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "75%" }} />
        <div className="lesson-skeleton-video" />
        <div className="lesson-skeleton-line" style={{ width: "85%" }} />
      </div>
    </div>
  );
}
