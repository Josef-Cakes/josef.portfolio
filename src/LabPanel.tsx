import { useState, type ReactNode } from 'react';
import { DeviceDetailsDialog } from './DeviceDetails';

export function LabPanelButton({label, title = label, iconOnly = false, children}: {
  label: string;
  title?: string;
  iconOnly?: boolean;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const close = () => setTrigger(null);
  return <>
    <button type="button" className={iconOnly ? 'lab-panel-button lab-info-button' : 'lab-panel-button'}
      aria-haspopup="dialog" aria-label={label} title={iconOnly ? label : undefined}
      onClick={event => setTrigger(event.currentTarget)}>
      {iconOnly ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/><path d="M12 11v6" strokeLinecap="round"/><circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none"/>
      </svg> : label}
    </button>
    {trigger && <DeviceDetailsDialog label={title} trigger={trigger} onClose={close}>
      <div className="lab-panel-content">{typeof children === 'function' ? children(close) : children}</div>
    </DeviceDetailsDialog>}
  </>;
}
