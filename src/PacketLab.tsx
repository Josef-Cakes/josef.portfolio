import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { isSwitch, NetworkDeviceIcon, NetworkLegend } from './NetworkSymbols';
import { LabQuickCheck } from './LabMission';
import { DeviceDetailsDialog, useDevicePress, type DetailsTrigger } from './DeviceDetails';
import { LabPanelButton } from './LabPanel';
import { HsrpFailover } from './HsrpFailover';
import { PacketEnvelope, PacketJourneyPlayback, PacketJourneySetup, usePacketJourney, type PacketJourney } from './PacketJourney';
import { findPhysicalPath, findVlanJourney, getAccessVlans, getVlanTrunks } from './packetJourney';
import { buildHsrpScenario, findHsrpPath, HSRP_POWER_DEVICES } from './hsrpScenario';
import { ACL_SERVICES, buildAclScenario, type AclService } from './aclScenario';
import { buildNatJourney, buildNatScenario } from './natScenario';
import { buildOspfScenario, OSPF_DAY28_COSTS } from './ospfScenario';
import { OspfOutageMarker, OspfRoutePanel, toggleOspfLink } from './OspfRoutePanel';
import { OspfTopology } from './OspfTopology';
import { labHref } from './portfolioRoutes';
import { SimulationCard } from './SimulationCard';
import packetLabs from './data/packet-labs.json';
import './packet-labs.css';
import './saved-lab-workspace.css';

export type PacketLab = typeof packetLabs[number];
type Device = PacketLab['devices'][number];
type Link = PacketLab['links'][number];
type Selection = { kind: 'device'; id: string } | { kind: 'link'; id: string };
type TrunkControlsProps = {
  allowed: ReadonlySet<number>;
  saved: ReadonlySet<number>;
  hasEndpoints: boolean;
  onApply: (allowed: ReadonlySet<number>) => void;
};
const ospfDay28Links = [
  {id:'link-1', label:'R1 ↔ R2'},
  {id:'link-4', label:'R2 ↔ SW3'},
  {id:'link-6', label:'SW3 ↔ R4'},
  {id:'link-7', label:'R4 ↔ R3'},
];
const aclTrafficHelp: Record<AclService, string> = {
  ping: 'Checks IP reachability. PC1’s ping to SRV1 passes the lab’s ACL.',
  dns: 'Looks up a hostname’s IP address. R1 blocks DNS from PC1 to SRV1 on UDP 53.',
  http: 'Requests web content without encryption. R1 blocks TCP 80 from PC3 to SRV2.',
  https: 'Requests web content with TLS encryption. R1 blocks TCP 443 from PC3 to SRV2.',
};
const aclTrafficSummary: Record<AclService, string> = {
  ping: 'Reachability check · ICMP',
  dns: 'Name lookup · UDP 53',
  http: 'Web request · TCP 80',
  https: 'Encrypted web · TCP 443',
};
// Separate these close captions without moving the devices in the saved topology.
const mobileLabelOffsets: Record<string, Record<string, number>> = {
  'extended-acls': {PC4:-13},
  'dynamic-nat-pat': {INTERNET:-12},
};
// These access hosts have other devices directly below them in the Day 18 phone map.
const mobileVlanLabelsAbove = new Set(['PC1', 'PC2', 'PC3', 'PC7']);
const compactMobileHeights: Record<string, number> = {
  'dynamic-nat-pat': 286,
  'hsrp-redundancy': 328,
};

