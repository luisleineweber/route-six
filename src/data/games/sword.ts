import game from '../../../data/games/sword/game.json';
import profiles from '../../../data/games/sword/pokemon.json';
import typeChart from '../../../data/games/shared/generation-seven/type-chart.json';
import milestones from '../../../data/games/sword/progression.json';
import bosses from '../../../data/games/sword/bosses.json';
import capabilities from '../../../data/games/sword/capabilities.json';
import locations from '../../../data/games/shared/sword-shield/locations.json';
import items from '../../../data/games/sword/items.json';
import choices from '../../../data/games/sword/choices.json';
import sources from '../../../data/games/sword/sources.json';
import breedingRules from '../../../data/games/sword/breeding-rules.json';
import evolutions from '../../../data/games/sword/evolutions.json';
import exclusions from '../../../data/games/sword/exclusions.json';
import formChanges from '../../../data/games/sword/form-changes.json';

export const rawGame: unknown = {
  game, profiles, typeChart, milestones, bosses, locations, capabilities,
  items, choices, sources, breedingRules, evolutions, exclusions, formChanges,
};
