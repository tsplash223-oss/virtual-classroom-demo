function formatCaptionTime(value) {
  if (!value) return "Now";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Now" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function CurrentCaptionOverlay({ caption, language }) {
  return (
    <section className="classroom-caption-overlay" aria-live="polite">
      <div className="classroom-caption-meta">
        <span className="student-caption-language">{language || caption?.language || "English"}</span>
        <span>
          {caption?.translationUnavailable
            ? "Translation temporarily unavailable"
            : caption?.translationPending
              ? "Translation pending"
              : "Live translated captions"}
        </span>
      </div>
      <p>{caption?.text || "Translated instructor captions will appear here."}</p>
    </section>
  );
}

export function CaptionHistory({ history = [], studentView = false }) {
  return (
    <section className={`caption-history-panel ${studentView ? "student-caption-history" : ""}`}>
      <div className="caption-history-heading">
        <div><span className="live-dot" /><h2>Caption History</h2></div>
        <span>{history.length} captions</span>
      </div>
      {history.length ? (
        <div className="caption-history-list">
          {[...history].reverse().map((item) => (
            <article key={item.id}>
              <div><strong>{item.language}</strong><time>{formatCaptionTime(item.createdAt)}</time></div>
              <p>{item.text}</p>
              {item.translationUnavailable && (
                <small className="translation-unavailable-badge">
                  Translation temporarily unavailable
                </small>
              )}
              {item.translationPending && <small>Translation pending</small>}
              {item.sourceText && <small>Instructor: {item.sourceText}</small>}
            </article>
          ))}
        </div>
      ) : (
        <p className="caption-history-empty">Caption history will build as the instructor speaks or translates.</p>
      )}
    </section>
  );
}
