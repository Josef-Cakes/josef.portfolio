import type { JourneyDevice, JourneyLink, JourneyPath } from './packetJourney';

type NatDevice = Pick<JourneyDevice, 'id' | 'kind' | 'addresses' | 'config'>;
export type NatFrame = {
  sourceIp: string;
  destinationIp: string;
  change: 'translate-source' | 'restore-destination' | null;
};
export type NatScenario = {
  routerId: string;
  privateIp: string;
  outsideIp: string;
  destinationIp: string;
  frames: NatFrame[];
};

type NatPort = {ip?: string; mask?: string; side?: 'inside' | 'outside'};

function getRouterPorts(config: string[]) {
  const ports = new Map<string, NatPort>();
  let current: NatPort | undefined;

  for (const command of config) {
    const name = command.match(/^interface\s+(\S+)$/)?.[1];
    if (name) {
      current = {};
      ports.set(name, current);
    } else if (command === '!') {
      current = undefined;
    } else if (current) {
      const ip = command.match(/^ip address\s+(\S+)\s+(\S+)/);
      if (ip) {
        current.ip = ip[1];
        current.mask = ip[2];
      }
      if (command === 'ip nat inside') current.side = 'inside';
      if (command === 'ip nat outside') current.side = 'outside';
    }
  }
  return ports;
}

function ipv4Number(address: string) {
  const parts = address.split('.');
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return null;
  return parts.reduce((value, part) => ((value << 8) | Number(part)) >>> 0, 0);
}

function isEligibleAddress(config: string[], list: string, address: string) {
  const source = ipv4Number(address);
  if (source === null) return false;

  for (const command of config) {
    const [keyword, number, action, addressOrType, wildcard] = command.split(/\s+/);
    if (keyword !== 'access-list' || number !== list || (action !== 'permit' && action !== 'deny') || !addressOrType) continue;
    if (addressOrType === 'any') return action === 'permit';

    const network = ipv4Number(addressOrType === 'host' ? wildcard ?? '' : addressOrType);
    const mask = ipv4Number(addressOrType === 'host' ? '0.0.0.0' : wildcard ?? '0.0.0.0');
    if (network !== null && mask !== null && ((source ^ network) & ~mask) === 0) return action === 'permit';
  }
  return false;
}

function portOnLink(link: JourneyLink | undefined, router: string, neighbor: string) {
  if (link?.from === router && link.to === neighbor) return link.fromPort?.toLowerCase();
  if (link?.to === router && link.from === neighbor) return link.toPort?.toLowerCase();
  return undefined;
}

/** Illustrate the saved interface-overload rule for inside PC traffic crossing the NAT boundary. */
export function buildNatScenario(devices: readonly NatDevice[], links: readonly JourneyLink[], path: JourneyPath | null): NatScenario | null {
  if (!path || path.nodes.length !== path.links.length + 1 || path.links.length < 2 || path.natBlock) return null;
  const source = devices.find(device => device.id === path.nodes[0] && device.kind.toLowerCase() === 'pc');
  const destination = devices.find(device => device.id === path.nodes.at(-1));
  const privateIp = source?.addresses?.[0]?.ip;
  const destinationLink = links.find(link => link.id === path.links.at(-1));
  const destinationPort = destination && portOnLink(destinationLink, destination.id, path.nodes.at(-2)!);
  const destinationConfig = destination?.config?.map(command => command.trim().toLowerCase()) ?? [];
  const destinationIp = destinationPort && destination?.kind.toLowerCase() === 'router'
    ? getRouterPorts(destinationConfig).get(destinationPort)?.ip
    : destination?.addresses?.[0]?.ip;
  if (!privateIp || !destinationIp) return null;

  const hopCount = path.links.length;
  for (let index = 1; index < hopCount; index++) {
    const routerId = path.nodes[index];
    const device = devices.find(candidate => candidate.id === routerId && candidate.kind.toLowerCase() === 'router');
    if (!device?.config) continue;

    const incoming = links.find(link => link.id === path.links[index - 1]);
    const outgoing = links.find(link => link.id === path.links[index]);
    const inside = portOnLink(incoming, routerId, path.nodes[index - 1]);
    const outside = portOnLink(outgoing, routerId, path.nodes[index + 1]);
    if (!inside || !outside) continue;

    const config = device.config.map(command => command.trim().toLowerCase());
    const ports = getRouterPorts(config);
    const egress = ports.get(outside);
    if (ports.get(inside)?.side !== 'inside' || egress?.side !== 'outside' || !egress.ip) continue;
    const list = config.map(command => command.match(/^ip nat inside source list\s+(\d+)\s+interface\s+(\S+)\s+overload$/))
      .find(rule => rule?.[2] === outside)?.[1];
    if (!list || !isEligibleAddress(config, list, privateIp)) continue;

    const outsideIp = egress.ip;
    const firstRestoredReply = 2 * hopCount - index;
    const frames = Array.from({length: 2 * hopCount}, (_, hop): NatFrame => {
      if (hop < hopCount) return {
        sourceIp: hop < index ? privateIp : outsideIp,
        destinationIp,
        change: hop === index ? 'translate-source' : null,
      };
      return {
        sourceIp: destinationIp,
        destinationIp: hop < firstRestoredReply ? outsideIp : privateIp,
        change: hop === firstRestoredReply ? 'restore-destination' : null,
      };
    });

    return {routerId, privateIp, outsideIp, destinationIp, frames};
  }
  return null;
}