type Point = { x: number; y: number };
function positions(devices: Device[], mobileHeight?: number): Map<string, Point> {
  const xs = devices.map(device => device.x);
  const ys = devices.map(device => device.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = (value: number, min: number, max: number) => max === min ? .5 : (value - min) / (max - min);
  return new Map(devices.map(device => {
    const x = scale(device.x, minX, maxX), y = scale(device.y, minY, maxY);
    return [device.id, mobileHeight ? {x:60 + x * 400, y:47 + y * (mobileHeight - 126)} : {x:70 + x * 860, y:65 + y * 390}];
  }));
}

function TopologyGraph({lab, mobile = false, preview = false, selection, stepIndex, journey, vlans, poweredOff, activeGateway, stpAlternates, translatingAt, ospf, onSelect, onInspect}: {
  lab: PacketLab;
  mobile?: boolean;
  preview?: boolean;
  selection?: Selection;
  stepIndex?: number | null;
  journey?: PacketJourney;
  vlans?: ReadonlyMap<string, number>;
  poweredOff?: ReadonlySet<string>;
  activeGateway?: string | null;
  stpAlternates?: ReadonlySet<string>;
  translatingAt?: string;
  ospf?: {path?: {nodes: string[]; links: string[]}; disabledLinks: ReadonlySet<string>};
  onSelect?: (selection: Selection, trigger?: DetailsTrigger) => void;
  onInspect?: (id: string, trigger: SVGElement) => void;
}) {
  const devicePress = useDevicePress(id => onSelect?.({kind:'device',id}), onInspect);
  const mobileHeight = mobile ? compactMobileHeights[lab.id] ?? 380 : undefined;
  const points = positions(lab.devices, mobileHeight);
  const step = stepIndex == null ? undefined : lab.steps[stepIndex];
  const hasEndpoints = Boolean(journey?.selection.sourceId && journey.selection.destinationId);
  const path = journey?.path ?? (!step && !hasEndpoints ? ospf?.path : undefined);
  const highlight = path ? {devices:path.nodes, links:path.links} : step;
  const activeDevices = new Set(highlight?.devices ?? []);
  const activeLinks = new Set(highlight?.links ?? []);
  const blockedAt = journey?.playback.status === 'complete' ? journey.path?.acl?.blockedAt : null;
  const vlanBlockedAt = journey?.playback.status === 'complete' ? journey.path?.vlanBlock : null;
  const natBlockedAt = journey?.playback.status === 'complete' ? journey.path?.natBlock : null;
  const activate = (event: KeyboardEvent<SVGGElement>, value: Selection) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) onSelect?.(value, event.currentTarget);
    }
  };
  return <svg className={`pl-graph ${preview ? 'pl-graph-preview' : mobile ? 'pl-graph-mobile' : 'pl-graph-desktop'}${vlans ? ' pl-graph-vlans' : ''}`} viewBox={mobileHeight ? `0 0 520 ${mobileHeight}` : vlans ? '0 0 1000 540' : '0 0 1000 520'} role={preview ? undefined : 'group'} aria-hidden={preview || undefined} aria-label={preview ? undefined : `Interactive ${lab.title} topology. Select a device or connection.`}>
    {lab.links.map(link => {
      const from = points.get(link.from)!; const to = points.get(link.to)!;
      const cut = ospf?.disabledLinks.has(link.id);
      const offline = cut || poweredOff?.has(link.from) || poweredOff?.has(link.to);
      const alternate = stpAlternates?.has(link.id);
      const highlighted = !offline && (activeLinks.has(link.id) || (selection?.kind === 'link' && selection.id === link.id));
      const traversing = journey?.active?.linkId === link.id &&
        !((journey.path?.vlanBlock || journey.path?.natBlock) && journey.active.from === journey.active.to);
      const linkState = offline ? ' is-offline' : alternate ? ' is-stp-alternate' : highlight && !activeLinks.has(link.id) ? ' is-muted' : '';
      const stateLabel = offline ? ', offline' : alternate ? ', blocked by spanning tree' : '';
      return <g key={link.id}
        className={`pl-edge${highlighted ? ' is-highlighted' : ''}${vlanBlockedAt?.linkId === link.id ? ' is-blocked' : traversing ? blockedAt ? ' is-blocked' : ' is-traversing' : ''}${linkState}`}
        role={preview ? undefined : 'button'} tabIndex={preview ? undefined : 0}
        aria-label={preview ? undefined : `Inspect connection ${link.from} ${link.fromPort} to ${link.to} ${link.toPort}${stateLabel}`}
        onClick={preview ? undefined : event => onSelect?.({kind:'link',id:link.id}, event.currentTarget)}
        onKeyDown={preview ? undefined : event => activate(event,{kind:'link',id:link.id})}>
        <line className="pl-wire" x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>
        <line className="pl-wire-hit" x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>
        {cut && <OspfOutageMarker x={(from.x + to.x) / 2} y={(from.y + to.y) / 2}/>}
      </g>;
    })}
    {lab.devices.map(device => {
      const point = points.get(device.id)!;
      const labelOffset = mobile ? mobileLabelOffsets[lab.id]?.[device.id] ?? 0 : 0;
      const selected = selection?.kind === 'device' && selection.id === device.id;
      const source = journey?.selection.sourceId === device.id;
      const destination = journey?.selection.destinationId === device.id;
      const vlan = vlans?.get(device.id);
      const nameY = mobile && vlan && mobileVlanLabelsAbove.has(device.id) ? -52 : 43;
      const offline = poweredOff?.has(device.id);
      const gateway = activeGateway === device.id;
      const blocked = blockedAt?.deviceId === device.id || vlanBlockedAt?.atNode === device.id || natBlockedAt?.deviceId === device.id;
      const translating = translatingAt === device.id;
      const status = blocked ? 'Blocked' : offline ? 'Off' : gateway ? 'Gateway' : translating ? 'NAT' : '';
      return <g key={device.id} transform={`translate(${point.x} ${point.y})`}
        className={`pl-device${selected ? ' is-selected' : ''}${source ? ' is-ping-source' : ''}${destination ? ' is-ping-destination' : ''}${blocked ? ' is-blocked' : translating ? ' is-translating' : ''}${offline ? ' is-offline' : highlight && !activeDevices.has(device.id) && !selected && !gateway ? ' is-muted' : ''}`}
        role={preview ? undefined : 'button'} tabIndex={preview ? undefined : 0}
        aria-label={preview ? undefined : `${device.id}, ${device.kind}${vlan ? `, VLAN ${vlan}` : ''}${status ? `, ${status}` : ''}`}
        aria-pressed={preview ? undefined : selected} aria-keyshortcuts={preview ? undefined : 'Shift+Enter'}
        {...(preview ? undefined : devicePress(device.id))}>
        <circle className="pl-device-hit" r={mobile ? 44 : 32}/>
        {!preview && <rect className="pl-label-hit" x={(mobile ? -43 : -34) + labelOffset} y={nameY - 17} width={mobile ? 86 : 68} height={vlan ? 47 : 23}/>}
        {isSwitch(device.kind) ? <rect className="pl-device-disc" x="-24" y="-20" width="48" height="40" rx="6"/> : <circle className="pl-device-disc" r="24"/>}<NetworkDeviceIcon kind={device.kind} className="pl-icon"/>
        {offline && <path className="pl-device-off-mark" d="M-18 18L18-18"/>}
        <text className="pl-device-name" x={labelOffset} y={nameY} textAnchor="middle">{device.id}</text>
        {vlan && <text className="pl-device-vlan" y={nameY + 21} textAnchor="middle">VLAN {vlan}</text>}
        {status && <text className="pl-device-status" y="-28" textAnchor="middle">{status}</text>}
      </g>;
    })}
    {!preview && journey && <PacketEnvelope journey={journey} points={points} mobile={mobile}/>}
  </svg>;
}

