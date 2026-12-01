import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isSwitch, NetworkDeviceIcon, NetworkLegend } from './NetworkSymbols';
import { LabBrief, LabQuickCheck, type LabMission } from './LabMission';
import { PacketEnvelope, PacketJourneyPlayback, PacketJourneySetup, revealPacketJourney, usePacketJourney, type PacketJourney } from './PacketJourney';
import type { JourneyPath } from './packetJourney';
import { buildOspfScenario, OSPF_RING_COSTS } from './ospfScenario';
import { OspfOutageMarker, OspfRoutePanel, toggleOspfLink } from './OspfRoutePanel';
import { DeviceDetailsDialog, DeviceDetailsHint, useDevicePress, type DetailsTrigger } from './DeviceDetails';
import topology from './data/ospf-topology.json';
import mobileLayout from './data/ospf-mobile-layout.json';
import referenceImage from './assets/ospf-packet-tracer-reference.png';
import './ospf-topology.css';

type Node = typeof topology.nodes[number];
const ringLinks = [
  {id:'r1-r2', label:'R1 ↔ R2'},
  {id:'r2-r4', label:'R2 ↔ R4'},
  {id:'r1-r3', label:'R1 ↔ R3'},
  {id:'r3-r4', label:'R3 ↔ R4'},
];

const ringMission: LabMission = {
  title: 'Find a second way around the network',
  scenario: 'Your office LAN can reach its edge router two ways. Run the example, then turn off R1 ↔ R2 to see which route takes over.',
  learn: 'Compare total path costs and see how OSPF chooses an available route after a link goes down.',
  source: 'PC1',
  destination: 'R1',
  question: 'How would you tell which path OSPF actually chose?',
  answer: 'Check the router’s routing table for the destination network. The ring shows both physical paths, while OSPF uses link costs and link state to calculate a route.',
};

const inlineRingMission: LabMission = {
  ...ringMission,
  title: 'See the backup route in action',
  scenario: 'This four-router ring uses a separate topology. Turn off R1 ↔ R2 to see the backup route through R3.',
};

