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

test('ring paths match an independent shortest-path calculation for every ring failure combination', () => {
  const nodes = ring.nodes.map(node => node.id);
  const cuttable = ['r1-r2', 'r1-r3', 'r2-r4', 'r3-r4'];
  const edgeCost = link => OSPF_RING_COSTS[link.id] ?? 0;

  for (let mask = 0; mask < 1 << cuttable.length; mask++) {
    const down = new Set(cuttable.filter((_, index) => mask & (1 << index)));
    const distance = new Map(nodes.map(source => [
      source,
      new Map(nodes.map(destination => [destination, source === destination ? 0 : Infinity])),
    ]));
    for (const link of ring.links) {
      if (down.has(link.id)) continue;
      distance.get(link.from).set(link.to, edgeCost(link));
      distance.get(link.to).set(link.from, edgeCost(link));
    }

    for (const via of nodes) for (const from of nodes) for (const to of nodes) {
      distance.get(from).set(to, Math.min(distance.get(from).get(to), distance.get(from).get(via) + distance.get(via).get(to)));
    }

    for (const source of nodes) for (const destination of nodes) {
      if (source === destination) continue;
      const result = buildOspfScenario(ring.links, source, destination, OSPF_RING_COSTS, down);
      const expected = distance.get(source).get(destination);
      const context = `${source} → ${destination}, disabled: ${[...down].join(', ') || 'none'}`;
      if (!Number.isFinite(expected)) {
        assert.equal(result.active, null, context);
        continue;
      }
      assert.equal(result.active?.cost, expected, context);
      assert.equal(result.active.path.nodes[0], source, context);
      assert.equal(result.active.path.nodes.at(-1), destination, context);
      assert.ok(result.active.path.links.every(id => !down.has(id)), context);
      assert.equal(new Set(result.active.path.nodes).size, result.active.path.nodes.length, context);
    }
  }
});

test('Day 28 path loss follows the saved topology and respects each switched-segment branch', () => {
  const required = ['link-1', 'link-2', 'link-3', 'link-4', 'link-6', 'link-7', 'link-8', 'link-9'];
  for (const link of required) assert.equal(day28Demo(link).active, null, link);
  for (const link of ['link-5', 'link-10']) assert.deepEqual(day28Demo(link).active.path.nodes,
    ['PC1', 'SW1', 'R1', 'R2', 'SW3', 'R4', 'R3', 'SW2', 'PC2'], link);
});
