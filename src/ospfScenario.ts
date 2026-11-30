import type { JourneyLink, JourneyPath } from './packetJourney';

type LinkCost = number | {fromTo: number; toFrom: number};
type OspfLinkCosts = Readonly<Record<string, LinkCost>>;

export type OspfRoute = {
  path: JourneyPath;
  cost: number;
  costs: number[];
  available: boolean;
};

export type OspfScenario = {
  routes: OspfRoute[];
  active: OspfRoute | null;
  standby: OspfRoute | null;
};

// The reference diagram specifies no interface costs. Use symmetric example costs to make the choice visible.
export const OSPF_RING_COSTS = {
  'r1-r2':10,
  'r2-r4':10,
  'r1-r3':20,
  'r3-r4':20,
} satisfies OspfLinkCosts;

// Transit-only illustrative metrics. Assume 1.544 Mb/s serial and Cisco's 100 Mb/s reference bandwidth.
// The SW3 broadcast segment counts the outgoing router interface only, not the cable into the next router.
export const OSPF_DAY28_COSTS = {
  'link-1':64,
  'link-4':{fromTo:1, toFrom:0},
  'link-5':{fromTo:1, toFrom:0},
  'link-6':{fromTo:0, toFrom:1},
  'link-7':1,
} satisfies OspfLinkCosts;

type Hop = {node: string; link: string; cost: number};

/** Compare the possible paths in the small lab diagram using the supplied example metrics. */
export function buildOspfScenario(
  links: readonly JourneyLink[],
  source: string,
  destination: string,
  linkCosts: OspfLinkCosts,
  disabledLinks: ReadonlySet<string> = new Set(),
): OspfScenario {
  const adjacency = new Map<string, Hop[]>();
  function connect(from: string, hop: Hop) {
    const neighbors = adjacency.get(from) ?? [];
    neighbors.push(hop);
    adjacency.set(from, neighbors);
  }

  for (const link of links) {
    const cost = linkCosts[link.id] ?? 0;
    connect(link.from, {node:link.to, link:link.id, cost:typeof cost === 'number' ? cost : cost.fromTo});
    connect(link.to, {node:link.from, link:link.id, cost:typeof cost === 'number' ? cost : cost.toFrom});
  }

  const routes: OspfRoute[] = [];
  function visit(node: string, nodes: string[], linksTaken: string[], costs: number[]) {
    if (node === destination) {
      routes.push({
        path:{nodes, links:linksTaken},
        cost:costs.reduce((sum, cost) => sum + cost, 0),
        costs,
        available:linksTaken.every(link => !disabledLinks.has(link)),
      });
      return;
    }
    for (const next of adjacency.get(node) ?? []) {
      if (!nodes.includes(next.node)) visit(next.node, [...nodes, next.node], [...linksTaken, next.link], [...costs, next.cost]);
    }
  }

  if (source !== destination) visit(source, [source], [], []);
  routes.sort((first, second) => first.cost - second.cost);
  const [active, standby] = routes.filter(route => route.available);
  return {routes, active:active ?? null, standby:standby ?? null};
}
