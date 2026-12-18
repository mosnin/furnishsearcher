import "@/components/messaging.css";

/** Shaped like the inbox: list rows on the left, a quiet thread pane. Pulses once. */
export default function MessagesLoading() {
  return (
    <div className="ds-inbox" data-view="list">
      <div className="ds-inbox-list" role="status" aria-label="Loading messages">
        <div className="ds-inbox-head">
          <h1>Messages</h1>
          <span className="ds-skeleton-line t-skeleton" style={{ width: 210, marginBottom: 12 }} />
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="ds-conversation" aria-hidden="true">
            <span className="ds-avatar t-skeleton" />
            <div>
              <span className="ds-skeleton-line t-skeleton" style={{ width: "45%" }} />
              <span className="ds-skeleton-line t-skeleton" style={{ width: "70%" }} />
              <span className="ds-skeleton-line t-skeleton" style={{ width: "88%" }} />
            </div>
          </div>
        ))}
      </div>
      <div className="ds-thread" aria-hidden="true" />
    </div>
  );
}
