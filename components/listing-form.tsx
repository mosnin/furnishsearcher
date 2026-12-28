"use client";

import { forwardRef, type ReactNode } from "react";
import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import { CaretDown, Check, X } from "@phosphor-icons/react";
import { ActionLink, CheckField } from "@/components/ui-system/primitives";
import { cn } from "@/lib/utils";
import { amenityLabel } from "@/lib/search-options";
import styles from "./listing-form.module.css";

/**
 * Shared building blocks of the landlord listing forms (new listing wizard and
 * the edit page). Dashboard vocabulary only: `ds-field` labels at 12/500 above
 * `ds-input` controls, 8px controls, a 720px column, sentence-case labels and
 * one button shape (`ds-button`). The 3px step segments are Getaway's wizard
 * progress, kept from the onboarding flow.
 */

export function ListingFormShell({
  eyebrow,
  title,
  description,
  step,
  steps,
  closeHref,
  closeLabel = "Close",
  headingRef,
  notice,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  step: number;
  steps: number;
  closeHref: string;
  closeLabel?: string;
  headingRef?: React.Ref<HTMLHeadingElement>;
  notice?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.top}>
          <div>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
              {title}
            </h1>
            {description && <p className={styles.intro}>{description}</p>}
          </div>
          <ActionLink variant="ghost" href={closeHref} className={styles.close}>
            <X size={14} />
            {closeLabel}
          </ActionLink>
        </header>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Listing setup"
          aria-valuemin={1}
          aria-valuemax={steps}
          aria-valuenow={step}
          aria-valuetext={`Step ${step} of ${steps}`}
        >
          {Array.from({ length: steps }, (_, index) => (
            <span key={index} data-active={index < step} />
          ))}
        </div>
        {notice}
        <section className={cn("ds-panel", styles.panel)}>
          <div key={step} className={cn(styles.step, "t-content-reveal")}>
            {children}
          </div>
        </section>
        <footer className={styles.navigation}>{footer}</footer>
      </div>
    </div>
  );
}

/** A labelled control. The label sits above the control in sentence case. */
export function Field({
  label,
  hint,
  optional,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("ds-field", styles.field, className)}>
      <span>
        {label}
        {optional && <span className={styles.optional}> (optional)</span>}
      </span>
      {children}
      {hint && <small className={styles.hint}>{hint}</small>}
    </label>
  );
}

/** A Base UI select styled as `ds-input`, labelled for screen readers. */
export function ChoiceField({
  label,
  value,
  onValueChange,
  options,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("ds-field", styles.field, className)}>
      <span>{label}</span>
      <Select.Root
        value={value || null}
        onValueChange={(next) => onValueChange(next ?? "")}
        items={options}
      >
        <Select.Trigger
          aria-label={label}
          className="ds-input ds-select-trigger"
        >
          <Select.Value placeholder={placeholder} />
          <Select.Icon>
            <CaretDown size={12} />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <div className="furnish-ui ds-portal">
            <Select.Positioner
              sideOffset={5}
              alignItemWithTrigger={false}
              className="ds-positioner"
            >
              <Select.Popup className={cn("ds-popup", styles.popup)}>
                <Select.List>
                  {options.map((option) => (
                    <Select.Item
                      key={option.value}
                      value={option.value}
                      className="ds-option"
                    >
                      <Select.ItemIndicator>
                        <Check size={12} />
                      </Select.ItemIndicator>
                      <Select.ItemText>{option.label}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </div>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

/** A setting row: title and description on the left, a switch on the right. */
export function ToggleRow({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.toggle}>
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <Switch.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="ds-switch t-toggle"
      >
        <Switch.Thumb className="ds-switch-thumb t-toggle-thumb" />
      </Switch.Root>
    </label>
  );
}

export function AmenityGrid({
  options,
  selected,
  onToggle,
}: {
  options: readonly string[];
  selected: string[];
  onToggle: (amenity: string) => void;
}) {
  return (
    <fieldset className={styles.amenities}>
      <legend>Amenities</legend>
      <div>
        {options.map((amenity) => (
          <CheckField
            key={amenity}
            checked={selected.includes(amenity)}
            onCheckedChange={() => onToggle(amenity)}
          >
            {amenityLabel(amenity)}
          </CheckField>
        ))}
      </div>
    </fieldset>
  );
}

/** A titled group inside a step, with an optional muted description. */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(styles.section, className)}>
      <header>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </header>
      {children}
    </section>
  );
}

/** Two equal columns on wide screens, one on narrow ones. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

/** Bordered group for one repeated entry (a room, a fee, a photo). */
export const ItemCard = forwardRef<
  HTMLDivElement,
  { children: ReactNode; className?: string }
>(function ItemCard({ children, className }, ref) {
  return (
    <div ref={ref} className={cn(styles.item, className)}>
      {children}
    </div>
  );
});

/** Muted helper copy at 12px. */
export function FormNote({
  children,
  role,
}: {
  children: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <p className={styles.note} role={role}>
      {children}
    </p>
  );
}

/** Read-only summary list for the last step. */
export function ReviewList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className={styles.review}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export { styles as listingFormStyles };
