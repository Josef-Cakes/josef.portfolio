import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { buildPingSegments, describeVlanPlayback, findPhysicalPath, isPingEndpoint, selectPingEndpoint, PACKET_TRANSITION_MS, type JourneyDevice, type JourneyLink, type JourneyPath, type PingEndpoints } from './packetJourney';
import './packet-journey.css';
import { LabPanelButton } from './LabPanel';

type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'complete';
type Playback = {status: PlaybackStatus; segment: number; run: number};
type Point = {x: number; y: number};
type JourneyOptions = {
  preferredNodes?: readonly string[];
  allowedEndpoints?: readonly string[];
  resolvePath?: (source: string, destination: string) => JourneyPath | null;
};

export function usePacketJourney(devices: JourneyDevice[], links: JourneyLink[], {preferredNodes, resolvePath, allowedEndpoints}: JourneyOptions = {}) {
  const [selection, setSelection] = useState<PingEndpoints>({sourceId:null, destinationId:null});
  const [playback, setPlayback] = useState<Playback>({status:'idle', segment:0, run:0});
  const timer = useRef({key:'', remaining:PACKET_TRANSITION_MS});
  const endpoints = useMemo(() => devices.filter(device => isPingEndpoint(device) && (!allowedEndpoints || allowedEndpoints.includes(device.id))).sort((first, second) => {
    const pcFirst = Number(second.kind.toLowerCase() === 'pc') - Number(first.kind.toLowerCase() === 'pc');
    return pcFirst || first.label.localeCompare(second.label, undefined, {numeric:true});
  }), [devices, allowedEndpoints]);
  const {sourceId, destinationId} = selection;
  const pathFor = useMemo(() => resolvePath ?? ((source: string, destination: string) => findPhysicalPath(devices, links, source, destination, preferredNodes)), [resolvePath, devices, links, preferredNodes]);
  const path = useMemo(() => sourceId && destinationId ? pathFor(sourceId, destinationId) : null, [pathFor, sourceId, destinationId]);
  const segments = useMemo(() => buildPingSegments(path), [path]);

  useEffect(() => {
    const key = `${playback.run}:${playback.segment}`;
    if (timer.current.key !== key) timer.current = {key, remaining:PACKET_TRANSITION_MS};
    if (playback.status !== 'playing' || segments.length === 0) return;
    const started = performance.now();
    const remaining = timer.current.remaining;
    let completed = false;
    const timeout = window.setTimeout(() => {
      completed = true;
      setPlayback(current => {
        if (current.status !== 'playing' || current.run !== playback.run || current.segment !== playback.segment) return current;
        return current.segment + 1 < segments.length
          ? {...current, segment:current.segment + 1}
          : {...current, status:'complete'};
      });
    }, remaining);
    return () => {
      window.clearTimeout(timeout);
      if (!completed) timer.current.remaining = Math.max(0, remaining - (performance.now() - started));
    };
  }, [playback.status, playback.segment, playback.run, segments.length]);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) setPlayback(current => current.status === 'playing' ? {...current, status:'paused'} : current);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  function choose(id: string | null, role?: keyof PingEndpoints) {
    if (id !== null && !endpoints.some(device => device.id === id)) return;
    const next = selectPingEndpoint(selection, id, role);
    if (next !== selection) startSelection(next);
  }

  function startSelection(next: PingEndpoints, pathOverride?: JourneyPath | null) {
    const nextPath = pathOverride !== undefined ? pathOverride
      : next.sourceId && next.destinationId ? pathFor(next.sourceId, next.destinationId) : null;
    setSelection(next);
    setPlayback(current => ({status:nextPath ? 'playing' : 'idle', segment:0, run:current.run + 1}));
  }

  function playExample(sourceId: string, destinationId: string, pathOverride?: JourneyPath | null) {
    if (sourceId === destinationId || ![sourceId, destinationId].every(id => endpoints.some(device => device.id === id))) return;
    startSelection({sourceId, destinationId}, pathOverride);
  }

  function togglePlayback() {
    setPlayback(current => ({...current, status:current.status === 'playing' ? 'paused' : 'playing'}));
  }

  function replay() {
    setPlayback(current => ({status:'playing', segment:0, run:current.run + 1}));
  }

  function reset() {
    setSelection({sourceId:null, destinationId:null});
    setPlayback(current => ({status:'idle', segment:0, run:current.run + 1}));
  }

  return {selection, endpoints, path, playback, active:segments[playback.segment], choose, playExample, togglePlayback, replay, reset};
}

export type PacketJourney = ReturnType<typeof usePacketJourney>;

