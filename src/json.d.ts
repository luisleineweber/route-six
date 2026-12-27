// TypeScript would otherwise infer a literal type for every record in the game data,
// which cost 3 GB of memory per type check. Dataset validation checks the
// records at runtime. TypeScript uses the first matching pattern, so keep the
// specific ones above the general ones.
type GameData = import('./domain/types').GameData;
type SharedData = import('./domain/types').SharedData;

declare module '*/data/pokemon.json' {
  const data: SharedData['pokemon'];
  export default data;
}
declare module '*/references.json' {
  const data: SharedData['references'];
  export default data;
}
declare module '*/game.json' {
  const data: GameData['game'];
  export default data;
}
declare module '*/pokemon.json' {
  const data: GameData['profiles'];
  export default data;
}
declare module '*/type-chart.json' {
  const data: GameData['typeChart'];
  export default data;
}
declare module '*/progression.json' {
  const data: GameData['milestones'];
  export default data;
}
declare module '*/bosses.json' {
  const data: GameData['bosses'];
  export default data;
}
declare module '*/locations.json' {
  const data: GameData['locations'];
  export default data;
}
declare module '*/capabilities.json' {
  const data: GameData['capabilities'];
  export default data;
}
declare module '*/items.json' {
  const data: GameData['items'];
  export default data;
}
declare module '*/choices.json' {
  const data: GameData['choices'];
  export default data;
}
declare module '*/sources.json' {
  const data: GameData['sources'];
  export default data;
}
declare module '*/breeding-rules.json' {
  const data: GameData['breedingRules'];
  export default data;
}
declare module '*/evolutions.json' {
  const data: GameData['evolutions'];
  export default data;
}
declare module '*/exclusions.json' {
  const data: GameData['exclusions'];
  export default data;
}
declare module '*/progress.json' {
  const data: Required<Omit<GameData, 'game' | 'profiles' | 'typeChart'>>;
  export default data;
}
declare module '*/form-changes.json' {
  const data: NonNullable<GameData['formChanges']>;
  export default data;
}
declare module '*/regional-dex.json' {
  const data: string[];
  export default data;
}
declare module '*/partner-version-index.json' {
  const data: Record<string, string[]>;
  export default data;
}
declare module '*.schema.json' {
  const data: import('ajv').SchemaObject & { $id: string; properties: Record<string, unknown> };
  export default data;
}
declare module '*/data/forms.json' {
  const data: NonNullable<SharedData['forms']>;
  export default data;
}

type StatTable = import('./data/base-stats').StatRecord[];
declare module '*/base-stats/kanto.json' { const data: StatTable; export default data; }
declare module '*/base-stats/johto.json' { const data: StatTable; export default data; }
declare module '*/base-stats/hoenn.json' { const data: StatTable; export default data; }
declare module '*/base-stats/sinnoh.json' { const data: StatTable; export default data; }
declare module '*/base-stats/unova.json' { const data: StatTable; export default data; }
declare module '*/base-stats/kalos.json' { const data: StatTable; export default data; }
declare module '*/base-stats/alola.json' { const data: StatTable; export default data; }
declare module '*/base-stats/galar.json' { const data: StatTable; export default data; }
declare module '*/base-stats/forms.json' { const data: StatTable; export default data; }
