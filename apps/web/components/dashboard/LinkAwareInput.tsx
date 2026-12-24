"use client";

import { Input } from "glisse";
import { Globe } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";

/**
 * Links in a message: http(s)://…, www.…, or a bare domain on a common TLD
 * (fezy.app/dashboard). Trailing punctuation is left out so "see x.com." works.
 */
const LINK_RE =
  /\b(?:https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.(?:com|app|dev|io|co|ai|net|org|tv|gg|me|xyz|so|sh|ly|to|us|uk|ca|de|fr|in)\b(?:\/[^\s<>"']*)?)/gi;

type Segment = { text: string; link: boolean };

export function splitLinks(value: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of value.matchAll(LINK_RE)) {
    let text = match[0];
    const trailing = text.match(/[.,!?;:)\]]+$/);
    if (trailing) text = text.slice(0, -trailing[0].length);
    const start = match.index ?? 0;
    if (start > last) segments.push({ text: value.slice(last, start), link: false });
    segments.push({ text, link: true });
    last = start + text.length;
  }
  if (last < value.length) segments.push({ text: value.slice(last), link: false });
  return segments;
}

type Box = { left: number; top: number; width: number; height: number };

const MIRRORED_STYLES = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "wordSpacing",
  "lineHeight",
  "paddingLeft",
  "paddingRight",
  "textIndent",
] as const;

type InputProps = ComponentProps<typeof Input>;

/**
 * glisse's Input, plus link highlighting: once the message contains a link a
 * globe shows at the start of the field and the link itself turns blue.
 *
 * An <input> can't style part of its text, so the input's own text goes
 * transparent and a mirror with identical metrics is drawn over it, scrolled
 * in step. The caret and selection still belong to the real input.
 */
export const LinkAwareInput = forwardRef<HTMLInputElement, InputProps>(function LinkAwareInput(
  { value = "", className, ...props },
  forwardedRef,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement);

  const segments = splitLinks(value);
  const hasLink = segments.some((s) => s.link);

  const [box, setBox] = useState<Box | null>(null);
  const [mirror, setMirror] = useState<Record<string, string>>({});

  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    const input = inputRef.current;
    if (!wrap || !input) return;
    const w = wrap.getBoundingClientRect();
    const r = input.getBoundingClientRect();
    const nextBox = { left: r.left - w.left, top: r.top - w.top, width: r.width, height: r.height };
    // Only re-render when something moved, so measuring after every render can't loop.
    setBox((prev) =>
      prev &&
      prev.left === nextBox.left &&
      prev.top === nextBox.top &&
      prev.width === nextBox.width &&
      prev.height === nextBox.height
        ? prev
        : nextBox,
    );
    const cs = getComputedStyle(input);
    const next: Record<string, string> = {};
    for (const key of MIRRORED_STYLES) next[key] = cs[key];
    setMirror((prev) => (MIRRORED_STYLES.every((k) => prev[k] === next[k]) ? prev : next));
  }, []);

  const syncScroll = useCallback(() => {
    const input = inputRef.current;
    const text = textRef.current;
    if (input && text) text.style.transform = `translateX(${-input.scrollLeft}px)`;
  }, []);

  // The globe and the send/mic button shift the input as the message changes,
  // so the overlay is re-measured after every render, not just when a link appears.
  useLayoutEffect(() => {
    if (!hasLink) return;
    measure();
    syncScroll();
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    const input = inputRef.current;
    if (!wrap || !input || !hasLink) return;
    const observer = new ResizeObserver(() => {
      measure();
      syncScroll();
    });
    observer.observe(wrap);
    observer.observe(input);
    const events = ["scroll", "input", "keyup", "keydown", "select", "click", "focus"] as const;
    const onEvent = () => requestAnimationFrame(syncScroll);
    for (const e of events) input.addEventListener(e, onEvent);
    return () => {
      observer.disconnect();
      for (const e of events) input.removeEventListener(e, onEvent);
    };
  }, [hasLink, measure, syncScroll]);

  return (
    <div className={`link-input${hasLink ? " link-input--has-link" : ""}`} ref={wrapRef}>
      <Input
        {...props}
        className={className}
        icon={hasLink ? <Globe aria-hidden="true" className="link-input__globe" size={16} strokeWidth={2.25} /> : props.icon}
        ref={inputRef}
        value={value}
      />
      {hasLink && box ? (
        <div
          aria-hidden="true"
          className="link-input__mirror"
          style={{ ...mirror, left: box.left, top: box.top, width: box.width, height: box.height }}
        >
          <span ref={textRef}>
            {segments.map((s, i) =>
              s.link ? (
                <mark className="link-input__link" key={i}>{s.text}</mark>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
          </span>
        </div>
      ) : null}
    </div>
  );
});
