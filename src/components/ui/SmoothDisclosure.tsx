import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

export interface SmoothDisclosureProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  testId?: string;
  children: ReactNode;
}

/**
 * Apple-inspired smooth expandable section / dropdown using GPU-accelerated
 * CSS grid-row animation (zero layout thrash, keyboard-accessible, reduced-motion safe).
 */
export function SmoothDisclosure({
  title,
  subtitle,
  defaultOpen = false,
  testId,
  children,
}: SmoothDisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div
      className={`bsg-disclosure ${open ? "is-open" : ""}`}
      data-testid={testId}
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        className="bsg-disclosure-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid={testId ? `${testId}-trigger` : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="bsg-disclosure-title-wrap">
          <span className="bsg-disclosure-title">{title}</span>
          {subtitle && <span className="bsg-disclosure-subtitle">{subtitle}</span>}
        </span>
        <ChevronDown size={18} className="bsg-disclosure-chevron" aria-hidden="true" />
      </button>

      <div
        id={panelId}
        role="region"
        aria-hidden={!open}
        className="bsg-disclosure-panel"
      >
        <div className="bsg-disclosure-panel-inner">
          <div className="bsg-disclosure-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
