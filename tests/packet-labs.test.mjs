import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dataPath = new URL('../src/data/packet-labs.json', import.meta.url);
function labs() {
  assert.ok(existsSync(dataPath), 'the five Packet Tracer lab records must exist');
  return JSON.parse(readFileSync(dataPath, 'utf8'));
}

test('the five labs retain their actual devices and cable endpoints', () => {
  const records = labs();
  assert.deepEqual(records.map(lab => lab.day), [18, 28, 29, 35, 45]);
  const expectedCounts = {18: [11, 10], 28: [11, 10], 29: [9, 11], 35: [12, 11], 45: [7, 6]};
  for (const lab of records) {
    assert.deepEqual([lab.devices.length, lab.links.length], expectedCounts[lab.day]);
    const ids = new Set(lab.devices.map(device => device.id));
    assert.equal(ids.size, lab.devices.length);
    for (const link of lab.links) {
      assert.ok(ids.has(link.from) && ids.has(link.to), `${lab.day} has a cable with a missing device`);
      assert.ok(link.fromPort && link.toPort, `${lab.day} has a cable without its saved interfaces`);
    }
  }
  const edge = (day, a, ap, b, bp) => records.find(lab => lab.day === day).links.some(link =>
    (link.from === a && link.fromPort === ap && link.to === b && link.toPort === bp) ||
    (link.from === b && link.fromPort === bp && link.to === a && link.toPort === ap));
  assert.ok(edge(18, 'SW2', 'GigabitEthernet1/0/1', 'SW1', 'GigabitEthernet0/1'));
  assert.ok(edge(28, 'R1', 'Serial0/0/0', 'R2', 'Serial0/0/0'));
  assert.ok(edge(29, 'R1', 'GigabitEthernet0/1', 'R3', 'GigabitEthernet0/0'));
  assert.ok(edge(35, 'R1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'));
  assert.ok(edge(45, 'R1', 'GigabitEthernet0/1', 'SW1', 'GigabitEthernet0/1'));
});

test('the featured configuration excerpts include the lab-specific saved commands', () => {
  const records = labs();
  const config = (day, device) => records.find(lab => lab.day === day).devices.find(item => item.id === device).config.join('\n');
  assert.match(config(18, 'SW2'), /\bip routing\b/);
  assert.match(config(18, 'SW2'), /interface Vlan10/);
  assert.match(config(28, 'R5'), /default-information originate/);
  assert.match(config(29, 'R1'), /standby 1 priority 105/);
  assert.match(config(29, 'R2'), /standby 1 priority 80/);
  assert.match(config(35, 'R1'), /ip access-group BLK-DNS in/);
  assert.match(config(45, 'R1'), /ip nat inside source list 1 interface GigabitEthernet0\/0 overload/);
});

test('each guided walkthrough references devices and cables present in its own lab', () => {
  for (const lab of labs()) {
    const ids = new Set(lab.devices.map(device => device.id));
    const links = new Set(lab.links.map(link => link.id));
    assert.ok(lab.steps.length >= 3, `${lab.day} needs a useful walkthrough`);
    for (const step of lab.steps) {
      assert.ok(step.devices.length > 0 && step.devices.every(id => ids.has(id)), `${lab.day} has a step with an unknown device`);
      assert.ok(step.links.every(id => links.has(id)), `${lab.day} has a step with an unknown cable`);
    }
  }
});

test('public configuration excerpts exclude credential-bearing commands', () => {
  for (const lab of labs()) {
    for (const device of lab.devices) {
      for (const line of device.config) {
        assert.doesNotMatch(line, /\b(password|secret|username|community|private-key)\b/i, `${lab.day} includes a credential-bearing command`);
      }
    }
  }
});
