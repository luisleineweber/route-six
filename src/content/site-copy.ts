import { gameCatalogue, isProgressReady } from '../data/game-catalogue.ts';

export const supportedGames = gameCatalogue.filter(game => isProgressReady(game.id));
export const siteTitle = 'Pokémon Team Planner & Playthrough Guide | Route Six';
export const siteDescription = `Build Pokémon teams for ${supportedGames.length} games. Check type weaknesses, export your team, and find encounters and evolutions in ${supportedGames.length} playthrough guides.`;