function hasRouteTo(config: readonly string[], destinationIp: string) {
  const destination = ipv4Number(destinationIp);
  if (destination === null) return false;
  const lines = config.map(command => command.trim().toLowerCase());
  const networks = [...getRouterPorts(lines).values()]
    .filter((port): port is NatPort & {ip:string; mask:string} => Boolean(port.ip && port.mask))
    .map(port => [port.ip, port.mask]);
  for (const line of lines) {
    const route = line.match(/^ip route\s+(\S+)\s+(\S+)\s+\S+/);
    if (route) networks.push([route[1], route[2]]);
  }
  return networks.some(([network, mask]) => {
    const prefix = ipv4Number(network), netmask = ipv4Number(mask);
    return prefix !== null && netmask !== null && (destination & netmask) === (prefix & netmask);
  });
}

/**
 * Stop an outside-initiated request when the saved upstream routing configuration
 * has no route to the selected inside host. This does not model dynamic sessions.
 */
export function buildNatJourney(
  devices: readonly NatDevice[],
  links: readonly JourneyLink[],
  path: JourneyPath | null,
): JourneyPath | null {
  if (!path || path.nodes.length !== path.links.length + 1 || !path.links.length) return path;
  const destination = devices.find(device => device.id === path.nodes.at(-1) && device.kind.toLowerCase() === 'pc');
  const destinationIp = destination?.addresses?.[0]?.ip;
  if (!destinationIp) return path;

  for (let index = 1; index < path.links.length; index++) {
    const router = devices.find(device => device.id === path.nodes[index] && device.kind.toLowerCase() === 'router');
    if (!router?.config) continue;
    const ports = getRouterPorts(router.config.map(command => command.trim().toLowerCase()));
    const before = links.find(link => link.id === path.links[index - 1]);
    const after = links.find(link => link.id === path.links[index]);
    const incoming = portOnLink(before, router.id, path.nodes[index - 1]);
    const outgoing = portOnLink(after, router.id, path.nodes[index + 1]);
    if (!incoming || !outgoing || ports.get(incoming)?.side !== 'outside' || ports.get(outgoing)?.side !== 'inside') continue;

    for (let upstream = 0; upstream < index; upstream++) {
      const device = devices.find(item => item.id === path.nodes[upstream] && item.kind.toLowerCase() === 'router');
      if (!device?.config || hasRouteTo(device.config, destinationIp)) continue;
      const segments = path.links.slice(0, upstream).map((linkId, segment) => ({
        from:path.nodes[segment], to:path.nodes[segment + 1], linkId, phase:'request' as const,
      }));
      segments.push({from:device.id, to:device.id, linkId:path.links[upstream], phase:'request'});
      return {
        nodes:path.nodes.slice(0, upstream + 1),
        links:path.links.slice(0, upstream),
        natBlock:{deviceId:device.id, reason:`${device.id} has no saved route to ${destinationIp}.`, phase:'request', segments},
      };
    }
  }
  return path;
}
