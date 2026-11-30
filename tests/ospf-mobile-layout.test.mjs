import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const mobileLayoutPath = new URL('../src/data/ospf-mobile-layout.json', import.meta.url);
const topologyPath = new URL('../src/data/ospf-topology.json', import.meta.url);

test('the phone diagram keeps every device visible with separate tap targets', () => {
  assert.ok(existsSync(mobileLayoutPath), 'a phone-sized topology layout must exist');
  const layout = JSON.parse(readFileSync(mobileLayoutPath, 'utf8'));
  const topology = JSON.parse(readFileSync(topologyPath, 'utf8'));
  assert.deepEqual(new Set(Object.keys(layout.nodes)), new Set(topology.nodes.map(node => node.id)));
  for (const [id, position] of Object.entries(layout.nodes)) {
    assert.ok(position.x >= 34 && position.x <= layout.width - 34, `${id} is clipped horizontally`);
    assert.ok(position.y >= 34 && position.y <= layout.height - 50, `${id} or its label is clipped vertically`);
  }
  const positions = Object.values(layout.nodes);
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      assert.ok(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y) >= 68, 'device tap targets overlap');
    }
  }
});

test('the phone layout retains every subnet label from the reference map', () => {
  assert.ok(existsSync(mobileLayoutPath), 'a phone-sized topology layout must exist');
  const layout = JSON.parse(readFileSync(mobileLayoutPath, 'utf8'));
  const topology = JSON.parse(readFileSync(topologyPath, 'utf8'));
  assert.deepEqual(new Set(Object.keys(layout.labels)), new Set(topology.links.filter(link => link.labelX !== undefined).map(link => link.id)));
});