function NetworkMap({ selected, path, standbyPath, disabledLinks, journey, onSelect, onInspect, compact = false, mobile = false }: {
  selected?: string;
  path?: JourneyPath | null;
  standbyPath?: JourneyPath;
  disabledLinks?: ReadonlySet<string>;
  journey?: PacketJourney;
  onSelect?: (id: string) => void;
  onInspect?: (id: string, trigger: SVGElement) => void;
  compact?: boolean;
  mobile?: boolean;
}) {
  const devicePress = useDevicePress(onSelect, onInspect);
  const mobileNodes = mobileLayout.nodes as Record<string, { x: number; y: number }>;
  const mobileLabels = mobileLayout.labels as Record<string, { x: number; y: number }>;
  const nodeById = new Map(topology.nodes.map(node => [node.id, mobile ? { ...node, ...mobileNodes[node.id] } : node]));
  const highlightedLinks = new Set(path?.links);
  const alternateLinks = new Set(standbyPath?.links);

  return <svg className={`ospf-map ${compact ? 'ospf-map-compact' : mobile ? 'ospf-map-mobile' : 'ospf-map-desktop'}`} viewBox={mobile ? '0 0 440 445' : '0 0 920 450'} role={compact ? 'img' : 'group'} aria-label={compact ? 'Packet Tracer topology: four routers in a ring between an ISP and a switched LAN' : 'Interactive OSPF network topology'}>
    {mobile ? <rect className="ospf-area" x="120" y="25" width="315" height="400" rx="6"/> : <rect className="ospf-area" x="210" y="31" width="665" height="390" rx="6"/>}
    {!compact && <text className="ospf-area-label" x={mobile ? 135 : 235} y={mobile ? 44 : 58}>OSPF AREA 0</text>}
    {topology.links.map(link => {
      const from = nodeById.get(link.from)!;
      const to = nodeById.get(link.to)!;
      const highlighted = highlightedLinks.has(link.id);
      const alternate = alternateLinks.has(link.id) && !highlighted;
      const cut = disabledLinks?.has(link.id);
      const routeClass = cut ? ' is-offline' : highlighted ? ' is-highlighted' : alternate ? ' is-alternate' : path ? ' is-muted' : '';
      return <g key={link.id}>
        <line className={`ospf-link${routeClass}${journey?.active?.linkId === link.id ? ' is-traversing' : ''}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}/>
        {cut && <OspfOutageMarker x={(from.x + to.x) / 2} y={(from.y + to.y) / 2}/>}
      </g>;
    })}
    {!compact && topology.links.filter(link => link.labelX !== undefined).map(link => {
      const position = mobile ? mobileLabels[link.id] : { x: link.labelX, y: link.labelY };
      return <text key={link.id} className="ospf-subnet" x={position.x} y={position.y} textAnchor="middle">{link.network}</text>;
    })}
    {topology.nodes.map(node => {
      const position = nodeById.get(node.id)!;
      const isSelected = selected === node.id;
      const inPath = path?.nodes.includes(node.id) || standbyPath?.nodes.includes(node.id);
      const source = journey?.selection.sourceId === node.id;
      const destination = journey?.selection.destinationId === node.id;
      return <g key={node.id} transform={`translate(${position.x} ${position.y})`} className={`ospf-device${node.id === 'ISP' ? ' is-external' : ''}${isSelected ? ' is-selected' : ''}${source ? ' is-ping-source' : ''}${destination ? ' is-ping-destination' : ''}${path && !inPath && !isSelected && !source && !destination ? ' is-muted' : ''}`} role={compact ? undefined : 'button'} tabIndex={compact ? undefined : 0} aria-label={compact ? undefined : `${node.label}, ${node.role}`} aria-pressed={compact ? undefined : isSelected} aria-keyshortcuts={compact ? undefined : 'Shift+Enter'} {...(compact ? {} : devicePress(node.id))}>
        <circle className="device-hit" r="34"/>
        {!compact && <rect className="ospf-device-label-hit" x="-30" y="27" width="60" height="28"/>}
        {isSwitch(node.type) ? <rect className="device-disc" x="-26" y="-21" width="52" height="42" rx="6"/> : <circle className="device-disc" r="26"/>}
        <NetworkDeviceIcon kind={node.type} className="device-icon"/>
        <text className="device-label" y="48" textAnchor="middle">{node.label}</text>
      </g>;
    })}
    {!compact && journey && <PacketEnvelope journey={journey} points={nodeById} mobile={mobile}/>}
  </svg>;
}

export function OspfPreview() {
  return <div className="diagram ospf-preview">
    <div className="diagram-top"><span>PACKET TRACER / TOPOLOGY</span><span>INTERACTIVE</span></div>
    <NetworkMap compact/>
    <div className="diagram-bottom"><span>OSPF AREA 0 + LAN</span><span>EXPLORE</span></div>
  </div>;
}

export function OspfTopology({embedded = false}: {embedded?: boolean}) {
  const headingId = useId();
  const [selectedId, setSelectedId] = useState('R1');
  const [inspected, setInspected] = useState<{device: Node; trigger: DetailsTrigger} | null>(null);
  const [disabledLinks, setDisabledLinks] = useState<ReadonlySet<string>>(() => new Set());
  const selected: Node = topology.nodes.find(node => node.id === selectedId)!;
  const journeyDevices = useMemo(() => topology.nodes.map(node => ({id:node.id, label:node.label, kind:node.type})), []);
  const scenario = useMemo(() => buildOspfScenario(topology.links, ringMission.source, ringMission.destination, OSPF_RING_COSTS, disabledLinks), [disabledLinks]);
  const resolvePath = useMemo(() => (source: string, destination: string) =>
    buildOspfScenario(topology.links, source, destination, OSPF_RING_COSTS, disabledLinks).active?.path ?? null,
    [disabledLinks]);
  const journey = usePacketJourney(journeyDevices, topology.links, {resolvePath});
  const {sourceId, destinationId} = journey.selection;
  const hasPair = Boolean(sourceId && destinationId);
  const path = hasPair ? journey.path : scenario.active?.path;
  const showingRingRoute = !hasPair || (sourceId === ringMission.source && destinationId === ringMission.destination) ||
    (sourceId === ringMission.destination && destinationId === ringMission.source);
  const standby = showingRingRoute ? scenario.standby?.path : undefined;
  const journeyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!document.hidden && (journey.playback.status === 'playing' || journey.playback.status === 'paused')) revealPacketJourney(journeyRef.current);
  }, [journey.playback.run, journey.playback.status]);
  const selectDevice = (id: string) => {
    journey.choose(id);
    setSelectedId(id);
  };
  const inspectDevice = (id: string, trigger: DetailsTrigger) => {
    const device = topology.nodes.find(node => node.id === id);
    if (device) setInspected({device, trigger});
  };
  function toggleLink(id: string) {
    const next = toggleOspfLink(disabledLinks, id);
    const route = buildOspfScenario(topology.links, ringMission.source, ringMission.destination, OSPF_RING_COSTS, next).active;
    setDisabledLinks(next);
    journey.playExample(ringMission.source, ringMission.destination, route?.path ?? null);
  }

  return <section className={`ospf-explorer${embedded ? ' is-inline' : ''}`} aria-labelledby={headingId}>
    <LabBrief mission={embedded ? inlineRingMission : ringMission} headingId={headingId}
      onRun={() => journey.playExample(ringMission.source, ringMission.destination)}/>
    <PacketJourneySetup journey={journey} compact/>
    <div className="ospf-workspace">
      <div className="ospf-canvas-wrap">
        <div className="packet-visual" ref={journeyRef}>
          <OspfRoutePanel scenario={scenario} endpoints="PC1 → R1" links={ringLinks} disabledLinks={disabledLinks} onToggle={toggleLink}
            routeName={route => route.path.nodes.includes('R2') ? 'Via R2' : 'Via R3'} showAnalogy={!embedded}/>
          <NetworkLegend/>
          <DeviceDetailsHint target={selected.label} onInspect={trigger => inspectDevice(selectedId, trigger)}/>
          <div className="ospf-map-scroll">
            <NetworkMap selected={selectedId} path={path} standbyPath={standby} disabledLinks={disabledLinks} journey={journey} onSelect={selectDevice} onInspect={inspectDevice}/>
            <NetworkMap selected={selectedId} path={path} standbyPath={standby} disabledLinks={disabledLinks} journey={journey} onSelect={selectDevice} onInspect={inspectDevice} mobile/>
          </div>
          <PacketJourneyPlayback journey={journey} devices={journeyDevices} showPath note="Sample link costs show the result after OSPF recalculates. The reply follows the same links in this example."/>
        </div>
        <LabQuickCheck mission={ringMission}/>
        <details className="ospf-mobile-networks">
          <summary>View network addresses <span aria-hidden="true">+</span></summary>
          <ul>{topology.links.filter(link => link.labelX !== undefined).map(link => <li key={link.id}><span>{link.id === 'r4-sw1' ? 'R4 · SW1 · PC1' : `${topology.nodes.find(node => node.id === link.from)?.label} · ${topology.nodes.find(node => node.id === link.to)?.label}`}</span><strong>{link.network}</strong></li>)}</ul>
        </details>
      </div>
    </div>
    {inspected && <DeviceDetailsDialog label="Device details" trigger={inspected.trigger} onClose={() => setInspected(null)}>
      <div className="ospf-device-details">
        <h3>{inspected.device.label}</h3>
        <span className="ospf-device-role">{inspected.device.role}</span>
        <p>{inspected.device.description}</p>
        <h4>Connections &amp; addressing</h4>
        <ul>{inspected.device.facts.map(fact => <li key={fact}>{fact}</li>)}</ul>
      </div>
    </DeviceDetailsDialog>}
    <details className="ospf-reference">
      <summary>View the original Packet Tracer reference <span>+</span></summary>
      <p>The interactive map above follows the devices, connections, and subnet labels visible in this supplied image.</p>
      <img src={referenceImage} alt="Original Packet Tracer diagram showing an ISP router, an OSPF Area 0 four-router ring, switch, and PC"/>
    </details>
  </section>;
}
