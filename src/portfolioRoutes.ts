export type PortfolioRoute =
  | {page: 'home'; section: 'top' | 'about' | 'contact' | 'background'}
  | {page: 'projects'; section?: 'networking' | 'software'}
  | {page: 'case-study'}
  | {page: 'lab' | 'example'; id: string}
  | {page: 'not-found'};

const poultryProphetPath = 'projects/software/poultry-prophet';
export const poultryProphetHref = `#${poultryProphetPath}`;

export function resolvePortfolioRoute(hash: string): PortfolioRoute {
  const path = hash.replace(/^#/, '');
  if (!path || path === 'top') return {page: 'home', section: 'top'};
  if (path === 'about' || path === 'contact' || path === 'background') return {page: 'home', section: path};
  if (path === 'projects' || path === 'projects/') return {page: 'projects'};
  if (path === 'projects/networking' || path === 'projects/networking/') return {page: 'projects', section: 'networking'};
  if (path === 'projects/software' || path === 'projects/software/') return {page: 'projects', section: 'software'};
  if (path === poultryProphetPath || path === `${poultryProphetPath}/`) return {page: 'case-study'};
  if (path.startsWith('projects/')) {
    const match = path.match(/^projects\/(labs|examples)\/([^/]+)\/?$/);
    if (!match) return {page: 'not-found'};
    try {
      return {page: match[1] === 'labs' ? 'lab' : 'example', id: decodeURIComponent(match[2])};
    } catch {
      return {page: 'not-found'};
    }
  }
  return {page: 'home', section: 'top'};
}

export function labHref(id: string): string {
  return `#projects/labs/${encodeURIComponent(id)}`;
}

export function exampleHref(id: string): string {
  return `#projects/examples/${encodeURIComponent(id)}`;
}
