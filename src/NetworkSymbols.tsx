import './network-symbols.css';

export function isSwitch(kind: string) {
  return kind.toLowerCase().includes('switch');
}

export function NetworkDeviceIcon({kind, className}: {kind: string; className: string}) {
  const type = kind.toLowerCase();
  let symbol;

  if (type === 'pc') {
    symbol = <><rect x="-10" y="-9" width="20" height="15" rx="2"/><path d="M-5 11h10M0 6v5"/></>;
  } else if (type === 'server') {
    symbol = <><rect x="-10" y="-11" width="20" height="22" rx="2"/><path d="M-6-5h12M-6 0h12M-6 5h12"/></>;
  } else if (isSwitch(kind)) {
    symbol = <><rect x="-15" y="-10" width="30" height="20" rx="2"/><path d="M-10-4H9M6-7l3 3-3 3M10 4H-9m3-3-3 3 3 3"/></>;
  } else {
    symbol = <><circle r="14"/><path d="M0-2v-8m-3 3 3-3 3 3M2 0h8M7-3l3 3-3 3M0 2v8m-3-3 3 3 3-3M-2 0h-8m3-3-3 3 3 3"/></>;
  }

  return <g className={className} aria-hidden="true">{symbol}</g>;
}

export function NetworkLegend({hasServer = false}: {hasServer?: boolean}) {
  const kinds = hasServer ? ['Router', 'Switch', 'PC', 'Server'] : ['Router', 'Switch', 'PC'];
  return <div className="network-legend" role="group" aria-label="Topology symbols">
    {kinds.map(kind => <span className="network-legend-item" key={kind}>
      <svg viewBox="-18 -18 36 36" aria-hidden="true"><NetworkDeviceIcon kind={kind} className="network-legend-icon"/></svg>
      {kind}
    </span>)}
  </div>;
}
