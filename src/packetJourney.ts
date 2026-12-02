export type JourneyDevice = {
  id: string;
  label: string;
  kind: string;
  gateway?: string;
  addresses?: {ip: string; mask: string}[];
  config?: string[];
};

export type JourneyLink = {
  id: string;
  from: string;
  to: string;
  fromPort?: string;
  toPort?: string;
  media?: string;
};

export type JourneyPath = {
  nodes: string[];
  links: string[];
  vlanRouting?: {deviceId: string; sourceVlan: number; destinationVlan: number};
  vlanBlock?: {
    linkId: string;
    vlan: number;
    atNode: string;
    phase: 'request' | 'reply';
    segments: PingSegment[];
  };
  natBlock?: {
    deviceId: string;
    reason: string;
    phase: 'request';
    segments: PingSegment[];
  };
  acl?: {
    service: string;
    segments: PingSegment[];
    blockedAt: {deviceId: string; ingressPort: string; aclName: string; rule: string; phase: 'request' | 'reply'} | null;
  };
};
export type JourneyStep = {deviceId: string; title: string; description: string; connection: string};
export type PingEndpoints = {sourceId: string | null; destinationId: string | null};
export type PingSegment = {from: string; to: string; linkId: string; phase: 'request' | 'reply'};
export const PACKET_TRANSITION_MS = 500;

export function isPingEndpoint(device: JourneyDevice) {
  return ['pc', 'router', 'server'].includes(device.kind.toLowerCase()) || Boolean(device.addresses?.length);
}

export function selectPingEndpoint(
  endpoints: PingEndpoints,
  id: string | null,
  role: keyof PingEndpoints = endpoints.sourceId ? 'destinationId' : 'sourceId',
): PingEndpoints {
  const other = role === 'sourceId' ? 'destinationId' : 'sourceId';
  if (endpoints[role] === id || (id !== null && endpoints[other] === id)) return endpoints;
  return {...endpoints, [role]:id};
}

export function buildPingSegments(path: JourneyPath | null): PingSegment[] {
  if (path?.acl) return path.acl.segments;
  if (path?.vlanBlock) return path.vlanBlock.segments;
  if (path?.natBlock) return path.natBlock.segments;
  if (!path || path.links.length === 0 || path.nodes.length !== path.links.length + 1) return [];
  const request: PingSegment[] = path.links.map((linkId, index) => ({from:path.nodes[index], to:path.nodes[index + 1], linkId, phase:'request'}));
  const reply: PingSegment[] = [...request].reverse().map(segment => ({from:segment.to, to:segment.from, linkId:segment.linkId, phase:'reply'}));
  return [...request, ...reply];
}

function ipv4Number(value: string): number | null {
  const parts = value.split('.');
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return null;
  return parts.reduce((result, part) => ((result << 8) | Number(part)) >>> 0, 0);
}

function interfaceAddress(device: JourneyDevice | undefined, port: string | undefined): string | undefined {
  if (!device || !port) return undefined;
  let inInterface = false;
  for (const line of device.config ?? []) {
    const interfaceMatch = line.trim().match(/^interface\s+(\S+)$/i);
    if (interfaceMatch) inInterface = interfaceMatch[1].toLowerCase() === port.toLowerCase();
    else if (inInterface) {
      const addressMatch = line.trim().match(/^ip address\s+(\d+\.\d+\.\d+\.\d+)\s+\d+\.\d+\.\d+\.\d+/i);
      if (addressMatch) return addressMatch[1];
    }
  }
  return undefined;
}

export function findPhysicalPath(devices: JourneyDevice[], links: JourneyLink[], source: string, target: string, preferredNodes?: readonly string[]): JourneyPath | null {
  const byId = new Map(devices.map(device => [device.id, device]));
  if (!byId.has(source) || !byId.has(target)) return null;

  const sourceIndex = preferredNodes?.indexOf(source) ?? -1;
  const targetIndex = preferredNodes?.indexOf(target) ?? -1;
  if (preferredNodes && sourceIndex !== -1 && targetIndex !== -1) {
    const segment = preferredNodes.slice(Math.min(sourceIndex, targetIndex), Math.max(sourceIndex, targetIndex) + 1);
    if (sourceIndex > targetIndex) segment.reverse();
    const preferredLinks = segment.slice(0, -1).map((id, index) => links.find(link =>
      (link.from === id && link.to === segment[index + 1]) || (link.to === id && link.from === segment[index + 1]))?.id);
    const validDevices = segment.every((id, index) => {
      const device = byId.get(id);
      return Boolean(device) && (index === 0 || index === segment.length - 1 || !['pc', 'server'].includes(device!.kind.toLowerCase()));
    });
    if (validDevices && preferredLinks.every((id): id is string => Boolean(id))) return {nodes: segment, links: preferredLinks};
  }

  const queue = [source];
  const visited = new Set(queue);
  const previous = new Map<string, {node: string; link: string}>();
  for (let index = 0; index < queue.length && !visited.has(target); index++) {
    const current = queue[index];
    for (const link of links) {
      const next = link.from === current ? link.to : link.to === current ? link.from : null;
      if (!next || visited.has(next)) continue;
      const device = byId.get(next);
      if (!device || (next !== target && ['pc', 'server'].includes(device.kind.toLowerCase()))) continue;
      visited.add(next);
      previous.set(next, {node: current, link: link.id});
      queue.push(next);
    }
  }
  if (!visited.has(target)) return null;

  const path: JourneyPath = {nodes: [target], links: []};
  for (let current = target; current !== source;) {
    const entry = previous.get(current)!;
    path.nodes.unshift(entry.node);
    path.links.unshift(entry.link);
    current = entry.node;
  }
  return path;
}