export function PacketLabCard({lab, featured = false}: {lab: PacketLab; featured?: boolean}) {
  if (!featured) return <SimulationCard day={lab.day} title={lab.title} summary={lab.summary} href={labHref(lab.id)} preview={<TopologyGraph lab={lab} preview/>}/>;
  return <a className="packet-lab-card is-featured" href={labHref(lab.id)}>
    <div className="pl-preview"><div className="pl-preview-label"><span>PACKET TRACER</span><span>DAY {lab.day}</span></div><TopologyGraph lab={lab} preview/><div className="pl-preview-footer">{lab.devices.length} DEVICES · {lab.links.length} CONNECTIONS</div></div>
    <div className="pl-card-info"><span className="pl-card-type">{lab.category} · SIMULATED LAB</span><h3>{lab.title}</h3><p>{lab.summary}</p><span className="pl-card-action">Explore lab <span aria-hidden="true">→</span></span></div>
  </a>;
}

function TrunkControls({allowed, saved, hasEndpoints, onApply}: TrunkControlsProps) {
  const [draft, setDraft] = useState(() => new Set(allowed));
  const isSaved = draft.size === saved.size && [...saved].every(vlan => draft.has(vlan));

  function toggle(vlan: number) {
    setDraft(current => {
      const next = new Set(current);
      if (next.has(vlan)) next.delete(vlan);
      else next.add(vlan);
      return next;
    });
  }

  return <div className="vlan-trunk-controls">
    <fieldset>
      <legend>Allowed VLANs</legend>
      <div className="vlan-trunk-options">
        {[10, 20, 30].map(vlan => <label key={vlan} className={draft.has(vlan) ? 'is-allowed' : undefined}>
          <input type="checkbox" checked={draft.has(vlan)} onChange={() => toggle(vlan)}/>
          <span>VLAN {vlan}</span>
        </label>)}
      </div>
    </fieldset>
    <p>Simulation changes both ends. VLAN 20’s host is local to SW2. ARP and timeouts are simplified.</p>
    <div className="vlan-trunk-actions">
      <button type="button" className="vlan-trunk-apply" onClick={() => onApply(draft)}>{hasEndpoints ? 'Apply & retry' : 'Apply'}</button>
      <button type="button" className="vlan-trunk-reset" disabled={isSaved} onClick={() => setDraft(new Set(saved))}>Restore saved</button>
    </div>
  </div>;
}

