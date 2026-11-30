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
const {buildHsrpScenario} = await import(compile('hsrpScenario', new Map([['./packetJourney', journeyUrl]])));
const records = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const {devices, links} = records.find(lab => lab.day === 29);
const scenario = (...poweredOff) => buildHsrpScenario(devices, links, new Set(poweredOff));

test('the default example uses the higher-priority gateway through the saved root switch', () => {
  assert.deepEqual(scenario(), {
    gateway:'10.0.1.254',
    activeRouter:'R1',
    standbyRouter:'R2',
    rootSwitch:'SW1',
    path:{nodes:['PC1', 'SW3', 'SW1', 'R1', 'R3'], links:['link-10', 'link-6', 'link-3', 'link-1']},
  });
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
