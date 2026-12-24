import { describe, expect, it } from 'vitest';
import { dataset } from './local-data';
import { getAvailability } from '../src/domain/availability';
import { partnerGameId } from '../src/data/game-catalogue';
import type { GameData } from '../src/domain/types';

// A cold Galar query solves every milestone once; it takes about a minute on a dev machine.
const slow = 240000;

const ids = ['sword', 'shield'] as const;
const game = (id: string) => dataset.games.find(row => row.game.id === id) as GameData;
function availability(id: string, milestoneId: string, ownsExpansions = true) {
  const result = getAvailability(dataset, { gameId: id, milestoneId, respectLevelLimit: false, ownsExpansions });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe.each(ids)('%s data', id => {
  const data = game(id);
  const sword = id === 'sword';

  it('covers Galar with both expansions and the badge catch limit', () => {
    expect(data.game.generation).toBe(8);
    expect(data.profiles).toHaveLength(664);
    expect(data.game.expansions?.map(expansion => expansion.id)).toEqual(['isle-of-armor', 'crown-tundra']);
    expect(data.game.regionalDexSections?.map(section => section.id)).toEqual(['galar', 'isle-of-armor', 'crown-tundra']);
    expect(data.game.catchLevelCeilings?.[0]).toEqual({ milestoneId: null, level: 20 });
    expect(data.game.catchLevelCeilings?.at(-1)).toEqual({ milestoneId: 'hammerlocke-gym', level: 100 });
    expect(partnerGameId(id)).toBe(sword ? 'shield' : 'sword');
  });

  it('keeps version exclusives and the version legend', () => {
    const late = availability(id, 'post-game');
    const [own, other] = sword ? ['sirfetchd', 'eiscue'] : ['eiscue', 'sirfetchd'];
    expect(late.entries[own].status).toBe('available');
    expect(late.entries[other].status).toBe('unavailable');
    expect(late.entries[sword ? 'zacian-crowned' : 'zamazenta-crowned'].status).toBe('available');
    const [lairOwn, lairOther] = sword ? ['ho-oh', 'lugia'] : ['lugia', 'ho-oh'];
    expect(late.entries[lairOwn].status).toBe('available');
    expect(late.entries[lairOther].status).toBe('unavailable');
  }, slow);
});

describe('Sword expansion and catch gates', () => {
  it('gives the first partners at Postwick', () => {
    const start = availability('sword', 'postwick');
    for (const starter of ['grookey', 'scorbunny', 'sobble']) expect(start.entries[starter].status).toBe('available');
  }, slow);

  it('counts expansion Pokémon only while the player owns the expansions', () => {
    expect(availability('sword', 'wild-area').entries.kubfu.status).toBe('available');
    const base = availability('sword', 'wild-area', false);
    expect(base.entries.kubfu.status).toBe('blocked');
    // Kyurem comes only from Dynamax Adventures; its Black Kyurem return path must not make it a Shield exclusive.
    expect(base.entries.kyurem.status).toBe('blocked');
  }, slow);

  it('holds high-level wanderers until the badges lift the catch limit', () => {
    // Base-game Lapras: level 55-56 wanderers, Route 9 fishing (39) and 4-5 star raids.
    expect(availability('sword', 'circhester-gym', false).entries.lapras.status).toBe('later');
    expect(availability('sword', 'hammerlocke-gym', false).entries.lapras.status).toBe('available');
  }, slow);
});
