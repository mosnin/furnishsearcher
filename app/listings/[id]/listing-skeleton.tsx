/**
 * Loading state shaped like the property page: the five-photo gallery, the
 * heading, owner row and first sections, and the sticky booking card. Each
 * block pulses once (`t-skeleton`); one status label speaks for the page.
 */
export function ListingSkeleton() {
  return (
    <div className="public-detail w-property">
      <div
        className="public-detail-inner w-property-skeleton"
        role="status"
        aria-label="Loading rental…"
      >
        <div className="w-property-skeleton-gallery" aria-hidden>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="t-skeleton" />
          ))}
        </div>
        <div className="w-property-columns" aria-hidden>
          <div className="w-property-main">
            <span
              className="w-skeleton-block t-skeleton"
              style={{ width: 180, height: 16 }}
            />
            <span
              className="w-skeleton-block t-skeleton"
              style={{ width: "62%", height: 28, marginTop: 12 }}
            />
            <span
              className="w-skeleton-block t-skeleton"
              style={{ width: 220, height: 16, marginTop: 14 }}
            />
            <div className="w-property-skeleton-owner">
              <span className="t-skeleton" />
              <div>
                <span
                  className="w-skeleton-block t-skeleton"
                  style={{ width: 160, height: 15 }}
                />
                <span
                  className="w-skeleton-block t-skeleton"
                  style={{ width: 110, height: 13, marginTop: 8 }}
                />
              </div>
            </div>
            <div className="w-property-skeleton-section">
              <span
                className="w-skeleton-block t-skeleton"
                style={{ width: 210, height: 22 }}
              />
              <span
                className="w-skeleton-block t-skeleton"
                style={{ height: 14, marginTop: 22 }}
              />
              <span
                className="w-skeleton-block t-skeleton"
                style={{ height: 14, marginTop: 10 }}
              />
              <span
                className="w-skeleton-block t-skeleton"
                style={{ width: "70%", height: 14, marginTop: 10 }}
              />
            </div>
            <div className="w-property-skeleton-section">
              <span
                className="w-skeleton-block t-skeleton"
                style={{ width: 140, height: 22 }}
              />
              <div className="w-property-skeleton-amenities">
                {Array.from({ length: 6 }, (_, i) => (
                  <span
                    key={i}
                    className="w-skeleton-block t-skeleton"
                    style={{ height: 18 }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="w-property-aside">
            <span className="w-property-skeleton-booking t-skeleton" />
          </div>
        </div>
      </div>
    </div>
  );
}
