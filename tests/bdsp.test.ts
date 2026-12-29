import { describe, expect, it } from 'vitest';
import { dataset } from './local-data';
import { getAvailability } from '../src/domain/availability';
import { partnerGameId } from '../src/data/game-catalogue';
import type { GameData } from '../src/domain/types';

// A cold Sinnoh query takes about 30 s on a dev machine, as in Diamond and Pearl.
const slow = 120000;

const ids = ['brilliant-diamond', 'shining-pearl'] as const;
const game = (id: string) => dataset.games.find(row => row.game.id === id) as GameData;
function availability(id: string, milestoneId: string) {
  const result = getAvailability(dataset, { gameId: id, milestoneId, respectLevelLimit: false });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe.each(ids)('%s data', id => {
  const data = game(id);

  it('covers the National Pokédex to Arceus with BDSP types', () => {
    expect(data.game.generation).toBe(8);
    expect(data.profiles).toHaveLength(493);
    const types = (pokemonId: string) => data.profiles.find(profile => profile.pokemonId === pokemonId)!.types;
    expect(types('clefairy')).toEqual(['fairy']);
    expect(types('igglybuff')).toEqual(['normal', 'fairy']);
    expect(types('togekiss')).toEqual(['fairy', 'flying']);
    expect(data.typeChart.typeIds).toContain('fairy');
  });

  it('revives only the native Sinnoh fossil and keeps the version legend exclusive', () => {
    const late = availability(id, 'hall-of-fame');
    const [fossil, otherFossil] = id === 'brilliant-diamond' ? ['cranidos', 'shieldon'] : ['shieldon', 'cranidos'];
    expect(late.entries[fossil].status).toBe('available');
    expect(late.entries[otherFossil].status).toBe('unavailable');
    const [legend, rival] = id === 'brilliant-diamond' ? ['dialga', 'palkia'] : ['palkia', 'dialga'];
    expect(late.entries[legend].status).toBe('available');
    expect(late.entries[rival].status).toBe('unavailable');
  }, slow);

  it('gates Ramanas Park legends behind the Hall of Fame and the version', () => {
    const [own, other] = id === 'brilliant-diamond' ? ['raikou', 'articuno'] : ['articuno', 'raikou'];
    expect(availability(id, 'sunyshore-gym').entries[own].status).toBe('later');
    const late = availability(id, 'national-dex');
    expect(late.entries[own].status).toBe('available');
    expect(late.entries[other].status).toBe('unavailable');
    expect(partnerGameId(id)).toBe(id === 'brilliant-diamond' ? 'shining-pearl' : 'brilliant-diamond');
  }, slow);
});

// The hideaway gates are shared, so one version covers them.
describe('Brilliant Diamond hideaway gates', () => {
  it('opens a hideaway only below a surface spot the player has reached', () => {
    // Glalie lives in Icy Cave, which opens from the Celestic Town zone.
    expect(availability('brilliant-diamond', 'eterna-city').entries.glalie.status).toBe('later');
    expect(availability('brilliant-diamond', 'celestic').entries.glalie.status).toBe('available');
  }, slow);

  it('opens National Pokédex hideaway spawns before the Hall of Fame', () => {
    expect(availability('brilliant-diamond', 'national-dex-before-hall').entries.chikorita.status).toBe('available');
  }, slow);
});
