import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

async function loadModel(file) {
  const source = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), 'utf8');
  const options = {compilerOptions:{module:typescript.ModuleKind.ESNext, target:typescript.ScriptTarget.ES2022}};
  const {outputText} = typescript.transpileModule(source, options);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

const {buildNatScenario} = await loadModel('natScenario');
const {buildPingSegments, findPhysicalPath} = await loadModel('packetJourney');
const labs = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const {devices, links} = labs.find(lab => lab.day === 45);
const path = (source, destination) => findPhysicalPath(devices, links, source, destination);

test('the lab rewrites each PC source when R1 forwards outside and restores the reply destination', () => {
  for (const [source, privateIp] of [['PC1', '172.16.0.1'], ['PC2', '172.16.0.2'], ['PC3', '172.16.0.3']]) {
    const example = path(source, '8.8.8.8');
    const segments = buildPingSegments(example);
    const {routerId, destinationIp, outsideIp, frames} = buildNatScenario(devices, links, example);
    assert.equal(routerId, 'R1');
    assert.equal(destinationIp, '8.8.8.8');
    assert.equal(outsideIp, '203.0.113.1');
    assert.deepEqual(frames.map(frame => [frame.sourceIp, frame.destinationIp, frame.change]), [
      [privateIp, destinationIp, null],
      [privateIp, destinationIp, null],
      [outsideIp, destinationIp, 'translate-source'],
      [outsideIp, destinationIp, null],
      [destinationIp, outsideIp, null],
      [destinationIp, outsideIp, null],
      [destinationIp, privateIp, 'restore-destination'],
      [destinationIp, privateIp, null],
    ]);
    assert.equal(frames.length, segments.length);
    assert.equal(segments[frames.findIndex(frame => frame.change === 'translate-source')].linkId, 'link-2');
    assert.equal(segments[frames.findIndex(frame => frame.change === 'restore-destination')].linkId, 'link-3');
  }
});

test('local pings and a request initiated by the outside server have no modeled translation', () => {
  for (const [source, destination] of [['PC1', 'PC2'], ['PC1', 'R1'], ['8.8.8.8', 'PC1']]) {
    assert.equal(buildNatScenario(devices, links, path(source, destination)), null);
  }
});

test('translation needs a matching source ACL and the configured inside and outside boundary', () => {
  const example = path('PC1', '8.8.8.8');
  const replaceConfig = (former, replacement) => devices.map(device => device.id === 'R1'
    ? {...device, config: device.config.map(line => line.trim() === former ? replacement : line)} : device);

  assert.equal(buildNatScenario(replaceConfig('access-list 1 permit 172.16.0.0 0.0.0.255', 'access-list 1 permit 172.17.0.0 0.0.0.255'), links, example), null);
  assert.equal(buildNatScenario(replaceConfig('ip nat outside', 'ip nat inside'), links, example), null);
  assert.equal(buildNatScenario(replaceConfig('ip address 203.0.113.1 255.255.255.252', 'ip address 203.0.113.9 255.255.255.252'), links, example).outsideIp, '203.0.113.9');
});

test('the inside-to-upstream-router request receives the interface PAT translation', () => {
  const request = path('PC1', 'INTERNET');
  const result = buildNatScenario(devices, links, request);
  assert.equal(result.destinationIp, '203.0.113.2');
  assert.equal(result.outsideIp, '203.0.113.1');
  assert.deepEqual(result.frames.map(frame => [frame.sourceIp, frame.destinationIp]), [
    ['172.16.0.1', '203.0.113.2'],
    ['172.16.0.1', '203.0.113.2'],
    ['203.0.113.1', '203.0.113.2'],
    ['203.0.113.2', '203.0.113.1'],
    ['203.0.113.2', '172.16.0.1'],
    ['203.0.113.2', '172.16.0.1'],
  ]);
});

test('outside-initiated requests stop at INTERNET where no private-subnet route is saved', async () => {
  const {buildNatJourney} = await loadModel('natScenario');
  for (const source of ['INTERNET', '8.8.8.8']) {
    for (const target of ['PC1', 'PC2', 'PC3']) {
      const result = buildNatJourney(devices, links, path(source, target));
      assert.equal(result.natBlock.deviceId, 'INTERNET', source + ' → ' + target);
      assert.match(result.natBlock.reason, /no saved route/);
      const last = result.natBlock.segments.at(-1);
      assert.equal(last.from, 'INTERNET');
      assert.equal(last.to, 'INTERNET');
      assert.equal(last.phase, 'request');
      assert.equal(buildNatScenario(devices, links, result), null);
    }
  }
});

test('the outside source is not blocked by NAT merely because it initiates a request', async () => {
  const {buildNatJourney} = await loadModel('natScenario');
  const outside = path('8.8.8.8', 'PC1');
  const routedDevices = devices.map(device => device.id === 'INTERNET'
    ? {...device, config:[...device.config, 'ip route 172.16.0.0 255.255.255.0 203.0.113.1']}
    : device);
  assert.equal(buildNatJourney(routedDevices, links, outside), outside);
  assert.equal(buildNatJourney(devices, links, path('8.8.8.8', 'R1')).natBlock, undefined);
});

test('all selectable NAT-lab endpoint pairs keep the saved route and translation boundary', async () => {
  const {buildNatJourney} = await loadModel('natScenario');
  const endpoints = ['PC1', 'PC2', 'PC3', 'R1', 'INTERNET', '8.8.8.8'];
  for (const source of endpoints) {
    for (const destination of endpoints) {
      if (source === destination) continue;
      const result = buildNatJourney(devices, links, path(source, destination));
      const fromOutside = ['INTERNET', '8.8.8.8'].includes(source);
      const toInsidePc = destination.startsWith('PC');
      assert.equal(Boolean(result.natBlock), fromOutside && toInsidePc, source + ' → ' + destination);
      const fromInsidePc = source.startsWith('PC');
      const toOutside = ['INTERNET', '8.8.8.8'].includes(destination);
      assert.equal(Boolean(buildNatScenario(devices, links, result)), fromInsidePc && toOutside, source + ' → ' + destination);
    }
  }
});
