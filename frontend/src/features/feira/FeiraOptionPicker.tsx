import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, LockKeyhole, type LucideIcon } from "lucide-react";
import "./feira-options-motion.css";

type Category = "projeto" | "negocio" | "produto";
type FeiraOption<K extends Category> = {
  id: K;
  label: string;
  description: string;
  icon: LucideIcon;
};
type Wipe<K extends Category> = { option: FeiraOption<K>; x: number; y: number };
const NO_MOTION = "(prefers-reduced-motion: reduce)";
const WIPE_DURATION = 660;

function viewportClip(x: number, y: number) {
  const width = document.documentElement.clientWidth || window.innerWidth;
  const height = window.innerHeight;
  return Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) + 12;
}

export default function FeiraOptionPicker<K extends Category>({
  options, disabled, onPick,
}: {
  options: ReadonlyArray<FeiraOption<K>>;
  disabled: boolean;
  onPick: (kind: K) => void;
}) {
  const [wipe, setWipe] = useState<Wipe<K> | null>(null);
  const [radius, setRadius] = useState(0);
  const pending = useRef<Wipe<K> | null>(null);
  const onPickRef = useRef(onPick);
  const disabledRef = useRef(disabled);
  onPickRef.current = onPick;
  disabledRef.current = disabled;

  useEffect(() => {
    if (!wipe) return;
    function complete() {
      if (pending.current !== wipe) return;
      pending.current = null;
      setWipe(null);
      if (!disabledRef.current && wipe) onPickRef.current(wipe.option.id);
    }
    const preferences = window.matchMedia(NO_MOTION);
    if (preferences.matches) {
      complete();
      return;
    }
    const onPreference = () => { if (preferences.matches) complete(); };
    const onResize = () => { if (wipe) setRadius(viewportClip(wipe.x, wipe.y)); };
    const timer = window.setTimeout(complete, WIPE_DURATION);
    preferences.addEventListener("change", onPreference);
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      preferences.removeEventListener("change", onPreference);
      window.removeEventListener("resize", onResize);
    };
  }, [wipe]);

  function pick(option: FeiraOption<K>, button: HTMLButtonElement) {
    if (disabled || pending.current) return;
    if (window.matchMedia(NO_MOTION).matches) {
      onPick(option.id);
      return;
    }
    const box = button.getBoundingClientRect();
    const next = {
      option,
      x: Math.round(box.left + box.width / 2),
      y: Math.round(Math.max(0, Math.min(window.innerHeight, box.top + box.height / 2))),
    };
    pending.current = next;
    setRadius(viewportClip(next.x, next.y));
    setWipe(next);
  }

  return (
    <>
      <div className="feira-options feira-options-themed" aria-busy={Boolean(wipe)}>
        {options.map((option) => {
          const Icon = option.icon;
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              aria-disabled={wipe ? true : undefined}
              data-selected={wipe?.option.id === option.id ? "" : undefined}
              data-feira-theme={option.id}
              className="feira-option feira-option-themed"
              onClick={(event) => pick(option, event.currentTarget)}
            >
              <span className="feira-icon"><Icon size={22} strokeWidth={1.65} aria-hidden={true} /></span>
              <span><strong>{option.label}</strong><small>{option.description}</small></span>
              {disabled ? <LockKeyhole size={16} aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      {wipe ? createPortal(
        <div
          className="feira-category-wipe"
          data-feira-theme={wipe.option.id}
          aria-hidden="true"
          style={{ "--fair-wipe-x": `${wipe.x}px`, "--fair-wipe-y": `${wipe.y}px`, "--fair-wipe-r": `${radius}px` } as CSSProperties}
        >
          <div className="feira-category-flash" />
          <div className="feira-category-paper">
            <div className="feira-category-mark">
              <span><wipe.option.icon size={32} strokeWidth={1.55} aria-hidden={true} /></span>
              <small>Inscrição na feira</small>
              <strong>{wipe.option.label}</strong>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