function Inspector({lab, selection, vlans, poweredOff, stpAlternates, onSelect, onTogglePower, trunk}: {
  lab: PacketLab;
  selection: Selection;
  vlans?: ReadonlyMap<string, number>;
  poweredOff: ReadonlySet<string>;
  stpAlternates?: ReadonlySet<string>;
  onSelect: (selection: Selection) => void;
  onTogglePower?: (id: string) => void;
  trunk?: TrunkControlsProps;
}) {
  if (selection.kind === 'link') {
    const link = lab.links.find(item => item.id === selection.id)!;
    return <div className={`pl-inspector${trunk ? ' vlan-trunk-inspector' : ''}`}>
      <h3 aria-live="polite">{link.from} <span aria-hidden="true">↔</span> {link.to}</h3>
      <p>{trunk ? 'Saved trunk · both ends' : `${link.media} link from the saved Packet Tracer topology.`}</p>
      {stpAlternates?.has(link.id) && <p>Spanning tree keeps this link in reserve for VLAN 1 to prevent a loop.</p>}
      <dl className={`pl-facts${trunk ? ' vlan-trunk-facts' : ''}`}><div><dt>{link.from}</dt><dd>{link.fromPort}</dd></div><div><dt>{link.to}</dt><dd>{link.toPort}</dd></div></dl>
      {trunk && <TrunkControls {...trunk}/>}
      <div className="pl-inspector-actions"><button type="button" onClick={() => onSelect({kind:'device',id:link.from})}>Inspect {link.from}</button><button type="button" onClick={() => onSelect({kind:'device',id:link.to})}>Inspect {link.to}</button></div>
    </div>;
  }
  const device = lab.devices.find(item => item.id === selection.id)!;
  const connections = lab.links.filter(link => link.from === device.id || link.to === device.id);
  const vlan = vlans?.get(device.id);
  const offline = poweredOff.has(device.id);
  return <div className="pl-inspector">
    <h3 aria-live="polite">{device.id}</h3><p className="pl-device-type">{device.kind} · {device.model}{vlan && ` · VLAN ${vlan}`}</p>
    {onTogglePower && HSRP_POWER_DEVICES.some(id => id === device.id) && <div className="pl-device-power">
      <span>Simulated power</span>
      <button type="button" role="switch" aria-label={`${device.id} simulated power`} aria-checked={!offline}
        onClick={() => onTogglePower(device.id)}>
        <span aria-hidden="true">{offline ? 'Off' : 'On'}</span>
        <span className="pl-power-track" aria-hidden="true"/>
      </button>
    </div>}
    {(device.addresses.length > 0 || device.gateway) && <dl className="pl-facts">
      {device.addresses.map(address => <div key={`${address.ip}-${address.mask}`}><dt>Address</dt><dd>{address.ip}{address.mask ? ` · mask ${address.mask}` : ''}</dd></div>)}
      {device.gateway && <div><dt>Gateway</dt><dd>{device.gateway}</dd></div>}
    </dl>}
    {device.config.length > 0 ? <details className="pl-config"><summary>Saved configuration excerpts <span aria-hidden="true">+</span></summary><pre><code>{device.config.join('\n')}</code></pre><p>Selected lines from the saved running configuration; credentials and unrelated defaults are omitted.</p></details> : <p className="pl-no-config">No relevant router or switch configuration excerpt is available for this device.</p>}
    <h4>Connections</h4>
    <ul className="pl-neighbors">{connections.map(link => {
      const other = link.from === device.id ? link.to : link.from;
      const port = link.from === device.id ? link.fromPort : link.toPort;
      return <li key={link.id}><button type="button" onClick={() => onSelect({kind:'link',id:link.id})}><strong>{other}</strong><span>{port}</span></button></li>;
    })}</ul>
  </div>;
}

