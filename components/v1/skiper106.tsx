"use client";

// Skiper UI 106 · https://skiper-ui.com/registry/skiper106.json
// Share the registry's measuring span and spring between the active native
// inputs. Forms keep their original DOM, event handlers, refs and autofill.
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Field = HTMLInputElement | HTMLTextAreaElement;
const spring = { stiffness: 500, damping: 30, mass: 0.5 };
const supported = /^(text|password|email|url|tel|search|number)$/;

export function Skiper106() {
  const [field, setField] = useState<Field | null>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    // A software keyboard can pan the visual viewport independently of
    // fixed elements. Let the field paint its own caret and selection handles.
    if (navigator.maxTouchPoints > 0 || window.matchMedia("(any-pointer: coarse)").matches) return;
    const sync = () => {
      const el = document.activeElement;
      setField(el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLInputElement && supported.test(el.type)) ? el : null);
    };
    sync();
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    return () => {
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
    };
  }, []);
  return field && !reduced ? <SmoothInput input={field} /> : null;
}

export function SmoothInput({ input }: { input: Field }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const caretX = useMotionValue(0);
  const caretOpacity = useMotionValue(0);
  const springCaretX = useSpring(caretX, spring);

  useLayoutEffect(() => {
    const container = containerRef.current!;
    const measureSpan = measureRef.current!;
    const multiline = input instanceof HTMLTextAreaElement;
    const PASSWORD_CHAR = navigator.userAgent.match(/firefox|fxios/i) ? "\u25CF" : "\u2022";
    const native = () => {
      input.removeAttribute("data-smooth-caret");
      caretOpacity.set(0);
    };
    let raf = 0;
    let composing = false;
    let lastLine: number | undefined;
    // Email and number inputs don't expose selectionStart. Only follow the
    // end when it is unambiguous, and immediately hand back a mid-field edit.
    let atEnd = !input.value;
    const syncMeasureSpan = (styles: CSSStyleDeclaration) => {
      // Match the actual masked glyph at the field's computed size.
      const fontSize = styles.fontSize;
      measureSpan.style.font = [styles.fontStyle, styles.fontWeight, fontSize, styles.fontFamily].join(" ");
      measureSpan.style.letterSpacing = styles.letterSpacing;
      measureSpan.style.fontFeatureSettings = styles.fontFeatureSettings;
      measureSpan.style.fontVariationSettings = styles.fontVariationSettings;
      measureSpan.style.textTransform = styles.textTransform;
      measureSpan.style.lineHeight = styles.lineHeight;
    };
    const updateCaretFromInput = () => {
      raf = 0;
      if (document.activeElement !== input || input.readOnly || input.disabled ||
          composing || (input.selectionStart == null && !atEnd && input.value) ||
          input.selectionStart !== input.selectionEnd || window.matchMedia("(forced-colors: active)").matches) {
        return native();
      }
      const styles = getComputedStyle(input);
      const rect = input.getBoundingClientRect();
      if (!rect.width || rect.bottom < 0 || rect.top > innerHeight || styles.direction === "rtl" ||
          !["start", "left", "-webkit-auto"].includes(styles.textAlign)) return native();
      const caretIndex = input.selectionStart ?? input.value.length;
      // Never mirror a password, even in an invisible element.
      const prefix = input.type === "password"
        ? PASSWORD_CHAR.repeat(caretIndex) : input.value.slice(0, caretIndex);
      if (/[\u0590-\u08ff]/.test(prefix)) return native();
      const px = (value: string) => parseFloat(value) || 0;
      const paddingLeft = px(styles.paddingLeft);
      const maxX = input.clientWidth - px(styles.paddingRight);
      const fontSize = px(styles.fontSize);
      const height = Math.round(fontSize * 1.05);
      syncMeasureSpan(styles);
      measureSpan.style.width = multiline ? (maxX - paddingLeft) + "px" : "max-content";
      measureSpan.style.whiteSpace = multiline ? "pre-wrap" : "pre";
      measureSpan.style.overflowWrap = styles.overflowWrap;
      measureSpan.style.wordBreak = styles.wordBreak;
      const lineHeight = px(styles.lineHeight) || fontSize * 1.2;
      let caretPosition: number;
      let line = 0;
      if (multiline) {
        const marker = document.createElement("span");
        marker.textContent = "\u200b";
        measureSpan.replaceChildren(prefix, marker, input.value.slice(caretIndex));
        caretPosition = marker.offsetLeft + paddingLeft - input.scrollLeft;
        line = Math.round(marker.offsetTop / lineHeight);
      } else {
        measureSpan.textContent = prefix;
        const absoluteWidth = prefix.length ? measureSpan.offsetWidth + paddingLeft : paddingLeft;
        caretPosition = absoluteWidth - input.scrollLeft;
      }
      // Let the browser handle scrolling, including mobile selection handles.
      const top = multiline
        ? px(styles.paddingTop) + line * lineHeight + (lineHeight - height) / 2 - input.scrollTop
        : (input.clientHeight - height) / 2;
      if (caretPosition < paddingLeft - 1 || caretPosition > maxX + 2 ||
          top < -1 || top + height > input.clientHeight + 1) return native();
      const y = rect.top + input.clientTop + top;
      const x = rect.left + input.clientLeft;
      const front = document.elementFromPoint(x + caretPosition, y + height / 2);
      if (front !== input) return native();
      Object.assign(container.style, {
        left: x + "px", top: y + "px", height: height + "px", width: input.clientWidth + "px",
        color: styles.color,
      });
      const nextX = Math.min(caretPosition, maxX);
      caretX.set(nextX);
      if (line !== lastLine || !caretOpacity.get()) springCaretX.jump(nextX);
      lastLine = line;
      caretOpacity.set(1);
      input.setAttribute("data-smooth-caret", "");
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(updateCaretFromInput); };
    const composeStart = () => { composing = true; native(); };
    const composeEnd = () => { composing = false; schedule(); };
    const reposition = () => { atEnd = false; schedule(); };
    const key = (e: Event) => {
      const k = (e as KeyboardEvent).key;
      if (k === "End") atEnd = true;
      else if (/^(Arrow|Home|Delete)/.test(k)) atEnd = false;
      schedule();
    };
    const onInput = () => { if (!input.value) atEnd = true; schedule(); };
    const events = new AbortController();
    const opts = { signal: events.signal, passive: true };
    input.addEventListener("compositionstart", composeStart, opts);
    input.addEventListener("compositionend", composeEnd, opts);
    input.addEventListener("pointerdown", reposition, opts);
    input.addEventListener("keydown", key, opts);
    input.addEventListener("input", onInput, opts);
    input.addEventListener("blur", native, opts);
    document.addEventListener("selectionchange", schedule, opts);
    document.addEventListener("scroll", schedule, { ...opts, capture: true });
    document.addEventListener("animationend", schedule, opts);
    document.addEventListener("transitionend", schedule, opts);
    document.fonts.addEventListener("loadingdone", schedule, opts);
    window.visualViewport?.addEventListener("scroll", schedule, opts);
    window.visualViewport?.addEventListener("resize", schedule, opts);
    window.addEventListener("resize", schedule, opts);
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(input);
    updateCaretFromInput();
    return () => {
      events.abort();
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      native();
      measureSpan.textContent = "";
    };
  }, [input, caretOpacity, caretX, springCaretX]);

  return (
    <div ref={containerRef} className="getaway-caret" aria-hidden>
      <span ref={measureRef} className="getaway-caret-measure" />
      <motion.div className="getaway-caret-ink" style={{ x: springCaretX, opacity: caretOpacity }} />
    </div>
  );
}
