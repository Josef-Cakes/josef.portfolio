import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dataPath = new URL('../src/data/ospf-topology.json', import.meta.url);
function topology() {
  assert.ok(existsSync(dataPath), 'the supplied Packet Tracer topology must be available');
  return JSON.parse(readFileSync(dataPath, 'utf8'));
}

test('the map preserves the reference connections and addressing', () => {
  const { nodes, links } = topology();
  assert.deepEqual(new Set(nodes.map(node => node.id)), new Set(['ISP', 'R1', 'R2', 'R3', 'R4', 'SW1', 'PC1']));
  const connections = Object.fromEntries(links.map(link => [[link.from, link.to].sort().join('-'), link.network]));
  assert.deepEqual(connections, {
    'ISP-R1': '203.0.113.0/30',
    'R1-R2': '10.0.12.0/30',
    'R1-R3': '10.0.13.0/30',
    'R2-R4': '10.0.24.0/30',
    'R3-R4': '10.0.34.0/30',
    'R4-SW1': '192.168.4.0/24',
    'PC1-SW1': '192.168.4.0/24',
  });
});

test('both illustrated paths follow real connections through opposite sides of the ring', () => {
  const { links, paths } = topology();
  const connections = new Set(links.map(link => [link.from, link.to].sort().join('-')));
  assert.deepEqual(paths.map(path => path.nodes), [
    ['ISP', 'R1', 'R2', 'R4', 'SW1', 'PC1'],
    ['ISP', 'R1', 'R3', 'R4', 'SW1', 'PC1'],
  ]);
  for (const path of paths) {
    for (let index = 0; index < path.nodes.length - 1; index++) {
      assert.ok(connections.has([path.nodes[index], path.nodes[index + 1]].sort().join('-')), `${path.id} crosses an unconnected pair`);
    }
  }
});

test('the LAN gateway and endpoint retain the addresses shown in the reference', () => {
  const { nodes } = topology();
  const facts = id => nodes.find(node => node.id === id)?.facts.join(' ') ?? '';
  assert.match(facts('R4'), /192\.168\.4\.254\/24/);
  assert.match(facts('PC1'), /192\.168\.4\.1\/24/);
  assert.match(facts('ISP'), /203\.0\.113\.2\/30/);
  assert.match(facts('R1'), /203\.0\.113\.1\/30/);
});
