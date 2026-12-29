import { pokemonById, sharedData } from '../../data/dataset';
import { pokemonSelections, selectionId } from '../../domain/pokemon-selection';
import type { CatalogueAccess } from './catalogue-access';
import type { GameData } from '../../domain/types';
import { regionalDexName, sortPokemonByPokedex } from '../planner/pokedex-order';
import { matchesCatalogueTypes } from './catalogue-filter';

// PokeAPI pokemon_species.csv, is_legendary=1 through #905. See docs/catalogue-search.md.
const legendary = new Set([144,145,146,150,243,244,245,249,250,377,378,379,380,381,382,383,384,
  480,481,482,483,484,485,486,487,488,638,639,640,641,642,643,644,645,646,716,717,718,772,773,785,786,787,788,789,790,791,792,800,
  888,889,890,891,892,894,895,896,897,898,905]);
const forms = new Map(sharedData.forms?.map(form => [form.id, form]));
const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}|['’.#]/gu, '');

function buildIndex(game: GameData) {
  const profiles = new Map(pokemonSelections(game).map(p => [selectionId(p.pokemonId, p.formId), p]));
  const evolves = new Set(game.evolutions.map(e => selectionId(e.fromPokemonId, e.fromFormId)));
  const species = sortPokemonByPokedex(game.profiles.map(p => pokemonById.get(p.pokemonId)!), game);
  const { typeIds, matrix } = game.typeChart;
  const sources = game.sources;
  const starters = new Set(sources.filter(source => source.details.kind === 'starter').map(source => source.formId));
  // A game that has only the regional form of a species (such as Hisui) excludes the base form explicitly.
  const excludedBases = new Set(game.exclusions.filter(exclusion => exclusion.formId === null).map(exclusion => exclusion.pokemonId));
  const rows = species.flatMap(pokemon => {
    const base = profiles.get(pokemon.id)!;
    const region = base.regionalDex === undefined ? 'National' : regionalDexName(game, base.regionalDexSectionId);
    const preferred = base.forms?.find(f => starters.has(f.formId))?.formId ??
      (game.game.region === 'Alola' && base.regionalDex !== undefined ? pokemon.id + '-alola' : undefined) ??
      (excludedBases.has(pokemon.id) ? base.forms?.[0]?.formId : undefined);
    const ids = [pokemon.id, ...(base.forms ?? []).map(f => f.formId)];
    if (preferred && ids.includes(preferred)) ids.unshift(...ids.splice(ids.indexOf(preferred), 1));
    return ids.map(id => {
      const profile = profiles.get(id)!;
      const form = forms.get(id);
      const types = profile.types;
      const defenses = typeIds.filter((_, a) => types.reduce((m, t) => m * matrix[a][typeIds.indexOf(t)], 1) < 1);
      const numbers = [pokemon.nationalDex, base.regionalDex].filter(n => n !== undefined).map(n => String(n).padStart(3, '0'));
      return { id, base, types, defenses, regional: base.regionalDex !== undefined, legendary: legendary.has(pokemon.nationalDex),
        fullyEvolved: !evolves.has(id), generation: form?.introducedGeneration ?? pokemon.introducedGeneration,
        text: normalize([pokemon.name, form?.name, id, ...numbers, region, ...types].join(' ')) };
    });
  });
  return { profiles, rows, byId: new Map(rows.map(row => [row.id, row])),
    generations: [...new Set(rows.map(r => r.generation))].sort((a,b) => a-b),
    trades: new Set(sources.filter(s => s.details.kind === 'game-trade').map(s => s.id)) };
}

type Index = ReturnType<typeof buildIndex>;
const cache = new WeakMap<GameData, Index>();
export function catalogueIndex(game: GameData) {
  let index = cache.get(game);
  if (!index) {
    index = buildIndex(game);
    cache.set(game, index);
  }
  return index;
}

export interface Filters {
  generation?: number;
  regional?: boolean;
  fullyEvolved?: boolean;
  excludeLegendary?: boolean;
  missingType?: boolean;
  defensive?: boolean;
  noTrading?: boolean;
  beforeGym?: boolean;
}

export function searchCatalogue(index: Index, query: string, types: string[], filters: Filters, team: (string|null)[]) {
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const members = team.flatMap(id => id ? [index.byId.get(id)!] : []);
  const present = new Set(members.flatMap(m => m.types));
  const defended = new Set(members.flatMap(m => m.defenses));
  return index.rows.filter(row =>
    (!filters.generation || filters.generation === row.generation) &&
    (!filters.regional || row.regional) && (!filters.fullyEvolved || row.fullyEvolved) &&
    (!filters.excludeLegendary || !row.legendary) &&
    (!filters.missingType || row.types.some(type => !present.has(type))) &&
    (!filters.defensive || row.defenses.some(type => !defended.has(type))) &&
    matchesCatalogueTypes(row.types, types) && words.every(word => row.text.includes(word)));
}

export function nextGym(game: GameData, snapshot: CatalogueAccess | null) {
  if (!snapshot) return;
  const milestone = game.milestones.find(m => m.id === snapshot.query.milestoneId);
  return game.bosses.find(b => b.id === milestone?.nextBossId && b.kind === 'gym');
}
