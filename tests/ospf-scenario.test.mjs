import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

const source = readFileSync(new URL('../src/ospfScenario.ts', import.meta.url), 'utf8');
const javascript = typescript.transpileModule(source, {compilerOptions:{module:typescript.ModuleKind.ESNext}}).outputText;
const {buildOspfScenario, OSPF_RING_COSTS, OSPF_DAY28_COSTS} = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);
const ring = JSON.parse(readFileSync(new URL('../src/data/ospf-topology.json', import.meta.url), 'utf8'));
const records = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const day28 = records.find(lab => lab.day === 28);
const ringDemo = (...down) => buildOspfScenario(ring.links, 'PC1', 'R1', OSPF_RING_COSTS, new Set(down));
const day28Demo = (...down) => buildOspfScenario(day28.links, 'PC1', 'PC2', OSPF_DAY28_COSTS, new Set(down));

test('the ring prefers the lower cost of two paths with the same hop count', () => {
  const {active, standby} = ringDemo();
  assert.deepEqual(active.path.nodes, ['PC1', 'SW1', 'R4', 'R2', 'R1']);
  assert.deepEqual(active.costs, [0, 0, 10, 10]);
  assert.equal(active.cost, 20);
  assert.deepEqual(standby.path.nodes, ['PC1', 'SW1', 'R4', 'R3', 'R1']);
  assert.equal(standby.cost, 40);
});

test('the ring switches to the remaining route after link loss and returns when restored', () => {
  const result = ringDemo('r1-r2');
  assert.equal(result.routes[0].available, false);
  assert.deepEqual(result.active.path.links, ['sw1-pc1', 'r4-sw1', 'r3-r4', 'r1-r3']);
  assert.equal(result.active.cost, 40);
  assert.equal(result.standby, null);
  assert.equal(ringDemo().active.cost, 20);
  assert.equal(ringDemo('r1-r2', 'r1-r3').active, null);
});

test('losing a backup link retains the preferred route and losing a shared access link removes both', () => {
  assert.equal(ringDemo('r3-r4').active.cost, 20);
  assert.equal(ringDemo('r3-r4').standby, null);
  assert.equal(ringDemo('sw1-pc1').active, null);
});

test('the saved Day 28 topology has a single path and cannot switch to an invented backup', () => {
  const {active, routes, standby} = day28Demo();
  assert.equal(routes.length, 1);
  assert.equal(standby, null);
  assert.deepEqual(active.path.nodes, ['PC1', 'SW1', 'R1', 'R2', 'SW3', 'R4', 'R3', 'SW2', 'PC2']);
  assert.deepEqual(active.costs.filter(Boolean), [64, 1, 1]);
  assert.equal(active.cost, 66);
  assert.equal(day28Demo('link-1').active, null);
  assert.equal(day28Demo('link-7').active, null);
  assert.equal(day28Demo('link-5').active.cost, 66);
});

test('the Day 28 shared switched segment counts the outgoing router interface once in either direction', () => {
  for (const [source, destination] of [['R2', 'R4'], ['R4', 'R2'], ['R2', 'R5'], ['R5', 'R2']]) {
    const result = buildOspfScenario(day28.links, source, destination, OSPF_DAY28_COSTS);
    assert.equal(result.active.cost, 1);
    assert.equal(result.active.path.nodes[1], 'SW3');
  }
});
