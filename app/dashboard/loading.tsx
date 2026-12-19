// Instant skeleton while the dashboard loads (Batch 16).
export default function DashboardLoading() {
  return (
    <div className="student-lesson-page" dir="rtl" aria-hidden="true">
      <div className="student-lesson-shell">
        <div className="lesson-skeleton-line lesson-skeleton-title" />
        <div className="lesson-skeleton-line" style={{ width: "55%" }} />
        <div className="lesson-skeleton-video" />
        <div className="lesson-skeleton-line" />
        <div className="lesson-skeleton-line" style={{ width: "80%" }} />
        <div className="lesson-skeleton-line" style={{ width: "65%" }} />
      </div>
    </div>
  );
}