export function PacketEnvelope({journey, points, mobile = false}: {journey: PacketJourney; points: Map<string, Point>; mobile?: boolean}) {
  const segment = journey.active;
  if (!journey.path || !segment || journey.playback.status === 'idle') return null;
  const from = points.get(segment.from), to = points.get(segment.to);
  if (!from || !to) return null;
  const size = mobile ? 1.5 : 1.1;
  const dropped = journey.playback.status === 'complete' && Boolean(journey.path.acl?.blockedAt || journey.path.vlanBlock || journey.path.natBlock);
  const style = {
    '--packet-start':`translate(${from.x}px, ${from.y}px) scale(${size})`,
    '--packet-end':`translate(${to.x}px, ${to.y}px) scale(${size})`,
    animationDuration:`${PACKET_TRANSITION_MS}ms`,
    animationPlayState:journey.playback.status === 'paused' ? 'paused' : 'running',
  } as CSSProperties;
  return <g key={`${journey.playback.run}-${journey.playback.segment}`} className={`packet-envelope is-${segment.phase}${dropped ? ' is-blocked' : ''}`} style={style} aria-hidden="true">
    <rect x="-16" y="-11" width="32" height="22" rx="3"/>
    <path d={dropped ? 'M-5-5L5 5M5-5L-5 5' : 'M-14 -8 0 2 14 -8'}/>
  </g>;
}

type EndpointControls = Pick<PacketJourney, 'selection' | 'choose' | 'reset'> & {
  endpoints: ReadonlyArray<Pick<JourneyDevice, 'id' | 'label'>>;
};

export function PacketJourneySetup({journey, poweredOff, title = 'Ping illustration setup'}: {
  journey: EndpointControls;
  poweredOff?: ReadonlySet<string>;
  title?: string;
}) {
  const {sourceId, destinationId} = journey.selection;
  const sourceSelect = useRef<HTMLSelectElement>(null);
  return <section className="packet-journey-setup" aria-label={title}>
    <div className="packet-journey-endpoints">
      <label>Source
        <select ref={sourceSelect} value={sourceId ?? ''} onChange={event => journey.choose(event.currentTarget.value || null, 'sourceId')}>
          <option value="">Choose</option>
          {journey.endpoints.filter(device => device.id !== destinationId).map(device => <option key={device.id} value={device.id} disabled={poweredOff?.has(device.id)}>{device.label}{poweredOff?.has(device.id) ? ' · Off' : ''}</option>)}
        </select>
      </label>
      <span aria-hidden="true">→</span>
      <label>Destination
        <select value={destinationId ?? ''} onChange={event => journey.choose(event.currentTarget.value || null, 'destinationId')}>
          <option value="">Choose</option>
          {journey.endpoints.filter(device => device.id !== sourceId).map(device => <option key={device.id} value={device.id} disabled={poweredOff?.has(device.id)}>{device.label}{poweredOff?.has(device.id) ? ' · Off' : ''}</option>)}
        </select>
      </label>
      <button type="button" className="lab-clear" disabled={!sourceId && !destinationId} onClick={() => {
        journey.reset();
        sourceSelect.current?.focus({preventScroll:true});
      }}>Clear</button>
    </div>
  </section>;
}

function segmentDescription(journey: PacketJourney, devices: JourneyDevice[]) {
  const segment = journey.active;
  const {sourceId, destinationId} = journey.selection;
  const label = (id: string) => devices.find(device => device.id === id)?.label ?? id;
  const acl = journey.path?.acl;
  const vlanBlock = journey.path?.vlanBlock;
  const natBlock = journey.path?.natBlock;
  if (natBlock && (journey.playback.status === 'complete' || (segment?.from === natBlock.deviceId && segment.to === natBlock.deviceId))) {
    return natBlock.reason;
  }
  if (vlanBlock) {
    if (journey.playback.status === 'complete' || (segment?.from === vlanBlock.atNode && segment.to === vlanBlock.atNode)) {
      return `VLAN ${vlanBlock.vlan} cannot cross the trunk from ${label(vlanBlock.atNode)}.`;
    }
    if (segment) return `${label(segment.from)} sends traffic toward ${label(segment.to)}.`;
  }
  if (journey.playback.status === 'complete' && acl?.blockedAt) {
    const drop = acl.blockedAt;
    return `${drop.deviceId} blocked the ${acl.service} ${drop.phase} on inbound ${drop.ingressPort}.`;
  }
  if (journey.playback.status === 'complete' && sourceId) return `The example reply reached ${label(sourceId)}.`;
  if (!segment) {
    if (!sourceId) return 'Choose a source device.';
    if (!destinationId) return 'Choose a different device as the destination.';
    return `No illustrated path from ${label(sourceId)} to ${label(destinationId)}.`;
  }
  const from = label(segment.from), to = label(segment.to);
  if (acl) {
    if (segment.from === (segment.phase === 'request' ? sourceId : destinationId)) return `${from} sends the ${acl.service} ${segment.phase}.`;
    return `${from} forwards the ${segment.phase} toward ${to}.`;
  }
  if (segment.phase === 'reply') return segment.from === destinationId
    ? `${from} sends the ICMP echo reply.` : `${from} forwards the reply toward ${to}.`;
  if (segment.from === sourceId) return `${from} sends an ICMP echo request.`;
  const type = devices.find(device => device.id === segment.from)?.kind.toLowerCase() ?? '';
  if (type.includes('layer 3 switch')) return `${from} can switch or route the request toward ${to}.`;
  if (type.includes('switch')) return `${from} forwards the frame toward ${to}.`;
  return `${from} checks the route toward ${to}.`;
}