type VlanPort = {mode: 'access' | 'trunk'; vlans: number[]};

function savedVlanPorts(device: JourneyDevice) {
  const ports = new Map<string, VlanPort>();
  let port: string | undefined;
  for (const command of device.config ?? []) {
    const line = command.trim().toLowerCase();
    const nextPort = line.match(/^interface\s+(\S+)$/)?.[1];
    if (nextPort || line === '!') port = nextPort;
    if (!port) continue;
    const access = line.match(/^switchport access vlan (\d+)$/)?.[1];
    if (access) ports.set(port, {mode:'access', vlans:[Number(access)]});
    const trunk = line.match(/^switchport trunk allowed vlan ([\d,]+)$/)?.[1];
    if (trunk) ports.set(port, {mode:'trunk', vlans:trunk.split(',').map(Number)});
  }
  return ports;
}

function savedVlanLinks(
  devices: JourneyDevice[],
  links: JourneyLink[],
  trunkOverrides?: ReadonlyMap<string, ReadonlySet<number>>,
) {
  const pcs = new Set(devices.filter(device => device.kind.toLowerCase() === 'pc').map(device => device.id));
  const ports = new Map(devices.map(device => [device.id, savedVlanPorts(device)]));
  const accessVlans = new Map<string, number>();
  const vlansByLink = new Map<string, number[]>();
  for (const link of links) {
    const from = ports.get(link.from)?.get(link.fromPort?.toLowerCase() ?? '');
    const to = ports.get(link.to)?.get(link.toPort?.toLowerCase() ?? '');
    const fromPc = pcs.has(link.from);
    const toPc = pcs.has(link.to);
    if (fromPc !== toPc) {
      const switchPort = fromPc ? to : from;
      if (switchPort?.mode !== 'access') continue;
      accessVlans.set(fromPc ? link.from : link.to, switchPort.vlans[0]);
      vlansByLink.set(link.id, switchPort.vlans);
    } else if (from && to && from.mode === to.mode) {
      const override = from.mode === 'trunk' ? trunkOverrides?.get(link.id) : undefined;
      vlansByLink.set(link.id, override ? [...override] : from.vlans.filter(vlan => to.vlans.includes(vlan)));
    }
  }
  return {accessVlans, vlansByLink};
}

export function getAccessVlans(devices: JourneyDevice[], links: JourneyLink[]) {
  return savedVlanLinks(devices, links).accessVlans;
}

export function getVlanTrunks(devices: JourneyDevice[], links: JourneyLink[]) {
  const ports = new Map(devices.map(device => [device.id, savedVlanPorts(device)]));
  return links.flatMap(link => {
    const from = ports.get(link.from)?.get(link.fromPort?.toLowerCase() ?? '');
    const to = ports.get(link.to)?.get(link.toPort?.toLowerCase() ?? '');
    if (from?.mode !== 'trunk' || to?.mode !== 'trunk') return [];
    return [{
      linkId:link.id,
      from:link.from,
      to:link.to,
      fromPort:link.fromPort,
      toPort:link.toPort,
      defaultVlans:from.vlans.filter(vlan => to.vlans.includes(vlan)),
    }];
  });
}

