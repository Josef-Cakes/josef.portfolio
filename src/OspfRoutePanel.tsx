import { useId, useState } from 'react';
import type { OspfRoute, OspfScenario } from './ospfScenario';
import './ospf-scenario.css';

type LinkChoice = {id: string; label: string};

export function OspfOutageMarker({x, y}: {x: number; y: number}) {
  return <g className="ospf-outage-marker" transform={`translate(${x} ${y})`} aria-hidden="true">
    <circle r="10"/><path d="M-3.5 -3.5L3.5 3.5M3.5 -3.5L-3.5 3.5"/>
  </g>;
}

export function toggleOspfLink(disabled: ReadonlySet<string>, linkId: string) {
  const next = new Set(disabled);
  if (next.has(linkId)) next.delete(linkId);
  else next.add(linkId);
  return next;
}

export function OspfRoutePanel({scenario, endpoints, links, disabledLinks, onToggle, routeName, onJumpToRing, showAnalogy = true, transitOnly = false}: {
  scenario: OspfScenario;
  endpoints: string;
  links: LinkChoice[];
  disabledLinks: ReadonlySet<string>;
  onToggle: (id: string) => void;
  routeName: (route: OspfRoute) => string;
  onJumpToRing?: () => void;
  showAnalogy?: boolean;
  transitOnly?: boolean;
}) {
  const headingId = useId();
  const [linkId, setLinkId] = useState(links[0].id);
  const link = links.find(item => item.id === linkId)!;
  const action = disabledLinks.has(linkId) ? 'Restore' : 'Turn off';
  const {active, standby, routes} = scenario;
  const status = !active ? 'No route. Restore a link to reconnect.'
    : standby ? active.cost === standby.cost ? 'Both available routes have the same cost.' : `${routeName(active)} is preferred. ${active.cost} is lower than ${standby.cost}.`
      : routes.length > 1 ? `${routeName(active)} is the only available route.` : 'The saved lab has one route between these LANs.';

  return <section className="ospf-route-panel" aria-labelledby={headingId}>
    <div className="ospf-route-heading">
      <h3 id={headingId}>OSPF route choice</h3>
      <span>{endpoints}</span>
    </div>
    <p className="ospf-route-cost-note">{showAnalogy
      ? 'Think of links as toll roads. OSPF adds up the tolls and picks the cheapest open route. When a link goes down, it recalculates using the links still open.'
      : 'Example transit costs. The lowest available total wins.'}</p>
    {transitOnly && <p className="ospf-route-cost-note">Example transit costs use assumed speeds and omit the destination LAN. They are not routing-table metrics.</p>}
    <ul className="ospf-route-candidates">
      {routes.map(route => {
        const isActive = active === route;
        const costs = route.costs.filter(cost => cost > 0);
        const arithmetic = costs.length > 1 ? `${costs.join(' + ')} = ${route.cost}` : String(route.cost);
        return <li key={route.path.links.join(':')} className={isActive ? 'is-active' : route.available ? 'is-backup' : 'is-unavailable'}>
          <strong>{routeName(route)}</strong>
          <span className="ospf-route-total">{arithmetic}</span>
          <span className="ospf-route-tag">{isActive ? 'Active' : route.available ? 'Backup' : 'Down'}</span>
        </li>;
      })}
    </ul>
    <p className="ospf-route-verdict" role="status">{status}</p>
    <div className="ospf-route-controls">
      <label>Link
        <select value={linkId} onChange={event => setLinkId(event.currentTarget.value)}>
          {links.map(item => <option key={item.id} value={item.id}>{item.label}{disabledLinks.has(item.id) ? ' · Down' : ''}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => onToggle(link.id)} aria-label={`${action} ${link.label}`}>{action}</button>
    </div>
    {onJumpToRing && <button type="button" className="ospf-ring-jump" onClick={onJumpToRing}>Jump to the ring example <span aria-hidden="true">↓</span></button>}
  </section>;
}
