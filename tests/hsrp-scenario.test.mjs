import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

function compile(file, imports = new Map()) {
  const source = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), 'utf8');
  const options = {compilerOptions:{module:typescript.ModuleKind.ESNext, target:typescript.ScriptTarget.ES2022}};
  let javascript = typescript.transpileModule(source, options).outputText;
  for (const [specifier, url] of imports) javascript = javascript.replace(JSON.stringify(specifier), JSON.stringify(url)).replace(`'${specifier}'`, JSON.stringify(url));
  return `data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`;
}

const journeyUrl = compile('packetJourney');
const {buildHsrpScenario, findHsrpPath} = await import(compile('hsrpScenario', new Map([['./packetJourney', journeyUrl]])));
const records = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const {devices, links} = records.find(lab => lab.day === 29);
const scenario = (...poweredOff) => buildHsrpScenario(devices, links, new Set(poweredOff));

test('the default example uses the higher-priority gateway through the saved root switch', () => {
  const {alternateLinks, ...result} = scenario();
  assert.deepEqual(result, {
    gateway:'10.0.1.254',
    activeRouter:'R1',
    standbyRouter:'R2',
    rootSwitch:'SW1',
    path:{nodes:['PC1', 'SW3', 'SW1', 'R1', 'R3'], links:['link-10', 'link-6', 'link-3', 'link-1']},
  });
  assert.deepEqual(alternateLinks?.map(link => link.id), ['link-7', 'link-9']);
});

test('switching off R1 uses R2 while keeping the existing switch tree and the virtual IP', () => {
  const result = scenario('R1');
  assert.equal(result.activeRouter, 'R2');
  assert.equal(result.standbyRouter, null);
  assert.equal(result.gateway, '10.0.1.254');
  assert.equal(result.rootSwitch, 'SW1');
  assert.deepEqual(result.path, {nodes:['PC1', 'SW3', 'SW1', 'SW2', 'R2', 'R3'], links:['link-10', 'link-6', 'link-5', 'link-4', 'link-2']});
});

test('switching off SW1 removes its cables and uses the new switch tree and standby gateway', () => {
  const result = scenario('SW1');
  assert.equal(result.activeRouter, 'R2');
  assert.equal(result.rootSwitch, 'SW2');
  assert.deepEqual(result.path, {nodes:['PC1', 'SW3', 'SW2', 'R2', 'R3'], links:['link-10', 'link-9', 'link-4', 'link-2']});
});

test('turning off a nonessential switch leaves the primary path available', () => {
  assert.deepEqual(scenario('SW4').path, scenario().path);
});

test('the example reports no route when the source or both gateways are isolated', () => {
  for (const poweredOff of [['SW3'], ['R1', 'R2'], ['SW1', 'SW2']]) {
    const result = scenario(...poweredOff);
    assert.equal(result.path, null);
    assert.equal(result.activeRouter, null);
    assert.equal(result.gateway, '10.0.1.254');
  }
});

test('PC2 uses the active shared gateway and keeps its own access switch during failover', () => {
  const normal = buildHsrpScenario(devices, links, new Set(), 'PC2');
  assert.equal(normal.activeRouter, 'R1');
  assert.equal(normal.standbyRouter, 'R2');
  assert.deepEqual(normal.path, {nodes:['PC2', 'SW4', 'SW1', 'R1', 'R3'], links:['link-11', 'link-8', 'link-3', 'link-1']});

  const outage = buildHsrpScenario(devices, links, new Set(['R1']), 'PC2');
  assert.equal(outage.activeRouter, 'R2');
  assert.equal(outage.standbyRouter, null);
  assert.equal(outage.gateway, normal.gateway);
  assert.equal(outage.rootSwitch, 'SW1');
  assert.deepEqual(outage.path, {nodes:['PC2', 'SW4', 'SW1', 'SW2', 'R2', 'R3'], links:['link-11', 'link-8', 'link-5', 'link-4', 'link-2']});
  assert.deepEqual(outage.alternateLinks?.map(link => link.id), ['link-7', 'link-9']);
});

test('PC2 uses the direct SW4 to SW2 uplink after the root switch loses power', () => {
  const outage = buildHsrpScenario(devices, links, new Set(['SW1']), 'PC2');
  assert.equal(outage.rootSwitch, 'SW2');
  assert.equal(outage.activeRouter, 'R2');
  assert.deepEqual(outage.path, {nodes:['PC2', 'SW4', 'SW2', 'R2', 'R3'], links:['link-11', 'link-7', 'link-4', 'link-2']});
  assert.deepEqual(outage.alternateLinks, []);
});

