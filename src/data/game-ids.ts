const supportedGameIds = [
  'red', 'blue', 'yellow', 'gold', 'silver', 'crystal', 'ruby', 'sapphire', 'emerald', 'firered', 'leafgreen',
  'diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver', 'black', 'white', 'black-2', 'white-2',
  'x', 'y', 'omega-ruby', 'alpha-sapphire', 'sun', 'moon', 'ultra-sun', 'ultra-moon',
  'lets-go-pikachu', 'lets-go-eevee',
  'sword', 'shield', 'brilliant-diamond', 'shining-pearl', 'legends-arceus',
] as const;

export type SupportedGameId = typeof supportedGameIds[number];
export const defaultGameId = 'emerald' satisfies SupportedGameId;

const ready: ReadonlySet<string> = new Set(supportedGameIds);

export function isGameReady(id: string) {
  return ready.has(id);
}
