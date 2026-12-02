import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

function compile(file, imports = new Map()) {
  const source = readFileSync(new URL(`../src/${file}.ts`, import.meta.url), 'utf8');
  const options = {compilerOptions:{module:typescript.ModuleKind.ESNext, target:typescript.ScriptTarget.ES2022}};
  let javascript = typescript.transpileModule(source, options).outputText;
  for (const [specifier, url] of imports) javascript = javascript.replace(`'${specifier}'`, JSON.stringify(url));
  return `data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`;
}

const {buildAclScenario} = await import(compile('aclScenario', new Map([['./packetJourney', compile('packetJourney')]])));
const records = JSON.parse(readFileSync(new URL('../src/data/packet-labs.json', import.meta.url), 'utf8'));
const {devices, links} = records.find(lab => lab.day === 35);
const scenario = (source, destination, service) => buildAclScenario(devices, links, source, destination, service);

test('the DNS mission stops at the interface on R1 that denies UDP port 53', () => {
  const result = scenario('PC1', 'SRV1', 'dns');
  assert.deepEqual(result.path.nodes, ['PC1', 'SW1', 'R1']);
  assert.deepEqual(result.segments.map(segment => segment.phase), ['request', 'request']);
  assert.deepEqual(result.blockedAt, {
    deviceId:'R1', ingressPort:'GigabitEthernet0/0', aclName:'BLK-DNS',
    rule:'deny udp 172.16.1.0 0.0.0.255 host 192.168.1.100 eq domain', phase:'request',
  });
  assert.equal(result.sourceIp, '172.16.1.1');
  assert.equal(result.destinationIp, '192.168.1.100');
});

test('the same endpoints can exchange an illustrated ping because the DNS rule checks the protocol', () => {
  const result = scenario('PC1', 'SRV1', 'ping');
  assert.equal(result.blockedAt, null);
  assert.equal(result.path.nodes.at(-1), 'SRV1');
  assert.equal(result.segments.at(-1)?.to, 'PC1');
});

test('the second LAN’s web rules match their saved destination and port', () => {
  const http = scenario('PC3', 'SRV2', 'http');
  const https = scenario('PC4', 'SRV2', 'https');
  assert.equal(http.blockedAt.ingressPort, 'GigabitEthernet0/1');
  assert.match(http.blockedAt.rule, / eq www$/);
  assert.match(https.blockedAt.rule, / eq 443$/);
  assert.equal(scenario('PC3', 'SRV1', 'http').blockedAt, null);
  assert.equal(scenario('PC1', 'SRV2', 'http').blockedAt, null);
});

test('the reverse-direction IP rule can stop an illustrated reply after the request arrives', () => {
  const result = scenario('PC1', 'PC3', 'ping');
  assert.equal(result.path.nodes.at(-1), 'PC3');
  assert.deepEqual(result.segments.at(-1), {from:'SW2', to:'R1', linkId:'link-3', phase:'reply'});
  assert.equal(result.blockedAt.phase, 'reply');
  assert.match(result.blockedAt.rule, /^deny ip /);
});

test('the inbound ACL applies its first matching rule', () => {
  const withEarlyPermit = devices.map(device => device.id === 'R1' ? {
    ...device, config:device.config.flatMap(line => line === 'ip access-list extended BLK-DNS' ? [line, ' permit ip any any'] : [line]),
  } : device);
  assert.equal(buildAclScenario(withEarlyPermit, links, 'PC1', 'SRV1', 'dns').blockedAt, null);
});

test('a router endpoint uses the saved IP on the path-facing interface', () => {
  const result = scenario('PC1', 'R1', 'ping');
  assert.equal(result.destinationIp, '172.16.1.254');
  assert.equal(result.segments.at(-1).to, 'PC1');
});

test('every saved DNS and web denial is scoped to the matching inbound LAN and server', () => {
  for (const source of ['PC1', 'PC2']) {
    assert.equal(scenario(source, 'SRV1', 'dns').blockedAt?.aclName, 'BLK-DNS');
    assert.equal(scenario(source, 'SRV1', 'ping').blockedAt, null);
    assert.equal(scenario(source, 'SRV2', 'dns').blockedAt, null);
  }
  for (const source of ['PC3', 'PC4']) {
    for (const service of ['http', 'https']) {
      const result = scenario(source, 'SRV2', service);
      assert.equal(result.blockedAt?.ingressPort, 'GigabitEthernet0/1');
      assert.equal(result.blockedAt?.phase, 'request');
    }
    assert.equal(scenario(source, 'SRV2', 'ping').blockedAt, null);
    assert.equal(scenario(source, 'SRV1', 'http').blockedAt, null);
    assert.equal(scenario(source, 'SRV1', 'https').blockedAt, null);
  }
});

test('the LAN-to-host IP deny stops any selected protocol on request or reply', () => {
  for (const service of ['ping', 'dns', 'http', 'https']) {
    for (const source of ['PC3', 'PC4']) {
      const forward = scenario(source, 'PC1', service);
      assert.equal(forward.blockedAt?.phase, 'request');
      assert.match(forward.blockedAt?.rule, /^deny ip 172\.16\.2\.0 .* host 172\.16\.1\.1$/);
      assert.equal(forward.segments.at(-1)?.to, 'R1');
      const reverse = scenario('PC1', source, service);
      assert.equal(reverse.blockedAt?.phase, 'reply');
      assert.equal(reverse.segments.at(-1)?.to, 'R1');
    }
  }
});

test('same-LAN traffic and reverse DNS traffic do not falsely match the inbound service rule', () => {
  assert.equal(scenario('PC1', 'PC2', 'dns').blockedAt, null);
  assert.equal(scenario('PC3', 'PC4', 'https').blockedAt, null);
  // Reverse UDP replies target the originating ephemeral port, not the server's port 53.
  const reverse = scenario('SRV1', 'PC1', 'dns');
  assert.equal(reverse.blockedAt, null);
  assert.equal(reverse.segments.at(-1)?.to, 'SRV1');
});
