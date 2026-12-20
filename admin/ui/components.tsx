/* =============================================================
 * Reusable pieces used on every page:
 *   Select        → designed dropdown (keyboard friendly)
 *   Drawer        → side panel for editing (full screen on phones)
 *   Modal         → centered box (e.g. a message's details)
 *   ConfirmDialog → "are you sure?" box
 *   Switch, StatusBadge, EmptyState, Field, ThemeToggle
 * ============================================================= */

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Moon, Sun, X } from "lucide-react";
import { ENQUIRY_STATUS_LABELS, type EnquiryStatus } from "../../shared/enquiries";
import type { Theme } from "./theme";

/* ---------- Select ---------- */

export type Option<T extends string> = { value: T; label: string; hint?: string; icon?: ReactNode };

type SelectProps<T extends string> = {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  label?: string;
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
  align?: "left" | "right";
  id?: string;
};

export function Select<T extends string>({ value, options, onChange, label, size = "md", className = "", disabled, align = "left", id }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<"down" | "up">("down");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const autoId = useId();
  const listId = `${id ?? autoId}-list`;

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  // Open upwards when there isn't room below (e.g. near the bottom on phones)
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const needed = Math.min(290, options.length * 36 + 12);
    setPlacement(window.innerHeight - rect.bottom < needed && rect.top > needed ? "up" : "down");
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const openMenu = () => {
    setActive(selectedIndex);
    setOpen(true);
  };
  const choose = (index: number) => {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`select ${size === "sm" ? "sm" : ""} ${className}`.trim()}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span className="value">
          {selected?.icon}
          {selected?.label ?? "Choose…"}
        </span>
        <ChevronDown className="chev" aria-hidden />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          className={`select-menu ${placement} ${align === "right" ? "align-right" : ""}`}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              role="option"
              data-index={index}
              aria-selected={option.value === value}
              className={`select-option ${index === active ? "active" : ""}`}
              onPointerEnter={() => setActive(index)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(index)}
            >
              {option.icon}
              <span>
                {option.label}
                {option.hint && <span className="muted"> · {option.hint}</span>}
              </span>
              {option.value === value && <Check className="check" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Drawer ---------- */

type DrawerProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  /** While true, Escape / backdrop clicks don't close it (e.g. saving) */
  locked?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  as?: "div" | "form";
  onSubmit?: (e: React.FormEvent) => void;
};

/** Open drawers, newest last: only the top one reacts to Escape. */
const drawerStack: symbol[] = [];

export function Drawer({ title, subtitle, onClose, locked, footer, children, as = "div", onSubmit }: DrawerProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [token] = useState(() => Symbol("drawer"));

  useEffect(() => {
    drawerStack.push(token);
    return () => {
      const i = drawerStack.indexOf(token);
      if (i >= 0) drawerStack.splice(i, 1);
    };
  }, [token]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked && !e.defaultPrevented && drawerStack[drawerStack.length - 1] === token) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, onClose, token]);

  const Panel = as;
  return createPortal(
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <Panel
        ref={panelRef as never}
        className="drawer"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onSubmit={onSubmit}
        noValidate={as === "form" ? true : undefined}
      >
        <header className="drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2>{title}</h2>
            {subtitle && <div className="sub">{subtitle}</div>}
          </div>
          <button type="button" className="btn icon ghost" onClick={onClose} disabled={locked} aria-label="Close">
            <X />
          </button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-foot">{footer}</footer>}
      </Panel>
    </div>,
    document.body,
  );
}

/* ---------- Confirm dialog ---------- */

export type ConfirmRequest = {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [busy, onClose]);

  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <div className="dialog-body">
          <h2 id="confirm-title">{request.title}</h2>
          <p>{request.message}</p>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`btn ${request.danger ? "danger" : "primary"}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await request.onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Working…" : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Small pieces ---------- */

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden />
      <span>{label}</span>
    </label>
  );
}

export function StatusBadge({ status }: { status: EnquiryStatus }) {
  return <span className={`badge ${status}`}>{ENQUIRY_STATUS_LABELS[status]}</span>;
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function ThemeToggle({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <div className="theme-toggle" role="group" aria-label="Theme">
      <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>
        <Moon /> Navy
      </button>
      <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>
        <Sun /> Light
      </button>
    </div>
  );
}

/* ---------- Date + time ---------- */

/** Native date picker + 30-minute time dropdown → "YYYY-MM-DDTHH:mm" */
export function DateTimeInput({
  value,
  onChange,
  id,
  invalid,
  times,
}: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  invalid?: boolean;
  /** "HH:mm" options; the current time is added if it isn't one of them */
  times: readonly string[];
}) {
  const date = value.slice(0, 10);
  const time = value.slice(11, 16) || "10:00";
  const options = (times.includes(time) ? times : [...times, time].sort()).map((t) => ({ value: t, label: timeText(t) }));
  return (
    <div className="datetime">
      <input
        id={id}
        className="input"
        type="date"
        value={date}
        aria-invalid={invalid || undefined}
        onChange={(e) => e.target.value && onChange(`${e.target.value}T${time}`)}
      />
      <Select value={time} options={options} onChange={(t) => onChange(`${date}T${t}`)} label="Time" />
    </div>
  );
}

function timeText(hhmm: string) {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/* ---------- Modal (centered box) ---------- */

export function Modal({
  title,
  subtitle,
  onClose,
  locked,
  footer,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  locked?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [token] = useState(() => Symbol("modal"));

  useEffect(() => {
    drawerStack.push(token);
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    boxRef.current?.focus({ preventScroll: true });
    return () => {
      const i = drawerStack.indexOf(token);
      if (i >= 0) drawerStack.splice(i, 1);
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, [token]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked && !e.defaultPrevented && drawerStack[drawerStack.length - 1] === token) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, onClose, token]);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <div ref={boxRef} className="modal" role="dialog" aria-modal="true" tabIndex={-1}>
        <header className="drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2>{title}</h2>
            {subtitle && <div className="sub">{subtitle}</div>}
          </div>
          <button type="button" className="btn icon ghost" onClick={onClose} disabled={locked} aria-label="Close">
            <X />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="drawer-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