function PacketLabExplorer({lab, onJumpToRing}: {lab: PacketLab; onJumpToRing?: () => void}) {
  const workspaceId = useId();
  const topologyId = `${workspaceId}-topology`;
  const trafficHelpId = `${workspaceId}-traffic-help`;
  const [selection,setSelection] = useState<Selection>({kind:'device',id:lab.defaultDevice});
  const [inspection, setInspection] = useState<{selection: Selection; trigger: DetailsTrigger} | null>(null);
  const [stepIndex,setStepIndex] = useState<number|null>(null);
  const [poweredOff, setPoweredOff] = useState<ReadonlySet<string>>(() => new Set());
  const [aclService, setAclService] = useState<AclService>('dns');
  const [disabledLinks, setDisabledLinks] = useState<ReadonlySet<string>>(() => new Set());
  const isVlanLab = lab.id === 'multilayer-vlans';
  const isHsrpLab = lab.id === 'hsrp-redundancy';
  const isAclLab = lab.id === 'extended-acls';
  const isNatLab = lab.id === 'dynamic-nat-pat';
  const isOspfLab = lab.id === 'ospf-part-three';
  const mission = lab.mission;
  const journeyDevices = useMemo(() => lab.devices.map(device => ({
    id:device.id,
    label:isHsrpLab && device.id === 'R3' ? 'R3 · 8.8.8.8' : device.id,
    kind:device.kind,
    gateway:device.gateway,
    addresses:device.addresses,
    config:device.config,
  })), [lab, isHsrpLab]);
  const vlans = useMemo(() => isVlanLab ? getAccessVlans(journeyDevices, lab.links) : undefined, [isVlanLab, journeyDevices, lab.links]);
  const trunks = useMemo(() => isVlanLab ? getVlanTrunks(journeyDevices, lab.links) : [], [isVlanLab, journeyDevices, lab.links]);
  const savedTrunkVlans = useMemo<ReadonlyMap<string, ReadonlySet<number>>>(() =>
    new Map(trunks.map(trunk => [trunk.linkId, new Set(trunk.defaultVlans)])), [trunks]);
  const [editedTrunkVlans, setEditedTrunkVlans] = useState<ReadonlyMap<string, ReadonlySet<number>> | null>(null);
  const allowedByLink = editedTrunkVlans ?? savedTrunkVlans;
  const ospf = useMemo(() => isOspfLab ? buildOspfScenario(lab.links, mission.source, mission.destination, OSPF_DAY28_COSTS, disabledLinks) : null,
    [isOspfLab, lab.links, mission, disabledLinks]);
  const aclPath = useMemo(() => (source: string, destination: string, service: AclService) => {
    const result = buildAclScenario(journeyDevices, lab.links, source, destination, service);
    return result && {...result.path, acl:{
      service:service === 'ping' ? 'ping' : service.toUpperCase(),
      segments:result.segments,
      blockedAt:result.blockedAt,
    }};
  }, [journeyDevices, lab.links]);
  const resolvePath = useMemo(() => {
    if (isVlanLab) return (source: string, destination: string) => findVlanJourney(journeyDevices, lab.links, source, destination, allowedByLink);
    if (isAclLab) return (source: string, destination: string) => aclPath(source, destination, aclService);
    if (isNatLab) return (source: string, destination: string) => buildNatJourney(journeyDevices, lab.links, findPhysicalPath(journeyDevices, lab.links, source, destination));
    if (isOspfLab) return (source: string, destination: string) => buildOspfScenario(lab.links, source, destination, OSPF_DAY28_COSTS, disabledLinks).active?.path ?? null;
    if (isHsrpLab) return (source: string, destination: string) => findHsrpPath(journeyDevices, lab.links, poweredOff, source, destination);
  }, [isVlanLab, isAclLab, isNatLab, isOspfLab, isHsrpLab, aclPath, aclService, disabledLinks, journeyDevices, lab.links, poweredOff, allowedByLink]);
  const allowedEndpoints = useMemo(() => isHsrpLab ? ['PC1', 'PC2', 'R3'] : undefined, [isHsrpLab]);
  const journey = usePacketJourney(journeyDevices, lab.links, {resolvePath, allowedEndpoints});
  const {sourceId, destinationId} = journey.selection;
  const hsrpClient = isHsrpLab
    ? [sourceId, destinationId].find(id => lab.devices.some(device => device.id === id && device.kind === 'PC')) ?? mission.source
    : null;
  const scenario = useMemo(() => hsrpClient ? buildHsrpScenario(lab.devices, lab.links, poweredOff, hsrpClient) : null,
    [lab.devices, lab.links, poweredOff, hsrpClient]);
  const stpAlternates = useMemo(() => scenario ? new Set(scenario.alternateLinks.map(link => link.id)) : undefined, [scenario]);
  const guideRef = useRef<HTMLDetailsElement>(null);
  const guideSummaryRef = useRef<HTMLElement>(null);
  const guideHeadingRef = useRef<HTMLElement>(null);
  const guideStartRef = useRef<HTMLButtonElement>(null);
  const guideFocus = useRef<'step' | 'start' | null>(null);
  useLayoutEffect(() => {
    if (guideFocus.current) {
      const target = guideFocus.current === 'step' ? guideHeadingRef.current : guideStartRef.current;
      target?.focus({preventScroll:true});
      guideFocus.current = null;
    }
  }, [stepIndex]);
  const inspectDevice = (id: string, trigger: SVGElement) => setInspection({selection:{kind:'device',id},trigger});
  const select = (value: Selection, trigger?: DetailsTrigger) => {
    if (value.kind === 'device' && !poweredOff.has(value.id)) journey.choose(value.id);
    if (value.kind === 'link' && trigger) setInspection({selection:value,trigger});
    setSelection(value);
    setStepIndex(null);
  };
  const goTo = (index: number, moveFocus = false) => {
    if (index < 0 || index >= lab.steps.length) return;
    if (moveFocus) guideFocus.current = 'step';
    journey.reset();
    setStepIndex(index);
    setSelection({kind:'device',id:lab.steps[index].devices[0]});
  };
  function togglePower(device: string) {
    const next = new Set(poweredOff);
    if (next.has(device)) next.delete(device);
    else next.add(device);
    setPoweredOff(next);
    setInspection(null);
    setStepIndex(null);
    const usePreset = !sourceId && !destinationId;
    const source = usePreset ? mission.source : sourceId;
    const destination = usePreset ? mission.destination : destinationId;
    if (source && destination) {
      journey.playExample(source, destination, findHsrpPath(journeyDevices, lab.links, next, source, destination));
    }
  }
  function toggleLink(id: string) {
    const next = toggleOspfLink(disabledLinks, id);
    const route = buildOspfScenario(lab.links, mission.source, mission.destination, OSPF_DAY28_COSTS, next).active;
    setDisabledLinks(next);
    setStepIndex(null);
    journey.playExample(mission.source, mission.destination, route?.path ?? null);
  }
  const step = stepIndex === null ? undefined : lab.steps[stepIndex];
  const showingFailover = hsrpClient !== null && (sourceId === hsrpClient && destinationId === mission.destination ||
    sourceId === mission.destination && destinationId === hsrpClient);
  const nat = useMemo(() => isNatLab ? buildNatScenario(journeyDevices, lab.links, journey.path) : null, [isNatLab, journeyDevices, lab.links, journey.path]);
  const frame = nat?.frames[journey.playback.segment];
  const stepText = !frame?.change || !nat ? undefined : frame.change === 'translate-source'
    ? `${nat.routerId} rewrites the source to ${nat.outsideIp}.`
    : `${nat.routerId} restores the destination to ${nat.privateIp}.`;
  const addresses = nat && frame ? {
    sourceIp:frame.sourceIp,
    destinationIp:frame.destinationIp,
    changed:frame.change === 'translate-source' ? 'source' as const : frame.change === 'restore-destination' ? 'destination' as const : undefined,
    mapping:`${nat.privateIp} ↔ ${nat.outsideIp}`,
  } : undefined;
  let playbackNote: string | undefined;
  if (isVlanLab) playbackNote = 'Think of VLANs as separate lanes. A trunk carries several lanes on one cable, and SW2 is the junction that routes between them.';
  if (showingFailover) playbackNote = 'R3 loopback 8.8.8.8. Playback shows the path after the network settles.';
  if (isAclLab) playbackNote = 'An ACL is like a checkpoint. R1 checks the sender, destination, and traffic type. The first matching rule lets the packet through or drops it.';
  if (isNatLab) playbackNote = 'R1 translates eligible inside traffic and uses a mapping for replies. This illustration shows IP addresses; PAT also distinguishes sessions by ports or ICMP identifiers.';
  if (isOspfLab) playbackNote = 'Illustrates the result after OSPF recalculates. Transit costs use assumed link speeds.';
  const ospfMap = ospf ? {path:ospf.active?.path, disabledLinks} : undefined;
  const selectedOspfRoute = useMemo(() => {
    if (!ospf || !sourceId || !destinationId) return ospf?.active;
    return buildOspfScenario(lab.links, sourceId, destinationId, OSPF_DAY28_COSTS, disabledLinks).active;
  }, [ospf, sourceId, destinationId, lab.links, disabledLinks]);
  const routeStatus = ospf ? selectedOspfRoute
    ? `Example transit cost ${selectedOspfRoute.cost}` : 'No illustrated path'
    : scenario ? [scenario.activeRouter ? `${scenario.activeRouter} active` : 'No reachable gateway',
      scenario.standbyRouter ? `${scenario.standbyRouter} standby` : 'No standby'].join(' · ') : undefined;

  function applyTrunk(linkId: string, allowed: ReadonlySet<number>) {
    const next = new Map(allowedByLink);
    next.set(linkId, new Set(allowed));
    setEditedTrunkVlans(next);
    setStepIndex(null);
    setInspection(null);
    if (sourceId && destinationId) {
      journey.playExample(sourceId, destinationId, findVlanJourney(journeyDevices, lab.links, sourceId, destinationId, next));
    }
  }

  function runExample() {
    setStepIndex(null);
    if (isAclLab) {
      setAclService('dns');
      journey.playExample(mission.source, mission.destination, aclPath(mission.source, mission.destination, 'dns'));
      return;
    }
    journey.playExample(mission.source, mission.destination);
  }

  const guide = <details className="pl-guide saved-lab-guide" ref={guideRef}>
    <summary ref={guideSummaryRef}>Explore the saved configuration <span aria-hidden="true">+</span></summary>
    <div className="pl-tour">
      <div aria-live="polite" aria-atomic="true">
        <strong ref={guideHeadingRef} tabIndex={-1}>{step ? `${stepIndex! + 1} / ${lab.steps.length} · ${step.title}` : 'Configuration guide'}</strong>
        <p>{step ? step.description : 'Explore the key settings and connections in this lab.'}</p>
      </div>
      <div className="pl-tour-controls">
        {stepIndex === null ? <button ref={guideStartRef} type="button" onClick={() => goTo(0,true)}>Start guide</button> : <>
          <button type="button" disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1, stepIndex === 1)}>Previous</button>
          <button type="button" disabled={stepIndex === lab.steps.length - 1} onClick={() => goTo(stepIndex + 1, stepIndex === lab.steps.length - 2)}>Next</button>
          <button type="button" onClick={() => {
            guideFocus.current = 'start';
            setStepIndex(null);
            setSelection({kind:'device',id:lab.defaultDevice});
          }}>Overview</button>
        </>}
      </div>
      {step && <button type="button" className="lab-panel-button saved-lab-guide-view" onClick={() => {
        const map = document.getElementById(topologyId);
        map?.focus({preventScroll:true});
        map?.scrollIntoView({block:'nearest',behavior:'instant'});
      }}>View highlighted map</button>}
    </div>
  </details>;
  const topology = <div id={topologyId} tabIndex={-1} className={`pl-topology-map${step ? ' is-guided' : ''}`}>
    <TopologyGraph lab={lab} selection={selection} stepIndex={stepIndex} journey={journey} vlans={vlans} poweredOff={poweredOff} activeGateway={scenario?.activeRouter} stpAlternates={stpAlternates} translatingAt={frame?.change ? nat?.routerId : undefined} ospf={ospfMap} onSelect={select} onInspect={inspectDevice}/>
    <TopologyGraph lab={lab} selection={selection} stepIndex={stepIndex} journey={journey} vlans={vlans} poweredOff={poweredOff} activeGateway={scenario?.activeRouter} stpAlternates={stpAlternates} translatingAt={frame?.change ? nat?.routerId : undefined} ospf={ospfMap} onSelect={select} onInspect={inspectDevice} mobile/>
  </div>;
  const playback = <PacketJourneyPlayback journey={journey} devices={journeyDevices} showPath={isVlanLab || isOspfLab || showingFailover} note={playbackNote} addresses={addresses} stepText={stepText} vlans={vlans}/>;

  return <>
    <section className="lab-workspace saved-lab-workspace" aria-label={`${lab.title} simulator`}>
      <div className="lab-toolbar">
        <PacketJourneySetup journey={journey} poweredOff={poweredOff} title={isAclLab ? 'Traffic endpoints' : undefined}/>
      </div>
      <div className="lab-stage">
        {topology}
        <div className="saved-lab-map-caption">
          {routeStatus && <p className="saved-lab-state" role="status">{routeStatus}</p>}
          {isAclLab && <p className="saved-lab-state" id={trafficHelpId} role="status">{aclTrafficSummary[aclService]}</p>}
          {isVlanLab && trunks[0] && <p className="saved-lab-state">Trunk: {Array.from(allowedByLink.get(trunks[0].linkId) ?? []).sort((a,b) => a-b).join(', ') || 'none'}</p>}
          <p>{isVlanLab ? 'Hold for device details.' : 'Hold a device for details.'}</p>
        </div>
      </div>
      <div className="lab-feedback">{playback}</div>
      <div className="lab-tools" role="group" aria-label="Lab controls">
        <button type="button" className="pl-brief-run saved-lab-run" aria-controls={topologyId}
          aria-label={isAclLab ? 'Run DNS example' : undefined} onClick={runExample}>
          {isAclLab ? 'Run DNS' : 'Run example'}
        </button>
        {isVlanLab && trunks[0] && <button type="button" className="lab-panel-button" aria-haspopup="dialog"
          onClick={event => setInspection({selection:{kind:'link', id:trunks[0].linkId}, trigger:event.currentTarget})}>Trunk</button>}
        {isAclLab && <select className="saved-lab-service" aria-label="Traffic type" aria-describedby={trafficHelpId} value={aclService} onChange={event => {
          const service = event.currentTarget.value as AclService;
          setAclService(service);
          if (sourceId && destinationId) journey.playExample(sourceId, destinationId, aclPath(sourceId, destinationId, service));
        }}>
          {Object.keys(ACL_SERVICES).map(key => <option key={key} value={key}>{key === 'ping' ? 'Ping' : key.toUpperCase()}</option>)}
        </select>}
        {ospf && <LabPanelButton label="Routes" title="OSPF routes and links">
          {close => <OspfRoutePanel transitOnly scenario={ospf} endpoints={`${mission.source} → ${mission.destination}`} links={ospfDay28Links}
            disabledLinks={disabledLinks} routeName={() => 'Via R2 and R4'} onToggle={id => { toggleLink(id); close(); }}
            onJumpToRing={onJumpToRing ? () => { close(); window.requestAnimationFrame(onJumpToRing); } : undefined}/>}
        </LabPanelButton>}
        <button type="button" className="lab-panel-button" aria-haspopup="dialog"
          aria-label={`Details for ${selection.kind === 'device' ? selection.id : 'selected connection'}`}
          onClick={event => setInspection({selection,trigger:event.currentTarget})}>Details</button>
        <LabPanelButton label="Notes" title="Lab notes">
          {close => <>
            <div className="saved-lab-notes">
              <h3>{mission.title}</h3>
              <p>{mission.scenario}</p>
              <p><strong>What you’ll learn</strong> {mission.learn}</p>
              <p className="saved-lab-source">Packet Tracer · Day {lab.day} · Jeremy’s IT Lab</p>
              {isAclLab && <p><strong>Selected traffic</strong> {aclTrafficHelp[aclService]}</p>}
              {isHsrpLab && <p>Ping the PCs and R3’s 8.8.8.8 loopback. Open a router or switch’s details to change its simulated power.</p>}
              <NetworkLegend hasServer={lab.devices.some(device => device.kind === 'Server')}/>
            </div>
            {scenario && hsrpClient && <HsrpFailover scenario={scenario} client={hsrpClient}/>}
            <LabQuickCheck mission={mission}/>
            <button type="button" className="lab-panel-button" onClick={() => {
              close();
              window.requestAnimationFrame(() => {
                if (!guideRef.current) return;
                guideRef.current.open = true;
                guideSummaryRef.current?.focus({preventScroll:true});
                guideRef.current.scrollIntoView({block:'start',behavior:'instant'});
              });
            }}>Open configuration guide</button>
          </>}
        </LabPanelButton>
      </div>
    </section>
    {guide}
    {inspection && <DeviceDetailsDialog label={inspection.selection.kind === 'device' ? 'Device details' : 'Connection details'}
      trigger={inspection.trigger} onClose={() => setInspection(null)} contentKey={`${inspection.selection.kind}:${inspection.selection.id}`}>
      <Inspector key={`${inspection.selection.kind}:${inspection.selection.id}`} lab={lab} selection={inspection.selection} vlans={vlans}
        poweredOff={poweredOff} stpAlternates={stpAlternates} onTogglePower={isHsrpLab ? togglePower : undefined}
        trunk={inspection.selection.kind === 'link' && isVlanLab && savedTrunkVlans.has(inspection.selection.id) ? {
          allowed:allowedByLink.get(inspection.selection.id) ?? new Set(),
          saved:savedTrunkVlans.get(inspection.selection.id)!,
          hasEndpoints:Boolean(sourceId && destinationId),
          onApply:allowed => applyTrunk(inspection.selection.id, allowed),
        } : undefined}
        onSelect={value => setInspection(current => current && {...current,selection:value})}/>
    </DeviceDetailsDialog>}
  </>;
}