// Day 18 replay uses the access VLANs, enabled trunk VLANs, and matching gateway interfaces in the saved config.
export function findVlanPath(
  devices: JourneyDevice[],
  links: JourneyLink[],
  source: string,
  target: string,
  trunkOverrides?: ReadonlyMap<string, ReadonlySet<number>>,
): JourneyPath | null {
  const from = devices.find(device => device.id === source);
  const to = devices.find(device => device.id === target);
  if (from?.kind.toLowerCase() !== 'pc' || to?.kind.toLowerCase() !== 'pc') return findPhysicalPath(devices, links, source, target);

  const {accessVlans, vlansByLink} = savedVlanLinks(devices, links, trunkOverrides);
  const sourceVlan = accessVlans.get(source);
  const destinationVlan = accessVlans.get(target);
  if (sourceVlan === undefined || destinationVlan === undefined) return null;

  const linksOn = (vlan: number) => links.filter(link => vlansByLink.get(link.id)?.includes(vlan));
  const sourceLinks = linksOn(sourceVlan);
  if (sourceVlan === destinationVlan) return findPhysicalPath(devices, sourceLinks, source, target);
  if (!from.gateway || !to.gateway) return null;

  const gateway = devices.find(device => device.config?.some(line => line.trim().toLowerCase() === 'ip routing')
    && interfaceAddress(device, `Vlan${sourceVlan}`) === from.gateway
    && interfaceAddress(device, `Vlan${destinationVlan}`) === to.gateway);
  if (!gateway) return null;

  const outbound = findPhysicalPath(devices, sourceLinks, source, gateway.id);
  const inbound = findPhysicalPath(devices, linksOn(destinationVlan), gateway.id, target);
  if (!outbound || !inbound) return null;
  return {
    nodes: [...outbound.nodes, ...inbound.nodes.slice(1)],
    links: [...outbound.links, ...inbound.links],
    vlanRouting: {deviceId:gateway.id, sourceVlan, destinationVlan},
  };
}

/**
 * Illustrate the first trunk restriction along a path supported by the saved lab.
 * One link policy represents the effective allowed VLANs at both trunk ends.
 * The last zero-distance segment places the blocked frame at the egress switch.
 */
export function findVlanJourney(
  devices: JourneyDevice[],
  links: JourneyLink[],
  source: string,
  target: string,
  allowedByLink: ReadonlyMap<string, ReadonlySet<number>>,
): JourneyPath | null {
  const accessVlans = getAccessVlans(devices, links);
  const sourceVlan = accessVlans.get(source);
  const destinationVlan = accessVlans.get(target);
  const trunks = getVlanTrunks(devices, links);
  const allAccessVlans = new Set(accessVlans.values());
  const permissive = new Map(trunks.map(trunk => [trunk.linkId, allAccessVlans]));
  const candidate = findVlanPath(devices, links, source, target, permissive);
  if (!candidate) return null;

  const trunkById = new Map(trunks.map(trunk => [trunk.linkId, trunk]));
  const gatewayIndex = candidate.vlanRouting
    ? candidate.nodes.indexOf(candidate.vlanRouting.deviceId)
    : candidate.nodes.findIndex(id => devices.find(device => device.id === id)?.config?.some(line => line.trim().toLowerCase() === 'ip routing'));
  const request: PingSegment[] = [];
  for (let index = 0; index < candidate.links.length; index++) {
    const linkId = candidate.links[index];
    const from = candidate.nodes[index], to = candidate.nodes[index + 1];
    const trunk = trunkById.get(linkId);
    const vlan = sourceVlan === destinationVlan ? sourceVlan
      : sourceVlan === undefined ? destinationVlan
      : destinationVlan === undefined ? sourceVlan
      : index < gatewayIndex ? sourceVlan : destinationVlan;
    if (trunk && vlan !== undefined) {
      const allowed = allowedByLink.get(linkId) ?? new Set(trunk.defaultVlans);
      if (!allowed.has(vlan)) {
        request.push({from, to:from, linkId, phase:'request'});
        return {
          nodes:candidate.nodes.slice(0, index + 1),
          links:candidate.links.slice(0, index),
          vlanBlock:{linkId, vlan, atNode:from, phase:'request', segments:request},
        };
      }
    }
    request.push({from, to, linkId, phase:'request'});
  }
  return candidate;
}

export function describeVlanPlayback(
  path: JourneyPath | null,
  segment: PingSegment | undefined,
  vlans: ReadonlyMap<string, number>,
  complete: boolean,
): string | undefined {
  if (!path || !segment) return;
  const source = path.nodes[0], destination = path.nodes[path.nodes.length - 1];
  const sourceVlan = vlans.get(source), destinationVlan = vlans.get(destination);
  if (sourceVlan === undefined || destinationVlan === undefined) return;

  const gateway = path.vlanRouting?.deviceId;
  if (complete) return gateway
    ? `Reply via ${gateway} · VLAN ${destinationVlan} → ${sourceVlan}.`
    : `The reply stayed in VLAN ${sourceVlan}.`;

  const request = segment.phase === 'request';
  const sender = request ? source : destination, receiver = request ? destination : source;
  const fromVlan = request ? sourceVlan : destinationVlan, toVlan = request ? destinationVlan : sourceVlan;
  if (segment.from === sender) return gateway
    ? `${sender} sends to its VLAN ${fromVlan} gateway.`
    : `${sender} sends within VLAN ${fromVlan}.`;
  if (segment.from === gateway) return `${gateway} routes VLAN ${fromVlan} → VLAN ${toVlan}.`;
  if (segment.to === receiver) return `${segment.from} forwards within VLAN ${toVlan}.`;

  // The saved host paths use the SW1–SW2 trunk for the intermediate switching hop.
  return `The trunk carries VLAN ${fromVlan} traffic.`;
}