type PacketAddresses = {
  sourceIp: string;
  destinationIp: string;
  changed?: 'source' | 'destination';
  mapping: string;
};

export function PacketJourneyPlayback({journey, devices, showPath = false, note, addresses, stepText, vlans}: {
  journey: PacketJourney;
  devices: JourneyDevice[];
  showPath?: boolean;
  note?: string;
  addresses?: PacketAddresses;
  stepText?: string;
  vlans?: ReadonlyMap<string, number>;
}) {
  const source = devices.find(device => device.id === journey.selection.sourceId)?.label;
  const destination = devices.find(device => device.id === journey.selection.destinationId)?.label;
  const {status} = journey.playback;
  const drop = journey.path?.acl?.blockedAt;
  const vlanBlock = journey.path?.vlanBlock;
  const natBlock = journey.path?.natBlock;
  const block = drop || vlanBlock || natBlock;
  const dropped = status === 'complete' && block;
  const noRoute = Boolean(source && destination && !journey.path);
  const stages = ['Select', 'Request', ...(block?.phase === 'request' ? [] : ['Reply']), dropped ? 'Blocked' : 'Finish'];
  const activeStage = noRoute ? -1 : !journey.path ? 0 : status === 'complete' ? stages.length - 1 : journey.active?.phase === 'reply' ? 2 : 1;
  const stateLabel = dropped ? 'Blocked' : noRoute ? 'No route' : status === 'complete' ? 'Complete' : status === 'paused' ? 'Paused' : 'Playing';
  const service = journey.path?.acl?.service;
  const vlanStep = vlans && !vlanBlock ? describeVlanPlayback(journey.path, journey.active, vlans, status === 'complete') : undefined;
  const route = showPath && journey.path
    ? journey.path.nodes.map(id => devices.find(device => device.id === id)?.label ?? id).join(' → ')
    : undefined;
  return <section className={`packet-playback${vlans ? ' is-vlan' : ''}`} aria-label={service ? `${service} playback` : 'Ping process'}>
    <div className="packet-playback-top">
      <span className="packet-journey-kicker">Packet playback</span>
      {(journey.path || noRoute) && <span className={`packet-playback-state${dropped || noRoute ? ' is-blocked' : ''}`}>{stateLabel}</span>}
      <LabPanelButton label="Packet details" iconOnly>
        {source && destination && <h3>{source} → {destination}{service ? ` · ${service}` : ''}</h3>}
        {route && <p className="packet-path-caption">{route}</p>}
        {addresses && <p>{addresses.mapping}</p>}
        {status === 'complete' && drop && <div className="packet-acl-rule"><strong>Matching rule · {drop.aclName}</strong><code>{drop.rule}</code></div>}
        {status === 'complete' && vlanBlock && <p>VLAN {vlanBlock.vlan} is not allowed on the trunk from {vlanBlock.atNode}.</p>}
        {status === 'complete' && natBlock && <p>{natBlock.reason}</p>}
        <p>{note ?? 'Illustration only. Real paths depend on routes and rules.'}</p>
      </LabPanelButton>
    </div>
    <ol role="list" aria-label="Packet stages" className={`packet-process${dropped ? ' has-drop' : ''}`}>{stages.map((stage, index) => <li key={stage} aria-current={index === activeStage ? 'step' : undefined} className={index < activeStage ? 'is-done' : undefined}><span>{stage}</span></li>)}</ol>
    {addresses && <div className="packet-addresses">
      <dl aria-label="Packet IP addresses">
        <div className={addresses.changed === 'source' ? 'is-changed' : undefined}><dt>Source</dt><dd>{addresses.sourceIp}</dd></div>
        <div className={addresses.changed === 'destination' ? 'is-changed' : undefined}><dt>Destination</dt><dd>{addresses.destinationIp}</dd></div>
      </dl>
    </div>}
    <div className="packet-playback-detail">
      <p aria-live={status === 'playing' ? 'off' : 'polite'}>{stepText ?? vlanStep ?? segmentDescription(journey, devices)}</p>
      {journey.path && <button type="button" onClick={status === 'complete' ? journey.replay : journey.togglePlayback}>{status === 'complete' ? 'Replay' : status === 'paused' ? 'Resume' : 'Pause'}</button>}
    </div>
    {(route || note) && <aside className="packet-context">
      {route && <div><h3>Packet path</h3><p>{route}</p></div>}
      {note && <div><h3>Lab note</h3><p>{note}</p></div>}
    </aside>}
  </section>;
}
