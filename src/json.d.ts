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
declare module '*.json' {
  const data: any;
  export default data;
}