export function buildJourneySteps(devices: JourneyDevice[], links: JourneyLink[], path: JourneyPath): JourneyStep[] {
  const byId = new Map(devices.map(device => [device.id, device]));
  const byLink = new Map(links.map(link => [link.id, link]));
  const label = (id: string) => byId.get(id)?.label ?? id;
  const targetId = path.nodes[path.nodes.length - 1];
  const targetLink = byLink.get(path.links[path.links.length - 1]);
  const targetPort = targetLink?.from === targetId ? targetLink.fromPort : targetLink?.toPort;
  const targetAddress = interfaceAddress(byId.get(targetId), targetPort);
  const describeConnection = (from: string, to: string, link: JourneyLink) => {
    const fromPort = link.from === from ? link.fromPort : link.toPort;
    const toPort = link.from === to ? link.fromPort : link.toPort;
    return `${label(from)}${fromPort ? ` · ${fromPort}` : ''} → ${label(to)}${toPort ? ` · ${toPort}` : ''}`;
  };

  return path.nodes.map((id, index) => {
    const device = byId.get(id)!;
    const type = device.kind.toLowerCase();
    const isLast = index === path.nodes.length - 1;
    const outgoing = byLink.get(path.links[index]);
    const incoming = byLink.get(path.links[index - 1]);
    const connection = outgoing
      ? describeConnection(id, path.nodes[index + 1], outgoing)
      : incoming ? describeConnection(path.nodes[index - 1], id, incoming) : '';
    let title: string;
    let description: string;

    if (index === 0) {
      title = `${device.label} prepares the packet`;
      const sourceAddress = device.addresses?.[0];
      const sourceIp = sourceAddress ? ipv4Number(sourceAddress.ip) : null;
      const mask = sourceAddress ? ipv4Number(sourceAddress.mask) : null;
      const destinationIp = targetAddress ? ipv4Number(targetAddress) : null;
      const knownSubnets = sourceIp != null && mask != null && destinationIp != null;
      const gateway = device.gateway ? `its configured gateway (${device.gateway})` : 'a configured default gateway';
      if (knownSubnets) {
        const sameSubnet = (sourceIp & mask) === (destinationIp & mask);
        description = `${device.label} (${sourceAddress!.ip}) sees that ${label(targetId)}’s ${targetAddress} is on ${sameSubnet ? 'the same subnet. It sends directly to that address' : `a different subnet. It uses ${gateway} as the next hop`}.`;
      } else {
        description = `${device.label} compares the router's destination IP with its subnet mask. If it is local, the PC sends directly; otherwise it sends to ${gateway}.`;
      }
      description += ' On Ethernet it checks its ARP cache or uses Address Resolution Protocol (ARP) to find the next hop’s MAC address, then places the IP packet in a frame.';
    } else if (isLast) {
      title = `${device.label} receives the packet`;
      description = `If the destination IP ${targetAddress ? `is ${targetAddress} on ${device.label}` : `belongs to ${device.label}`} and its rules permit the traffic, the router handles the packet locally. An ICMP echo reply also needs a permitted, working return path.`;
    } else if (type.includes('layer 3 switch')) {
      title = `${device.label} can switch or route`;
      description = `${device.label} can bridge within a VLAN or route between VLANs. If it acts as the gateway, it checks the destination IP and selects an outgoing interface. VLAN, routing, and port state determine whether forwarding happens.`;
    } else if (type.includes('switch')) {
      title = `${device.label} forwards the frame`;
      description = `${device.label} learns the source MAC address and looks up the destination MAC. If the destination is unknown, it can flood the frame to other eligible ports in the same VLAN. VLAN and Spanning Tree Protocol (STP) state affect which links can forward.`;
    } else {
      title = `${device.label} routes toward the destination`;
      const linkDetail = outgoing?.media?.toLowerCase() === 'serial'
        ? 'This serial link uses its configured serial framing rather than Ethernet ARP.'
        : 'On Ethernet, it uses ARP when it needs the next hop’s MAC address and builds a new frame.';
      const nat = device.config?.some(line => /ip nat inside source/i.test(line))
        ? ' For matching traffic crossing from inside to outside, its saved NAT/PAT rule can translate the source.' : '';
      description = `${device.label} checks the destination IP and applicable access rules. If a route exists and traffic is permitted, it reduces the IPv4 time to live (TTL) and forwards through the chosen interface. ${linkDetail}${nat}`;
    }
    return {deviceId: id, title, description, connection};
  });
}
