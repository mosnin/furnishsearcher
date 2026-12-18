import { Panel } from "@/components/ui-system/primitives";
import styles from "./profile.module.css";

/** The profile page's shape while the account loads. Neutral, static blocks. */
export function ProfileSkeleton() {
  return (
    <div className="ds-page" role="status" aria-label="Loading your profile…">
      <header className="ds-page-header">
        <div className="flex flex-col gap-2">
          <span
            className="ds-skeleton t-skeleton"
            style={{ width: 96, height: 22 }}
          />
          <span
            className="ds-skeleton t-skeleton"
            style={{ width: 260, height: 14 }}
          />
        </div>
      </header>
      <Panel>
        <div className={`ds-widget-body flex items-center gap-5 ${styles.panelBody}`}>
          <span
            className="ds-skeleton t-skeleton shrink-0"
            style={{ width: 96, height: 96, borderRadius: "50%" }}
          />
          <div className="flex flex-1 flex-col gap-2">
            <span
              className="ds-skeleton t-skeleton"
              style={{ width: 160, height: 16 }}
            />
            <span
              className="ds-skeleton t-skeleton"
              style={{ width: "100%", maxWidth: 320, height: 5 }}
            />
          </div>
        </div>
      </Panel>
      <Panel>
        <div className={`ds-widget-body grid gap-3 sm:grid-cols-3 ${styles.panelBody}`}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <span
                className="ds-skeleton t-skeleton"
                style={{ width: 72, height: 12 }}
              />
              <span
                className="ds-skeleton t-skeleton"
                style={{ width: "100%", height: 32, borderRadius: 8 }}
              />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
