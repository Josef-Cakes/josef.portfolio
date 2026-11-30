import { findPhysicalPath, type JourneyDevice, type JourneyLink, type JourneyPath } from './packetJourney';

export const HSRP_POWER_DEVICES = ['R1', 'R2', 'SW1', 'SW2', 'SW3', 'SW4'] as const;
export type HsrpPowerDevice = typeof HSRP_POWER_DEVICES[number];

type ScenarioDevice = Pick<JourneyDevice, 'id' | 'kind' | 'gateway' | 'config'>;

type HsrpScenario = {
  gateway: string | null;
  activeRouter: string | null;
  standbyRouter: string | null;
  rootSwitch: string | null;
  alternateLinks: JourneyLink[];
  path: JourneyPath | null;
};

const upstreamRouter = 'R3';

function findGatewayInterface(device: ScenarioDevice, gateway: string) {
  const configuration = device.config?.map(line => line.trim()).join('\n') ?? '';
  for (const section of configuration.split(/^interface\s+/m).slice(1)) {
    const [port, ...commands] = section.split('\n');
    const address = commands.find(command => command.match(/^standby \d+ ip /))?.split(' ');
    if (address?.[3] !== gateway) continue;
    const priority = commands.find(command => command.startsWith(`standby ${address[1]} priority `))?.split(' ')[3];
    return {port, priority:Number(priority ?? 100)};
  }
  return null;
}

function bridgePriority(device: ScenarioDevice) {
  const priority = device.config?.map(line => line.trim().match(/^spanning-tree vlan 1 priority (\d+)$/)).find(Boolean)?.[1];
  return Number(priority ?? 32768);
}

function switchLinkCost(link: JourneyLink) {
  // The saved lab uses Gigabit and Fast Ethernet. Use the default short path costs at their nominal speeds.
  return /^GigabitEthernet/i.test(link.fromPort ?? '') && /^GigabitEthernet/i.test(link.toPort ?? '') ? 4 : 19;
}

function switchTree(switches: readonly ScenarioDevice[], links: readonly JourneyLink[]) {
  const bridgeIds = new Set(switches.map(device => device.id));
  const root = [...switches].sort((a, b) => bridgePriority(a) - bridgePriority(b) || a.id.localeCompare(b.id))[0]?.id ?? null;
  if (!root) return {root, links:[], alternateLinks:[]};

  const interSwitchLinks = links.filter(link => bridgeIds.has(link.from) && bridgeIds.has(link.to));
  const shortest = new Map<string, number>([[root, 0]]);
  const parent = new Map<string, JourneyLink>();
  const unvisited = new Set(bridgeIds);

  // Use a deterministic approximation of the converged VLAN 1 tree. This does not process BPDUs or timers.
  while (unvisited.size) {
    const next = Array.from(unvisited).filter(id => shortest.has(id)).sort((a, b) => shortest.get(a)! - shortest.get(b)! || a.localeCompare(b))[0];
    if (!next) break;
    unvisited.delete(next);
    for (const link of interSwitchLinks) {
      const peer = link.from === next ? link.to : link.to === next ? link.from : null;
      if (!peer || !unvisited.has(peer)) continue;
      const cost = shortest.get(next)! + switchLinkCost(link);
      if (cost >= (shortest.get(peer) ?? Infinity)) continue;
      shortest.set(peer, cost);
      parent.set(peer, link);
    }
  }

  const forwardingLinks = Array.from(parent.values());
  const forwardingIds = new Set(forwardingLinks.map(link => link.id));
  const alternateLinks = interSwitchLinks.filter(link => !forwardingIds.has(link.id));
  return {root, links:forwardingLinks, alternateLinks};
}

/** Resolve a client's gateway and upstream path after the selected failures. */
export function buildHsrpScenario(
  devices: readonly ScenarioDevice[],
  links: readonly JourneyLink[],
  poweredOff: ReadonlySet<string>,
  clientId = 'PC1',
): HsrpScenario {
  const gateway = devices.find(device => device.id === clientId)?.gateway || null;
  const available = devices.filter(device => !poweredOff.has(device.id));
  const liveIds = new Set(available.map(device => device.id));
  const liveLinks = links.filter(link => liveIds.has(link.from) && liveIds.has(link.to));
  const switches = available.filter(device => device.kind.toLowerCase() === 'switch');
  const switchIds = new Set(switches.map(device => device.id));
  const tree = switchTree(switches, liveLinks);
  const local = {id:clientId, label:clientId, kind:'PC'};
  const sourceLinks = liveLinks.filter(link => link.from === clientId ? switchIds.has(link.to) : link.to === clientId && switchIds.has(link.from));
  const candidates = [];

  if (gateway && liveIds.has(clientId)) {
    for (const device of available) {
      if (device.kind.toLowerCase() !== 'router') continue;
      const group = findGatewayInterface(device, gateway);
      if (!group) continue;
      const lanLinks = liveLinks.filter(link => link.from === device.id
        ? link.fromPort === group.port && switchIds.has(link.to)
        : link.to === device.id && link.toPort === group.port && switchIds.has(link.from));
      const lanDevices = [...switches, device].map(node => ({...node, label:node.id}));
      const lanPath = findPhysicalPath([local, ...lanDevices], [...sourceLinks, ...tree.links, ...lanLinks], clientId, device.id);
      if (lanPath) candidates.push({id:device.id, priority:group.priority, lanPath});
    }
  }

  // R1 has preempt enabled in the lab, so restoring it lets the example return to the preferred gateway.
  const [active, standby] = candidates.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const uplink = active && liveLinks.find(link =>
    (link.from === active.id && link.to === upstreamRouter) || (link.to === active.id && link.from === upstreamRouter));
  const path = uplink ? {
    nodes:[...active.lanPath.nodes, upstreamRouter],
    links:[...active.lanPath.links, uplink.id],
  } : null;

  // Playback uses this path both ways. The real return path depends on R3's OSPF routes.
  return {gateway, activeRouter:active?.id ?? null, standbyRouter:standby?.id ?? null, rootSwitch:tree.root, alternateLinks:tree.alternateLinks, path};
}

export function findHsrpPath(
  devices: readonly JourneyDevice[],
  links: readonly JourneyLink[],
  poweredOff: ReadonlySet<string>,
  sourceId: string,
  destinationId: string,
): JourneyPath | null {
  const clientId = sourceId === upstreamRouter ? destinationId : sourceId;
  if ((sourceId === upstreamRouter || destinationId === upstreamRouter) &&
      devices.some(device => device.id === clientId && device.kind.toLowerCase() === 'pc' && device.gateway)) {
    const {path} = buildHsrpScenario(devices, links, poweredOff, clientId);
    if (!path || sourceId === clientId) return path;
    return {nodes:[...path.nodes].reverse(), links:[...path.links].reverse()};
  }

  const availableDevices = devices.filter(device => !poweredOff.has(device.id));
  const availableLinks = links.filter(link => !poweredOff.has(link.from) && !poweredOff.has(link.to));
  const switches = availableDevices.filter(device => device.kind.toLowerCase() === 'switch');
  const tree = switchTree(switches, availableLinks);
  const alternateIds = new Set(tree.alternateLinks.map(link => link.id));
  return findPhysicalPath(availableDevices, availableLinks.filter(link => !alternateIds.has(link.id)), sourceId, destinationId);
}
