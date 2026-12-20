import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, LockKeyhole, type LucideIcon } from "lucide-react";
import "./feira-options-motion.css";
import "./feira-options-desktop.css";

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

// Larger versions of the three mobile symbols, drawn in each option's own colours.
function OptionArtwork({ category }: { category: Category }) {
  const tint = "var(--fair-theme-glow)";
  const accent = "var(--fair-theme-line)";
  return (
    <svg className="feira-option-art" viewBox="0 0 216 152" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <ellipse cx="108" cy="135" rx={category === "projeto" ? 33 : 69} ry="6" fill={accent} stroke="none" opacity=".18" />
      {category === "projeto" && (
        <>
          <g className="feira-art-detail" stroke={accent} strokeWidth="3.5">
            <path d="M108 6v9m-41 6 8 9M47 63h14m-1 37 12-8m77-71-8 9m28 33h-14m1 37-12-8" />
          </g>
          <path fill={tint} d="M92 104c0-14-20-17-20-44a36 36 0 0 1 72 0c0 27-20 30-20 44Z" />
          <path stroke="#fff" strokeWidth="5" d="M82 59c0-12 9-22 21-25" />
          <path d="M104 104V71c0-13-14-12-14-3 0 6 4 8 11 8h14c7 0 11-2 11-8 0-9-14-10-14 3v33" />
          <path fill={accent} d="M98 119h20a10 10 0 0 1-20 0Z" />
          <rect x="90" y="102" width="36" height="18" rx="7" fill="#fff" />
          <path d="m90 113 36-4" />
        </>
      )}
      {category === "negocio" && (
        <>
          <rect x="57" y="59" width="102" height="71" rx="4" fill={tint} />
          <path fill="white" d="M70 130V84h25v46m13-46h38v30h-38z" />
          <path d="M88 106v4m30-8 8-9m-3 14 11-12m-29 20h44M45 131h126" />
          <g className="feira-art-detail">
            <path fill="#fff" d="M48 60l13-29q1-3 5-3h84q4 0 5 3l13 29v3a12 12 0 0 1-24 0 12 12 0 0 1-24 0 12 12 0 0 1-24 0 12 12 0 0 1-24 0 12 12 0 0 1-24 0Z" />
            <path fill={accent} d="m48 60 13-29q1-3 5-3h14l-8 32v3a12 12 0 0 1-24 0Zm48 0 3-32h18l3 32v3a12 12 0 0 1-24 0Zm48 0-8-32h14q4 0 5 3l13 29v3a12 12 0 0 1-24 0Z" />
            <path d="M48 60h120" />
          </g>
        </>
      )}
      {category === "produto" && (
        <g className="feira-art-detail">
          <path fill={tint} d="M108 20 162 45v61l-54 26-54-26V45Z" />
          <path fill={accent} d="m108 71 54-26v61l-54 26Z" />
          <path fill="var(--fair-theme-wash)" d="m108 20 54 25-54 26-54-26Z" />
          <path fill="#fff" d="m75 35 14-6 53 25v23l-7-2-7 8V61Z" />
          <path d="m66 97 16 8m-16-15 8 4" />
        </g>
      )}
    </svg>
  );
}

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
      <div className="feira-options feira-options-themed" role="group" aria-label="Tipo de exposição" aria-busy={Boolean(wipe)}>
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
              <span className="feira-icon">
                <Icon size={22} strokeWidth={1.65} aria-hidden={true} />
                <OptionArtwork category={option.id} />
              </span>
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
