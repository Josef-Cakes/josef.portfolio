import { useId, useState } from 'react';
import topology from './data/ospf-topology.json';
import { buildOspfScenario, OSPF_RING_COSTS } from './ospfScenario';
import { labHref } from './portfolioRoutes';
import './HomeOspfDemo.css';

const positions = {
  R1: { x: 44, y: 67 },
  R2: { x: 180, y: 25 },
  R3: { x: 180, y: 109 },
  R4: { x: 316, y: 67 },
};

const points = new Map(Object.entries(positions));
const links = topology.links.filter(link => points.has(link.from) && points.has(link.to));
const outageLink = 'r1-r2';
const connected = buildOspfScenario(links, 'R1', 'R4', OSPF_RING_COSTS);
const afterOutage = buildOspfScenario(links, 'R1', 'R4', OSPF_RING_COSTS, new Set([outageLink]));

export function HomeOspfDemo() {
  const headingId = useId();
  const [linkDown, setLinkDown] = useState(false);
  const { routes, active, standby } = linkDown ? afterOutage : connected;

  return <section className="home-ospf" aria-labelledby={headingId}>
    <div className="home-ospf-heading">
      <h2 id={headingId}>OSPF ring failover</h2>
      <p className="home-ospf-caption">Separate example · Sample link costs</p>
    </div>

    <div className="home-ospf-diagram" aria-hidden="true">
      <svg viewBox="0 0 360 134">
        {links.map(link => {
          const from = points.get(link.from)!;
          const to = points.get(link.to)!;
          const down = linkDown && link.id === outageLink;
          const state = down ? 'down' : active?.path.links.includes(link.id) ? 'active'
            : standby?.path.links.includes(link.id) ? 'backup' : 'idle';
          return <g key={link.id}>
            <line className="home-ospf-link" data-state={state} x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>
            {down && <g className="home-ospf-outage" transform={`translate(${(from.x + to.x) / 2} ${(from.y + to.y) / 2})`}>
              <circle r="10"/>
              <path d="m-3-3 6 6m0-6-6 6"/>
            </g>}
          </g>;
        })}
        {Object.entries(positions).map(([router, { x, y }]) => <g className="home-ospf-router" key={router} transform={`translate(${x} ${y})`}>
          <circle r="17"/>
          <text textAnchor="middle" dominantBaseline="central">{router}</text>
        </g>)}
      </svg>
    </div>

    <ul className="home-ospf-routes" aria-label="Routes from R1 to R4">
      {routes.map(route => {
        const state = active === route ? 'active' : route.available ? 'backup' : 'down';
        return <li key={route.path.nodes[1]} data-state={state}>
          <strong>Via {route.path.nodes[1]}</strong>
          <span>{state === 'active' ? 'Active' : state === 'backup' ? 'Backup' : 'Unavailable'} · Cost {route.cost}</span>
        </li>;
      })}
    </ul>

    <p className="home-ospf-status" role="status">
      {linkDown ? 'R1–R2 is down. OSPF switches to the route via R3.' : 'OSPF picks the lowest-cost available route.'}
    </p>

    <div className="home-ospf-actions">
      <button type="button" onClick={() => setLinkDown(current => !current)}>
        {linkDown ? 'Restore R1–R2' : 'Turn off R1–R2'}
      </button>
      <a href={labHref('ospf-part-three')}>Day 28 lab <span aria-hidden="true">→</span></a>
    </div>
  </section>;
}
