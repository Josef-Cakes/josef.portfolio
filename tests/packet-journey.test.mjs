import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

// Run the real TypeScript implementation on Node versions without native type stripping.
const source = readFileSync(new URL('../src/packetJourney.ts', import.meta.url), 'utf8');
const javascript = typescript.transpileModule(source, {compilerOptions: {module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022}}).outputText;
const { buildJourneySteps, buildPingSegments, findPhysicalPath, isPingEndpoint, selectPingEndpoint, PACKET_TRANSITION_MS } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);

const labs = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const lab = day => labs.find(item => item.day === day);
const nodes = record => record.devices.map(device => ({
  id: device.id,
  label: device.id,
  kind: device.kind,
  gateway: device.gateway,
  addresses: device.addresses,
  config: device.config,
}));

test('the ping illustration follows every saved link out and back in half-second transitions', () => {
  const record = lab(28);
  const path = findPhysicalPath(nodes(record), record.links, 'PC1', 'R2');
  const segments = buildPingSegments(path);
  assert.equal(PACKET_TRANSITION_MS, 500);
  assert.deepEqual(segments.map(({from, to, linkId, phase}) => ({from, to, linkId, phase})), [
    {from:'PC1', to:'SW1', linkId:'link-3', phase:'request'},
    {from:'SW1', to:'R1', linkId:'link-2', phase:'request'},
    {from:'R1', to:'R2', linkId:'link-1', phase:'request'},
    {from:'R2', to:'R1', linkId:'link-1', phase:'reply'},
    {from:'R1', to:'SW1', linkId:'link-2', phase:'reply'},
    {from:'SW1', to:'PC1', linkId:'link-3', phase:'reply'},
  ]);
});

test('a missing or zero-link path cannot produce a packet animation', () => {
  assert.deepEqual(buildPingSegments(null), []);
  assert.deepEqual(buildPingSegments({nodes:['PC1'], links:[]}), []);
});

test('endpoint selection accepts two PCs and keeps source and destination distinct when edited', () => {
  const empty = {sourceId:null, destinationId:null};
  const source = selectPingEndpoint(empty, 'PC1');
  assert.equal(selectPingEndpoint(source, 'PC1'), source);
  const pair = selectPingEndpoint(source, 'PC2');
  assert.deepEqual(pair, {sourceId:'PC1', destinationId:'PC2'});
  assert.equal(selectPingEndpoint(pair, 'PC2', 'sourceId'), pair);
  assert.deepEqual(selectPingEndpoint(pair, 'PC3'), {sourceId:'PC1', destinationId:'PC3'});
  assert.deepEqual(selectPingEndpoint(pair, 'R1', 'sourceId'), {sourceId:'R1', destinationId:'PC2'});
});

test('the saved labs have two PC endpoints with an illustrated request and reply', () => {
  for (const record of labs) {
    const devices = nodes(record);
    const pcs = devices.filter(device => device.kind === 'PC' && isPingEndpoint(device));
    assert.ok(pcs.length >= 2, `Day ${record.day} needs at least two selectable PCs`);
    for (const source of pcs) {
      for (const destination of pcs.filter(device => device !== source)) {
        const segments = buildPingSegments(findPhysicalPath(devices, record.links, source.id, destination.id));
        assert.equal(segments[0]?.from, source.id);
        assert.equal(segments.find(segment => segment.phase === 'reply')?.from, destination.id);
        assert.equal(segments.at(-1)?.to, source.id);
      }
    }
    assert.ok(devices.filter(device => device.kind === 'Switch').every(device => !isPingEndpoint(device)));
  }
});

test('each lab mission can play its example through the device visitors are asked to notice', () => {
  const teachingDevices = {18:'SW2', 28:'R1', 29:'R1', 35:'R1', 45:'R1'};
  for (const record of labs) {
    const {source, destination} = record.mission;
    const devices = nodes(record);
    const endpointIds = devices.filter(isPingEndpoint).map(device => device.id);
    assert.notEqual(source, destination);
    assert.ok(endpointIds.includes(source) && endpointIds.includes(destination), `Day ${record.day} needs two playable endpoints`);
    const path = findPhysicalPath(devices, record.links, source, destination);
    assert.ok(path?.nodes.includes(teachingDevices[record.day]), `Day ${record.day} should pass through the teaching device`);
    assert.ok(buildPingSegments(path).length > 0);
  }
});

test('a selected OSPF path is followed between the chosen endpoints', () => {
  const record = JSON.parse(readFileSync(new URL('../src/data/ospf-topology.json', import.meta.url), 'utf8'));
  const devices = record.nodes.map(device => ({id: device.id, label: device.label, kind: device.type}));
  const path = findPhysicalPath(devices, record.links, 'PC1', 'R1', record.paths.find(item => item.id === 'lower').nodes);
  assert.deepEqual(path, {nodes: ['PC1', 'SW1', 'R4', 'R3', 'R1'], links: ['sw1-pc1', 'r4-sw1', 'r3-r4', 'r1-r3']});
  const otherRouter = findPhysicalPath(devices, record.links, 'PC1', 'R2', record.paths.find(item => item.id === 'lower').nodes);
  assert.ok(otherRouter);
  assert.deepEqual(otherRouter.nodes, ['PC1', 'SW1', 'R4', 'R2']);
});