test('local pings also follow VLAN 1 forwarding links', () => {
  const poweredOff = new Set();
  assert.deepEqual(findHsrpPath(devices, links, poweredOff, 'PC2', 'R2'), {
    nodes:['PC2', 'SW4', 'SW1', 'SW2', 'R2'], links:['link-11', 'link-8', 'link-5', 'link-4'],
  });
  assert.deepEqual(findHsrpPath(devices, links, poweredOff, 'PC2', 'PC1'), {
    nodes:['PC2', 'SW4', 'SW1', 'SW3', 'PC1'], links:['link-11', 'link-8', 'link-6', 'link-10'],
  });
});

test('the selected PC2 and R3 endpoints use the same HSRP route in either direction', () => {
  const poweredOff = new Set(['R1']);
  const expected = buildHsrpScenario(devices, links, poweredOff, 'PC2').path;
  assert.ok(expected);
  assert.deepEqual(findHsrpPath(devices, links, poweredOff, 'PC2', 'R3'), expected);
  assert.deepEqual(findHsrpPath(devices, links, poweredOff, 'R3', 'PC2'), {
    nodes:[...expected.nodes].reverse(), links:[...expected.links].reverse(),
  });
  assert.equal(findHsrpPath(devices, links, new Set(['SW4']), 'PC2', 'R3'), null);
  assert.equal(findHsrpPath(devices, links, poweredOff, 'PC2', 'R1'), null);
});

test('an isolated client cannot reach a gateway while the other client still reaches R1', () => {
  const outage = new Set(['SW4']);
  const isolated = buildHsrpScenario(devices, links, outage, 'PC2');
  const reachable = buildHsrpScenario(devices, links, outage, 'PC1');

  assert.equal(isolated.activeRouter, null);
  assert.equal(isolated.path, null);
  assert.equal(reachable.activeRouter, 'R1');
  assert.deepEqual(reachable.path.nodes, ['PC1', 'SW3', 'SW1', 'R1', 'R3']);
});

test('PC-to-PC traffic stays on the converged switch tree without using a gateway', () => {
  const cases = [
    {off:[], nodes:['PC1', 'SW3', 'SW1', 'SW4', 'PC2']},
    {off:['R1', 'R2'], nodes:['PC1', 'SW3', 'SW1', 'SW4', 'PC2']},
    {off:['SW1'], nodes:['PC1', 'SW3', 'SW2', 'SW4', 'PC2']},
    {off:['SW2'], nodes:['PC1', 'SW3', 'SW1', 'SW4', 'PC2']},
  ];
  for (const {off, nodes} of cases) {
    const forward = findHsrpPath(devices, links, new Set(off), 'PC1', 'PC2');
    const reply = findHsrpPath(devices, links, new Set(off), 'PC2', 'PC1');
    assert.deepEqual(forward.nodes, nodes, off.join(', '));
    assert.deepEqual(reply.nodes, [...nodes].reverse(), off.join(', '));
  }
  for (const off of [['SW3'], ['SW4'], ['SW1', 'SW2']]) {
    assert.equal(findHsrpPath(devices, links, new Set(off), 'PC1', 'PC2'), null, off.join(', '));
    assert.equal(findHsrpPath(devices, links, new Set(off), 'PC2', 'PC1'), null, off.join(', '));
  }
});

test('both clients use the converged gateway path to and from the R3 loopback', () => {
  const failures = [[], ['R1'], ['R2'], ['SW1'], ['SW2'], ['SW3'], ['SW4'], ['R1', 'SW1'], ['R1', 'SW2']];
  for (const client of ['PC1', 'PC2']) {
    for (const off of failures) {
      const poweredOff = new Set(off);
      const expected = buildHsrpScenario(devices, links, poweredOff, client).path;
      const forward = findHsrpPath(devices, links, poweredOff, client, 'R3');
      const reply = findHsrpPath(devices, links, poweredOff, 'R3', client);
      assert.deepEqual(forward, expected, `${client}: ${off.join(', ')}`);
      assert.deepEqual(reply, expected && {nodes:[...expected.nodes].reverse(), links:[...expected.links].reverse()}, `${client}: ${off.join(', ')}`);
      if (forward) {
        assert.equal(forward.nodes.some(id => poweredOff.has(id)), false);
        for (let index = 0; index < forward.links.length; index++) {
          const link = links.find(link => link.id === forward.links[index]);
          assert.ok(link && [link.from, link.to].includes(forward.nodes[index]) &&
            [link.from, link.to].includes(forward.nodes[index + 1]), `${client}: ${off.join(', ')}`);
        }
      }
    }
  }
});
