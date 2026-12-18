import { describe, expect, it } from 'vitest';
import { dataset } from './local-data';
import { getAvailability } from '../src/domain/availability';
import { partnerGameId } from '../src/data/game-catalogue';
import type { GameData } from '../src/domain/types';
import { matchingCataloguePokemon } from '../src/features/progress/catalogue-filter';

const slow = 120000;
const data = dataset.games.find(row => row.game.id === 'legends-arceus') as GameData;
function availability(milestoneId: string, respectLevelLimit = true) {
  const result = getAvailability(dataset, { gameId: 'legends-arceus', milestoneId, respectLevelLimit });
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe('Legends: Arceus data', () => {
  it('covers the Hisui Pokédex without breeding or a partner version', () => {
    expect(data.game.generation).toBe(8);
    expect(data.profiles).toHaveLength(242);
    expect(new Set(data.profiles.map(profile => profile.regionalDex)).size).toBe(242);
    expect(data.game.breeding).toBeNull();
    expect(data.breedingRules).toEqual([]);
    expect(partnerGameId('legends-arceus')).toBeNull();
  });

  it('uses the next Noble or story boss as the level limit', () => {
    expect(availability('jubilife-village').levelLimit?.level).toBe(18);
    expect(availability('lilligant').levelLimit?.level).toBe(30);
    expect(availability('lake-verity').levelLimit?.level).toBe(58);
    expect(availability('the-counterpart').levelLimit?.level).toBe(65);
    expect(availability('arceus').levelLimit?.level).toBe(75);
  }, slow);

  it('opens the first partners at once and the areas with the missions', () => {
    const start = availability('jubilife-village');
    for (const id of ['rowlet', 'cyndaquil', 'oshawott']) expect(start.entries[id].status).toBe('available');
    expect(start.entries.bidoof.status).toBe('later');
    expect(availability('kleavor').entries.bidoof.status).toBe('available');
  }, slow);

  it('models Hisuian-only species and the new evolution methods', () => {
    const end = availability('the-counterpart', false);
    expect(end.entries['decidueye-hisui'].status).toBe('available');
    expect(end.entries.decidueye.status).toBe('unavailable');
    for (const id of ['wyrdeer', 'kleavor', 'ursaluna', 'basculegion', 'sneasler', 'overqwil', 'magnezone', 'leafeon', 'glaceon']) {
      expect(end.entries[id].status, id).toBe('available');
    }
    const styles = data.evolutions.find(evolution => evolution.toPokemonId === 'wyrdeer')!;
    expect(styles.conditions).toContainEqual(expect.objectContaining({ kind: 'move-style', style: 'agile', count: 20 }));
    const recoil = data.evolutions.filter(evolution => evolution.toPokemonId === 'basculegion');
    expect(recoil.map(evolution => evolution.toFormId)).toEqual([null, 'basculegion-female']);
  }, slow);

  it('shows the Hisuian form first for species that live in Hisui only in that form', () => {
    const first = (query: string) => matchingCataloguePokemon(data, query, [])
      .find(row => row.profile.pokemonId === query)!.ids[0];
    for (const id of ['growlithe', 'typhlosion', 'samurott', 'decidueye', 'zorua', 'avalugg']) expect(first(id)).toBe(`${id}-hisui`);
    expect(first('basculin')).toBe('basculin-white-striped');
    expect(first('sneasel')).toBe('sneasel');
  });

  it('keeps post-game legends later and event Pokémon unavailable', () => {
    const end = availability('the-counterpart');
    expect(end.entries.dialga.status).toBe('available');
    expect(end.entries.giratina.status).toBe('later');
    expect(end.entries.arceus.status).toBe('later');
    expect(end.entries.darkrai.status).toBe('unavailable');
    expect(end.entries.shaymin.status).toBe('unavailable');
    expect(availability('arceus').entries.arceus.status).toBe('available');
  }, slow);
});