test('the OSPF journey follows the saved PC-to-router cables, including the serial link', () => {
  const record = lab(28);
  const devices = nodes(record);
  const path = findPhysicalPath(devices, record.links, 'PC1', 'R2');
  assert.deepEqual(path, { nodes: ['PC1', 'SW1', 'R1', 'R2'], links: ['link-3', 'link-2', 'link-1'] });
  const steps = buildJourneySteps(devices, record.links, path);
  assert.deepEqual(steps.map(step => step.deviceId), ['PC1', 'SW1', 'R1', 'R2']);
  assert.match(steps[0].description, /10\.0\.1\.254/);
  assert.match(steps[0].description, /192\.168\.12\.2/);
  assert.match(steps[0].description, /different subnet/i);
  assert.match(steps[2].description, /serial/i);
  assert.match(steps[3].description, /reply/i);
});

test('a same-subnet HSRP router address is reached directly instead of through the virtual gateway', () => {
  const record = lab(29);
  const devices = nodes(record);
  const path = findPhysicalPath(devices, record.links, 'PC1', 'R1');
  assert.ok(path);
  const source = buildJourneySteps(devices, record.links, path)[0].description;
  assert.match(source, /10\.0\.1\.253/);
  assert.match(source, /same subnet/i);
  assert.doesNotMatch(source, /gateway \(10\.0\.1\.254\)/);
});

test('multilayer switches are explained as possible routing points, not only bridges', () => {
  const record = lab(18);
  const devices = nodes(record);
  const path = findPhysicalPath(devices, record.links, 'PC1', 'R1');
  assert.ok(path);
  assert.deepEqual(path.nodes, ['PC1', 'SW1', 'SW2', 'R1']);
  const step = buildJourneySteps(devices, record.links, path).find(item => item.deviceId === 'SW2');
  assert.match(step.description, /rout/i);
});

test('a saved NAT rule is mentioned only when its router is an intermediate hop', () => {
  const record = lab(45);
  const devices = nodes(record);
  const transit = findPhysicalPath(devices, record.links, 'PC1', 'INTERNET');
  assert.ok(transit);
  const r1 = buildJourneySteps(devices, record.links, transit).find(item => item.deviceId === 'R1');
  assert.match(r1.description, /NAT|PAT/);
  const destination = findPhysicalPath(devices, record.links, 'PC1', 'R1');
  assert.ok(destination);
  const final = buildJourneySteps(devices, record.links, destination).at(-1);
  assert.doesNotMatch(final.description, /NAT|PAT/);
});

test('the path finder handles loops, disconnected devices, and does not use PCs as bridges', () => {
  const devices = [
    { id: 'PC1', kind: 'PC', label: 'PC1' },
    { id: 'PC2', kind: 'PC', label: 'PC2' },
    { id: 'SW1', kind: 'Switch', label: 'SW1' },
    { id: 'SW2', kind: 'Switch', label: 'SW2' },
    { id: 'R1', kind: 'Router', label: 'R1' },
    { id: 'R2', kind: 'Router', label: 'R2' },
  ];
  const links = [
    { id: 'a', from: 'PC1', to: 'PC2' },
    { id: 'b', from: 'PC2', to: 'R1' },
    { id: 'c', from: 'PC1', to: 'SW1' },
    { id: 'd', from: 'SW1', to: 'SW2' },
    { id: 'e', from: 'SW2', to: 'SW1' },
    { id: 'f', from: 'SW2', to: 'R1' },
  ];
  const path = findPhysicalPath(devices, links, 'PC1', 'R1');
  assert.ok(path);
  assert.deepEqual(path.nodes, ['PC1', 'SW1', 'SW2', 'R1']);
  assert.equal(findPhysicalPath(devices, links, 'PC1', 'R2'), null);
  assert.equal(findPhysicalPath(devices, links, 'PC1', 'missing'), null);
});

test('every PC and router pair in the saved labs has a connected example path', () => {
  for (const record of labs) {
    const devices = nodes(record);
    for (const pc of devices.filter(device => device.kind === 'PC')) {
      for (const router of devices.filter(device => device.kind === 'Router')) {
        const path = findPhysicalPath(devices, record.links, pc.id, router.id);
        assert.ok(path, `Day ${record.day}: no path from ${pc.id} to ${router.id}`);
        assert.equal(path.nodes[0], pc.id);
        assert.equal(path.nodes.at(-1), router.id);
        assert.equal(path.links.length, path.nodes.length - 1);
        path.links.forEach((id, index) => {
          const link = record.links.find(item => item.id === id);
          assert.ok(link && [link.from, link.to].includes(path.nodes[index]) && [link.from, link.to].includes(path.nodes[index + 1]));
        });
      }
    }
  }
});