export function LabPageHeading({title, category, source}: {
  title: string;
  category: string;
  source: string;
}) {
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    const page = header?.closest('main');
    if (!header || !page) return;
    // Account for wrapped titles and the visitor's text size in the simulation space.
    const measure = () => page.style.setProperty('--lab-heading-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      page.style.removeProperty('--lab-heading-height');
    };
  }, []);
  return <header ref={headerRef} className="page-entry lab-page-entry">
    <div className="container lab-page-entry-inner">
      <a className="page-back" href="#projects">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>
        <span>All projects</span>
      </a>
      <div className="lab-title-block">
        <h1 className="page-heading">{title}<span className="period">.</span></h1>
        <div className="pl-lab-meta">
          <strong className="pl-lab-topic">{category}</strong>
          <span>{source}</span>
        </div>
      </div>
    </div>
  </header>;
}

export function PacketLabDetail({lab, nextLab, mainRef}: {lab: PacketLab; nextLab: PacketLab; mainRef: RefObject<HTMLElement|null>}) {
  const ringRef = useRef<HTMLDetailsElement>(null);
  const ringSummaryRef = useRef<HTMLElement>(null);
  const hasRingExample = lab.id === 'ospf-part-three';

  function jumpToRing() {
    const ring = ringRef.current;
    if (!ring) return;
    ring.open = true;
    ringSummaryRef.current?.focus({preventScroll:true});
    ring.scrollIntoView({block:'start', behavior:'instant'});
  }

  return <main className="detail-page" ref={mainRef} tabIndex={-1}>
    <LabPageHeading title={lab.title} category={lab.category} source={`Packet Tracer · Day ${lab.day} · Jeremy’s IT Lab`}/>
    <div className="container">
      <PacketLabExplorer key={lab.id} lab={lab} onJumpToRing={hasRingExample ? jumpToRing : undefined}/>
      {hasRingExample && <details ref={ringRef} className="ospf-ring-example">
        <summary ref={ringSummaryRef} className="ospf-ring-summary">
          <strong><small>Separate example</small>OSPF ring failover</strong>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
        </summary>
        <OspfTopology embedded/>
      </details>}
      <nav className="pl-lab-pagination" aria-label="Lab navigation">
        <a href={labHref(nextLab.id)} aria-label={`Next lab: ${nextLab.title}`}>
          <span><small>Next lab · Day {nextLab.day}</small><strong>{nextLab.title}</strong></span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </a>
      </nav>
    </div>
  </main>;
}
