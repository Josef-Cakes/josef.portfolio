import { buildPingSegments, findPhysicalPath, type JourneyDevice, type JourneyLink, type JourneyPath, type PingSegment } from './packetJourney';

export const ACL_SERVICES = {
  ping: {label:'Ping (ICMP)', protocol:'icmp'},
  dns: {label:'DNS (UDP/53)', protocol:'udp', port:53},
  http: {label:'HTTP (TCP/80)', protocol:'tcp', port:80},
  https: {label:'HTTPS (TCP/443)', protocol:'tcp', port:443},
} as const;

export type AclService = keyof typeof ACL_SERVICES;
type ScenarioDevice = Pick<JourneyDevice, 'id' | 'kind' | 'config' | 'addresses'>;

export type AclDrop = {
  deviceId: string;
  ingressPort: string;
  aclName: string;
  rule: string;
  phase: PingSegment['phase'];
};

type AclScenario = {
  path: JourneyPath;
  segments: PingSegment[];
  blockedAt: AclDrop | null;
  sourceIp: string;
  destinationIp: string;
};

function ipv4(value: string | undefined) {
  const parts = value?.split('.') ?? [];
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return undefined;
  return parts.reduce((number, part) => ((number << 8) | Number(part)) >>> 0, 0);
}

function addressMatches(tokens: string[], offset: number, address: number) {
  if (tokens[offset] === 'any') return {matches:true, next:offset + 1};
  if (tokens[offset] === 'host') return {matches:ipv4(tokens[offset + 1]) === address, next:offset + 2};
  const network = ipv4(tokens[offset]);
  const wildcard = ipv4(tokens[offset + 1]);
  const matches = network !== undefined && wildcard !== undefined && (address & ~wildcard) === (network & ~wildcard);
  return {matches, next:offset + 2};
}

const namedPorts: Record<string, number> = {domain:53, www:80, https:443};

function ruleMatches(rule: string, service: AclService, source: number, destination: number, destinationPort?: number) {
  const tokens = rule.toLowerCase().split(/\s+/);
  const [action, protocol] = tokens;
  if (action !== 'permit' && action !== 'deny') return false;
  if (protocol !== 'ip' && protocol !== ACL_SERVICES[service].protocol) return false;
  const sourceMatch = addressMatches(tokens, 2, source);
  if (!sourceMatch.matches) return false;
  const destinationMatch = addressMatches(tokens, sourceMatch.next, destination);
  if (!destinationMatch.matches) return false;
  if (destinationMatch.next === tokens.length) return true;
  const [operator, port] = tokens.slice(destinationMatch.next);
  return operator === 'eq' && destinationPort === (namedPorts[port] ?? Number(port));
}

function interfaceLines(device: ScenarioDevice | undefined, port: string | undefined) {
  if (!port) return [];
  const config = device?.config?.map(line => line.trim()) ?? [];
  const start = config.findIndex(line => line.toLowerCase() === `interface ${port.toLowerCase()}`);
  if (start === -1) return [];
  const end = config.findIndex((line, index) => index > start && (line === '!' || /^(interface\s|router\s|ip access-list\s)/i.test(line)));
  return config.slice(start + 1, end === -1 ? undefined : end);
}

function portOn(link: JourneyLink | undefined, deviceId: string) {
  return link?.from === deviceId ? link.fromPort : link?.toPort;
}

function endpointAddress(device: ScenarioDevice | undefined, port: string | undefined) {
  const ipLine = interfaceLines(device, port).find(line => /^ip address\s/i.test(line));
  return ipLine?.split(/\s+/)[2] ?? device?.addresses?.[0]?.ip;
}

function evaluateInbound(
  device: ScenarioDevice | undefined,
  ingressPort: string | undefined,
  phase: PingSegment['phase'],
  service: AclService,
  source: number,
  destination: number,
): AclDrop | null {
  if (!device || !ingressPort) return null;
  const aclName = interfaceLines(device, ingressPort).map(line => line.match(/^ip access-group (\S+) in$/i)?.[1]).find(Boolean);
  if (!aclName) return null;
  const config = device.config?.map(line => line.trim()) ?? [];
  const start = config.findIndex(line => line.toLowerCase() === `ip access-list extended ${aclName.toLowerCase()}`);
  if (start === -1) return null;
  const end = config.findIndex((line, index) => index > start && (line === '!' || /^ip access-list\s/i.test(line)));
  const packet = ACL_SERVICES[service];
  // Service replies target an ephemeral client port. The saved rules test well-known destination ports.
  const destinationPort = phase === 'request' && 'port' in packet ? packet.port : undefined;
  const rule = config.slice(start + 1, end === -1 ? undefined : end)
    .find(line => ruleMatches(line, service, source, destination, destinationPort)) ?? 'Implicit deny';
  if (/^permit\s/i.test(rule)) return null;
  return {deviceId:device.id, ingressPort, aclName, rule, phase};
}

/** Trace the example request and reply through the inbound ACLs in the saved Day 35 snapshot. */
export function buildAclScenario(
  devices: readonly ScenarioDevice[],
  links: readonly JourneyLink[],
  sourceId: string,
  destinationId: string,
  service: AclService,
): AclScenario | null {
  if (sourceId === destinationId) return null;
  const path = findPhysicalPath(devices.map(device => ({...device, label:device.id})), [...links], sourceId, destinationId);
  if (!path) return null;
  const deviceById = new Map(devices.map(device => [device.id, device]));
  const linkById = new Map(links.map(link => [link.id, link]));
  const sourceIp = endpointAddress(deviceById.get(sourceId), portOn(linkById.get(path.links[0]), sourceId));
  const destinationIp = endpointAddress(deviceById.get(destinationId), portOn(linkById.get(path.links[path.links.length - 1]), destinationId));
  if (!sourceIp || !destinationIp) return null;
  const source = ipv4(sourceIp);
  const destination = ipv4(destinationIp);
  if (source === undefined || destination === undefined) return null;

  const segments: PingSegment[] = [];
  for (const segment of buildPingSegments(path)) {
    segments.push(segment);
    const request = segment.phase === 'request';
    const blockedAt = evaluateInbound(deviceById.get(segment.to), portOn(linkById.get(segment.linkId), segment.to), segment.phase, service,
      request ? source : destination, request ? destination : source);
    if (blockedAt) {
      const shownPath = request ? {nodes:path.nodes.slice(0, segments.length + 1), links:path.links.slice(0, segments.length)} : path;
      return {path:shownPath, segments, blockedAt, sourceIp, destinationIp};
    }
  }
  return {path, segments, blockedAt:null, sourceIp, destinationIp};
}
