import { loadRawDataset } from '../src/data/load-dataset';
import type { Dataset } from '../src/domain/types';
import { createInitialState } from '../src/features/planner/state';

export const rawDataset = await loadRawDataset();
// validation.test.ts checks this dataset once for the whole suite. A check here
// would run again in every test file that imports it.
export const dataset = rawDataset as Dataset;
export const emerald = dataset.games.find(game => game.game.id === 'emerald')!;
export const initialState = createInitialState(emerald);
