import type { GameCatalog } from '../src/i18n/data-catalog';

/**
 * Translation work happens on one glossary per region group: each English text
 * appears once per section, so games that share text get the same translation.
 */
export const glossaryGroups: Readonly<Record<string, readonly string[]>> = {
  kanto: ['red', 'blue', 'yellow', 'firered', 'leafgreen', 'lets-go-pikachu', 'lets-go-eevee'],
  johto: ['gold', 'silver', 'crystal', 'heartgold', 'soulsilver'],
  hoenn: ['ruby', 'sapphire', 'emerald', 'omega-ruby', 'alpha-sapphire'],
  sinnoh: ['diamond', 'pearl', 'platinum'],
  unova: ['black', 'white', 'black-2', 'white-2'],
  'kalos-alola': ['x', 'y', 'sun', 'moon', 'ultra-sun', 'ultra-moon'],
};

export const glossarySections = ['gameNames', 'regionalDexSections', 'milestones', 'checkpoints', 'locations',
  'capabilities', 'items', 'bosses', 'choices', 'exclusions'] as const;
export type GlossarySection = typeof glossarySections[number];
/** Section → English text → translated text. */
export type Glossary = Record<GlossarySection, Record<string, string>>;

/** Every English text of a catalog, by glossary section. */
export function catalogTexts(catalog: GameCatalog): [GlossarySection, string][] {
  const values = (section: GlossarySection, record: Record<string, string>) =>
    Object.values(record).map(text => [section, text] as [GlossarySection, string]);
  return [
    ['gameNames', catalog.game.name],
    ...values('regionalDexSections', catalog.game.regionalDexSections),
    ...values('milestones', catalog.milestones),
    ...Object.values(catalog.checkpoints).flatMap(c =>
      [c.label, c.title, c.detail].map(text => ['checkpoints', text] as [GlossarySection, string])),
    ...values('locations', catalog.locations),
    ...values('capabilities', catalog.capabilities),
    ...values('items', catalog.items),
    ...values('bosses', catalog.bosses),
    ...values('choices', catalog.choices),
    ...values('exclusions', catalog.exclusions),
  ];
}

export function emptyGlossary(): Glossary {
  return Object.fromEntries(glossarySections.map(section => [section, {}])) as Glossary;
}

/** The catalog with every text replaced through the glossary. Missing texts are returned, not filled. */
export function translateCatalog(catalog: GameCatalog, glossary: Glossary): { catalog: GameCatalog; missing: string[] } {
  const missing: string[] = [];
  const text = (section: GlossarySection, english: string) => {
    const translated = glossary[section]?.[english];
    if (typeof translated === 'string' && translated.trim()) return translated;
    missing.push(`${section}: ${english}`);
    return english;
  };
  const map = (section: GlossarySection, record: Record<string, string>) =>
    Object.fromEntries(Object.entries(record).map(([id, english]) => [id, text(section, english)]));
  return {
    missing,
    catalog: {
      game: { name: text('gameNames', catalog.game.name), regionalDexSections: map('regionalDexSections', catalog.game.regionalDexSections) },
      milestones: map('milestones', catalog.milestones),
      checkpoints: Object.fromEntries(Object.entries(catalog.checkpoints).map(([id, c]) => [id, {
        label: text('checkpoints', c.label), title: text('checkpoints', c.title), detail: text('checkpoints', c.detail),
      }])),
      locations: map('locations', catalog.locations),
      capabilities: map('capabilities', catalog.capabilities),
      items: map('items', catalog.items),
      bosses: map('bosses', catalog.bosses),
      choices: map('choices', catalog.choices),
      exclusions: map('exclusions', catalog.exclusions),
    },
  };
}
