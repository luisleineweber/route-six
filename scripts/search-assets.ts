import type { HtmlTagDescriptor } from 'vite';
import { siteDescription, siteTitle, supportedGames } from '../src/content/site-copy.ts';
import { defaultGameId } from '../src/data/game-ids.ts';

export function publicSiteUrl(value: string | undefined):
  { ok: true; url: string | null } | { ok: false; error: string } {
  if (!value?.trim()) return { ok: true, url: null };
  const error = 'SITE_URL must be the public HTTPS site URL. A path must end with "/". Do not add a query, fragment, or credentials.';
  if (!URL.canParse(value.trim())) return { ok: false, error };
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || !url.pathname.endsWith('/') || url.href !== `${url.origin}${url.pathname}`) {
    return { ok: false, error };
  }
  return { ok: true, url: url.href };
}

export function searchVerification(value: string | undefined):
  { ok: true; token: string | null } | { ok: false; error: string } {
  if (!value?.trim()) return { ok: true, token: null };
  // Search Console shows a meta tag. Only its content value belongs here.
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(value.trim())) {
    return { ok: false, error: 'GOOGLE_SITE_VERIFICATION must be only the content value of the Search Console meta tag.' };
  }
  return { ok: true, token: value.trim() };
}

const releaseUrls = [
  ['SITE_URL', 'Canonical URL, site structured data, and sitemap are omitted.'],
  ['VITE_SITE_URL', 'The PNG site address is omitted.'],
] as const;

export function missingReleaseUrls(env: Record<string, string | undefined>) {
  return releaseUrls.filter(([name]) => !env[name]?.trim())
    .map(([name, effect]) => `${name} is not set. ${effect} Set it before publication.`);
}

export function searchTags(siteUrl: string | null, verification: string | null = null): HtmlTagDescriptor[] {
  const meta = (name: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { name, content } });
  const og = (property: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { property, content } });
  const tags: HtmlTagDescriptor[] = [
    { tag: 'title', children: siteTitle },
    meta('description', siteDescription),
    og('og:title', siteTitle), og('og:description', siteDescription),
    og('og:site_name', 'Route Six'), og('og:type', 'website'), og('og:locale', 'en_US'),
    meta('twitter:card', 'summary'), meta('twitter:title', siteTitle), meta('twitter:description', siteDescription),
    { tag: 'link', attrs: { rel: 'help', type: 'text/plain', href: siteUrl ? `${new URL(siteUrl).pathname}llms.txt` : '/llms.txt', title: 'Route Six features and game support' } },
  ];
  if (verification) tags.push(meta('google-site-verification', verification));
  if (siteUrl) {
    tags.push(
      { tag: 'link', attrs: { rel: 'canonical', href: siteUrl } },
      og('og:url', siteUrl),
      { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebSite', '@id': `${siteUrl}#website`, name: 'Route Six', url: siteUrl, inLanguage: 'en' },
          { '@type': 'WebApplication', '@id': `${siteUrl}#planner`, name: 'Route Six Pokémon Team Planner',
            url: siteUrl, description: siteDescription, applicationCategory: 'GameApplication',
            operatingSystem: 'Any', isAccessibleForFree: true,
            browserRequirements: 'Requires JavaScript for the interactive planner.',
            featureList: ['Six Pokémon team slots', 'Game-specific type analysis', 'PNG team export',
              `Encounter locations and evolution requirements in ${supportedGames.length} supported games`],
          },
        ],
      }).replaceAll('<', '\\u003c') },
    );
  }
  return tags.map(tag => ({ ...tag, injectTo: 'head' }));
}

export function crawlFiles(siteUrl: string | null) {
  const xmlUrl = siteUrl?.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return {
    robots: `User-agent: *\nAllow: /\n${siteUrl ? `\nSitemap: ${siteUrl}sitemap.xml\n` : ''}`,
    sitemap: siteUrl ? `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${xmlUrl}</loc></url></urlset>\n` : null,
  };
}

export function agentSummary() {
  const names = supportedGames.map(game => game.name.replace(/^Pokémon /, ''));
  const defaultGame = supportedGames.find(game => game.id === defaultGameId);
  if (!defaultGame) throw new Error(`The default game ${defaultGameId} is missing from the supported catalogue.`);
  const generations = supportedGames.map(game => game.generation);
  return `# Route Six

> A free Pokémon team planner and playthrough guide. Both planners support ${names.length} games from generations ${Math.min(...generations)} to ${Math.max(...generations)}.

## Interface

- [Open the planner](./): Browser application. JavaScript is required for the interactive controls.
- Team Planner: Choose up to six Pokémon. Check type weaknesses, resistances, immunities, and attack coverage with the selected game's type chart.
- Progress Planner: Select a story checkpoint, such as a Gym or an island trial. Check encounter locations, access requirements, evolutions, breeding, and optional level limits.
- Search: Find Pokémon by name, type, or Pokédex number. Regional Pokédex order comes first.
- Export: Save the team as a PNG image.

## Supported games

- Both planners: ${names.join(', ')}

All game names in these lists refer to Pokémon editions. ${defaultGame.name.replace(/^Pokémon /, '')} is the default game.

## Limits

- Type analysis does not include moves, items, or abilities.
- Progress planning checks possible access within one game. Player trades, transfers, and external distribution events are outside its scope.
- The browser keeps the plan between visits. A copied plan link opens the same plan on another device.
- The application uses local game data and images. No account is required.
- Route Six is an unofficial fan project.
`;
}
