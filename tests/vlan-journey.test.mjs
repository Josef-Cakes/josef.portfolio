import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

const source = readFileSync(new URL('../src/packetJourney.ts', import.meta.url), 'utf8');
const javascript = typescript.transpileModule(source, {compilerOptions: {module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022}}).outputText;
const { buildPingSegments, describeVlanPlayback, findVlanPath, getAccessVlans } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);
const lab = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8')).find(record => record.day === 18);
const devices = lab.devices.map(device => ({...device, label:device.id}));

test('VLAN labels come from the saved access ports', () => {
  assert.deepEqual(Object.fromEntries(getAccessVlans(devices, lab.links)), {
    PC1:10, PC2:10, PC3:30, PC4:30, PC5:20, PC6:10, PC7:10,
  });
});

test('same-VLAN paths switch frames locally or across the trunk', () => {
  assert.deepEqual(findVlanPath(devices, lab.links, 'PC1', 'PC2'), {
    nodes:['PC1', 'SW1', 'PC2'], links:['link-1', 'link-2'],
  });
  assert.deepEqual(findVlanPath(devices, lab.links, 'PC1', 'PC6'), {
    nodes:['PC1', 'SW1', 'SW2', 'PC6'], links:['link-1', 'link-6', 'link-9'],
  });
});

test('different VLANs route via SW2 even when both PCs are plugged into SW1', () => {
  const path = findVlanPath(devices, lab.links, 'PC1', 'PC3');
  assert.deepEqual(path, {
    nodes:['PC1', 'SW1', 'SW2', 'SW1', 'PC3'],
    links:['link-1', 'link-6', 'link-6', 'link-3'],
    vlanRouting:{deviceId:'SW2', sourceVlan:10, destinationVlan:30},
  });
  assert.deepEqual(buildPingSegments(path).filter(segment => segment.linkId === 'link-6').map(segment => [segment.from, segment.to]), [
    ['SW1', 'SW2'], ['SW2', 'SW1'], ['SW1', 'SW2'], ['SW2', 'SW1'],
  ]);
  const mission = findVlanPath(devices, lab.links, lab.mission.source, lab.mission.destination);
  assert.deepEqual(mission.nodes, ['PC1', 'SW1', 'SW2', 'PC5']);
  assert.deepEqual(mission.vlanRouting, {deviceId:'SW2', sourceVlan:10, destinationVlan:20});
});

test('an excluded VLAN cannot be routed across the trunk while other local paths remain available', () => {
  const changed = devices.map(device => device.id === 'SW2' ? {
    ...device, config:device.config.map(line => line.trim() === 'switchport trunk allowed vlan 10,30'
      ? ' switchport trunk allowed vlan 10' : line),
  } : device);
  assert.equal(findVlanPath(changed, lab.links, 'PC1', 'PC3'), null);
  assert.deepEqual(findVlanPath(changed, lab.links, 'PC3', 'PC4').nodes, ['PC3', 'SW1', 'PC4']);
  assert.deepEqual(findVlanPath(devices, lab.links, 'PC1', 'R1').nodes, ['PC1', 'SW1', 'SW2', 'R1']);
});

test('playback explains a same-VLAN trunk without describing it as routing', () => {
  const vlans = getAccessVlans(devices, lab.links);
  const path = findVlanPath(devices, lab.links, 'PC1', 'PC6');
  const [request, trunk, access, ...reply] = buildPingSegments(path);

  assert.match(describeVlanPlayback(path, request, vlans, false), /within VLAN 10/);
  assert.match(describeVlanPlayback(path, trunk, vlans, false), /trunk.*VLAN 10/i);
  assert.match(describeVlanPlayback(path, access, vlans, false), /SW2.*within VLAN 10/);
  assert.match(describeVlanPlayback(path, reply.at(-1), vlans, true), /reply.*stayed in VLAN 10/i);
});

test('playback identifies the gateway and reverses the VLAN change on the reply', () => {
  const vlans = getAccessVlans(devices, lab.links);
  const path = findVlanPath(devices, lab.links, 'PC1', 'PC3');
  const segments = buildPingSegments(path);
  const captions = segments.map(segment => describeVlanPlayback(path, segment, vlans, false));

  assert.match(captions[0], /PC1.*VLAN 10 gateway/);
  assert.match(captions[1], /trunk.*VLAN 10/i);
  assert.match(captions[2], /SW2.*10 → VLAN 30/);
  assert.match(captions[4], /PC3.*VLAN 30 gateway/);
  assert.match(captions[5], /trunk.*VLAN 30/i);
  assert.match(captions[6], /SW2.*30 → VLAN 10/);
  assert.match(describeVlanPlayback(path, segments.at(-1), vlans, true), /reply.*SW2.*VLAN 30 → 10/i);
});
