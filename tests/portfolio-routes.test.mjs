import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import typescript from 'typescript';

const source = readFileSync(new URL('../src/portfolioRoutes.ts', import.meta.url), 'utf8');
const javascript = typescript.transpileModule(source, {compilerOptions: {module: typescript.ModuleKind.ESNext, target: typescript.ScriptTarget.ES2022}}).outputText;
const { resolvePortfolioRoute, labHref, exampleHref, poultryProphetHref, ownHref, homeNavSectionAt } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);

test('home sections and the project collection have distinct shareable routes', () => {
  assert.deepEqual(resolvePortfolioRoute(''), {page:'home', section:'top'});
  assert.deepEqual(resolvePortfolioRoute('#top'), {page:'home', section:'top'});
  assert.deepEqual(resolvePortfolioRoute('#about'), {page:'home', section:'about'});
  assert.deepEqual(resolvePortfolioRoute('#contact'), {page:'home', section:'contact'});
  assert.deepEqual(resolvePortfolioRoute('#projects'), {page:'projects'});
  assert.deepEqual(resolvePortfolioRoute('#projects/networking'), {page:'projects', section:'networking'});
  assert.deepEqual(resolvePortfolioRoute('#projects/software/'), {page:'projects', section:'software'});
});

test('lab and example links resolve after a refresh, including encoded identifiers', () => {
  assert.deepEqual(resolvePortfolioRoute(labHref('ospf part/3')), {page:'lab', id:'ospf part/3'});
  assert.deepEqual(resolvePortfolioRoute(exampleHref('ospf-area-zero')), {page:'example', id:'ospf-area-zero'});
  assert.deepEqual(resolvePortfolioRoute('#projects/labs/ospf-area-zero'), {page:'lab', id:'ospf-area-zero'});
});

test('the Poultry Prophet case study has a direct route separate from the software list', () => {
  assert.equal(poultryProphetHref, '#projects/software/poultry-prophet');
  assert.deepEqual(resolvePortfolioRoute(poultryProphetHref), {page:'case-study'});
  assert.deepEqual(resolvePortfolioRoute(`${poultryProphetHref}/`), {page:'case-study'});
  assert.deepEqual(resolvePortfolioRoute('#projects/software'), {page:'projects', section:'software'});
  assert.deepEqual(resolvePortfolioRoute('#projects/software/other-project'), {page:'not-found'});
});

test('malformed and incomplete project links return a recoverable missing-project route', () => {
  assert.deepEqual(resolvePortfolioRoute('#projects/labs'), {page:'not-found'});
  assert.deepEqual(resolvePortfolioRoute('#projects/labs/%E0%A4%A'), {page:'not-found'});
  assert.deepEqual(resolvePortfolioRoute('#projects/unknown/item'), {page:'not-found'});
});

test('home navigation follows the reading position and leaves the hero unselected', () => {
  assert.equal(homeNavSectionAt({projects:400,about:800,contact:1200}, 120, false), undefined);
  assert.equal(homeNavSectionAt({projects:100,about:800,contact:1200}, 120, false), 'projects');
  assert.equal(homeNavSectionAt({projects:-600,about:50,contact:800}, 120, false), 'about');
  assert.equal(homeNavSectionAt({projects:-900,about:-500,contact:100}, 120, false), 'contact');
  assert.equal(homeNavSectionAt({projects:-900,about:-500,contact:300}, 120, true), 'contact');
  assert.equal(homeNavSectionAt({projects:400,about:800,contact:1200}, 120, false), undefined);
});


test('OWN has a separate, refreshable case study route', () => {
  assert.equal(ownHref, '#projects/software/own');
  assert.deepEqual(resolvePortfolioRoute(ownHref), {page:'own-case-study'});
  assert.deepEqual(resolvePortfolioRoute(ownHref + '/'), {page:'own-case-study'});
  assert.deepEqual(resolvePortfolioRoute(poultryProphetHref), {page:'case-study'});
});
