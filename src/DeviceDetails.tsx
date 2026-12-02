import { useCallback, useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import './device-details.css';

export type DetailsTrigger = HTMLElement | SVGElement;

type DevicePress = {pointerId: number; x: number; y: number; timer: number; target: SVGElement};
type DeviceHandlers = Pick<HTMLAttributes<SVGGElement>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onPointerLeave' | 'onClick' | 'onContextMenu' | 'onKeyDown'>;

const holdDuration = 500;
const movementLimit = 10;

function suppressHoldClick() {
  function disarm() {
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('pointerdown', onPointerDown, true);
  }

  function onClick(event: MouseEvent) {
    if (event.detail === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    disarm();
  }

  function onPointerDown(event: PointerEvent) {
    if (event.isPrimary) disarm();
  }

  // The release click can hit a control in the dialog that opened under the pointer.
  window.addEventListener('click', onClick, true);
  window.addEventListener('pointerdown', onPointerDown, true);
  return disarm;
}

export function useDevicePress(onSelect?: (id: string) => void, onInspect?: (id: string, trigger: SVGElement) => void) {
  const press = useRef<DevicePress | null>(null);
  const consumed = useRef<SVGElement | null>(null);
  const removeHoldClickGuard = useRef<(() => void) | null>(null);
  const inspectEnabled = Boolean(onInspect);
  const cancel = useCallback((pointerId?: number) => {
    const active = press.current;
    if (!active || (pointerId !== undefined && active.pointerId !== pointerId)) return;
    window.clearTimeout(active.timer);
    press.current = null;
  }, []);

  useEffect(() => {
    if (!inspectEnabled) return;
    const clear = () => {
      cancel();
      removeHoldClickGuard.current?.();
      removeHoldClickGuard.current = null;
    };
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('blur', clear);
      clear();
    };
  }, [inspectEnabled, cancel]);

  return (id: string): DeviceHandlers => ({
    onPointerDown(event) {
      if (!onInspect || event.button !== 0) return;
      cancel();
      if (!event.isPrimary) return;
      consumed.current = null;
      const {pointerId, clientX:x, clientY:y, currentTarget:target} = event;
      const timer = window.setTimeout(() => {
        press.current = null;
        consumed.current = target;
        removeHoldClickGuard.current?.();
        removeHoldClickGuard.current = suppressHoldClick();
        onInspect(id, target);
      }, holdDuration);
      press.current = {pointerId, x, y, timer, target};
    },
    onPointerMove(event) {
      const active = press.current;
      if (active?.pointerId !== event.pointerId || Math.hypot(active.x - event.clientX, active.y - event.clientY) <= movementLimit) return;
      consumed.current = active.target;
      cancel(event.pointerId);
    },
    onPointerUp: event => cancel(event.pointerId),
    onPointerCancel: event => cancel(event.pointerId),
    onPointerLeave: event => cancel(event.pointerId),
    onClick(event) {
      if (consumed.current === event.currentTarget && event.detail !== 0) {
        consumed.current = null;
        return;
      }
      onSelect?.(id);
    },
    onContextMenu(event) {
      if (!onInspect) return;
      event.preventDefault();
      const native = event.nativeEvent;
      if (event.button !== 2 || ('pointerType' in native && native.pointerType === 'touch')) return;
      cancel();
      onInspect(id, event.currentTarget);
    },
    onKeyDown(event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === 'Enter' && event.shiftKey && onInspect) {
        onInspect(id, event.currentTarget);
      } else {
        onSelect?.(id);
      }
    },
  });
}

export function DeviceDetailsHint({target, hint = 'Long press a device to show details.', onInspect}: {
  target: string;
  hint?: string;
  onInspect: (trigger: HTMLElement) => void;
}) {
  return <div className="device-details-hint">
    <p>{hint}</p>
    <button type="button" aria-haspopup="dialog" aria-label={`Details for ${target}`} onClick={event => onInspect(event.currentTarget)}>
      Details
    </button>
  </div>;
}

export function DeviceDetailsDialog({label, trigger, onClose, children, contentKey}: {
  label: string;
  trigger: DetailsTrigger;
  onClose: () => void;
  children: ReactNode;
  contentKey?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger.isConnected) trigger.focus({preventScroll:true});
    };
  }, [trigger]);

  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
    closeRef.current?.focus({preventScroll:true});
  }, [contentKey]);

  return <dialog ref={ref} className="device-details-dialog" aria-label={label} onCancel={event => {
    event.preventDefault();
    onClose();
  }}>
    <div className="device-details-dialog-bar">
      <strong>{label}</strong>
      <button ref={closeRef} type="button" onClick={onClose}>Close</button>
    </div>
    {children}
  </dialog>;
}
