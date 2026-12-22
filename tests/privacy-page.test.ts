// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { planStorageKey } from '../src/features/planner/saved-plan';
import { themeStorageKey } from '../src/theme/theme';

const html = readFileSync('public/privacy.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = html.match(/<body>([\s\S]*?)<script>/)![1];
});
afterEach(() => vi.unstubAllGlobals());

const open = () => scripts.forEach(script => new Function(script)());
const deleteData = () => document.querySelector<HTMLButtonElement>('#delete-data')!.click();
const status = () => document.querySelector('#delete-status')!.textContent;

it('deletes everything that Route Six saved and keeps data of other sites on the same origin', () => {
  localStorage.setItem(planStorageKey, 'plan');
  localStorage.setItem(themeStorageKey, 'dark');
  localStorage.setItem('other-project', 'keep');
  open();
  expect(document.documentElement.style.colorScheme).toBe('dark');
  deleteData();
  expect(Object.keys(localStorage)).toEqual(['other-project']);
  expect(status()).toContain('are deleted');
});

it('says so when the browser blocks its storage', () => {
  const blocked = () => { throw new Error('blocked'); };
  vi.stubGlobal('localStorage', { getItem: blocked, removeItem: blocked });
  open();
  deleteData();
  expect(status()).toContain('blocked access');
});
