import { useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

interface ResizeHandleProps {
  label: string;
  orientation: 'vertical' | 'horizontal';
  size: number;
  min: number;
  max: number;
  onResize: (size: number) => void;
  reverse?: boolean;
}

export function ResizeHandle({
  label, orientation, size, min, max, onResize, reverse = false,
}: ResizeHandleProps) {
  function resize(value: number) {
    onResize(Math.max(min, Math.min(max, value)));
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.start = String(orientation === 'vertical' ? event.clientX : event.clientY);
    event.currentTarget.dataset.size = String(size);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const current = orientation === 'vertical' ? event.clientX : event.clientY;
    const delta = current - Number(event.currentTarget.dataset.start);
    resize(Number(event.currentTarget.dataset.size) + (reverse ? -delta : delta));
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const increase = orientation === 'vertical' ? 'ArrowRight' : 'ArrowDown';
    const decrease = orientation === 'vertical' ? 'ArrowLeft' : 'ArrowUp';
    if (event.key === 'Home') resize(min);
    else if (event.key === 'End') resize(max);
    else if (event.key === increase) resize(size + (reverse ? -12 : 12));
    else if (event.key === decrease) resize(size + (reverse ? 12 : -12));
    else return;
    event.preventDefault();
  }

  return <div
    role="separator" aria-label={label} aria-orientation={orientation}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={size} tabIndex={0}
    className={'resize-handle resize-' + orientation}
    onPointerDown={pointerDown} onPointerMove={pointerMove} onKeyDown={keyDown}
    onDoubleClick={() => resize(Math.round((min + max) / 2))}
  />;
}

export function usePanelSize(initial: number, min: number, max: number) {
  const [size, setSize] = useState(initial);
  return [Math.max(min, Math.min(max, size)), setSize] as const;
}
