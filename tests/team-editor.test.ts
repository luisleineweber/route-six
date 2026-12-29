// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamWarning } from '../src/domain/types';
import App from '../src/App';
import { GameContext } from '../src/features/planner/GameContext';
import { slotIssues } from '../src/features/team/slot-issues';
import { TeamStrip } from '../src/features/team/TeamStrip';
import { TypeAnalysis } from '../src/features/team/TypeAnalysis';
import { emerald } from './local-data';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const warning = (code: TeamWarning['code'], slotIndexes: number[]): TeamWarning => ({ code, slotIndexes, relatedId: null, message: '' });

describe('slot issues', () => {
  it('maps member indexes to slots when the team has empty slots', () => {
    const team = ['blaziken', null, 'swampert', 'gardevoir', null, 'salamence'];
    expect(slotIssues(team, [warning('choice-conflict', [0, 1]), warning('later', [3])]))
      .toEqual(['conflict', null, 'conflict', null, null, 'later']);
    expect(slotIssues(team, [warning('finite-resource', [2]), warning('unavailable', [0])]))
      .toEqual(['unavailable', null, null, 'conflict', null, null]);
  });

  it('names the affected slots in the phone strip', () => {
    const html = renderToStaticMarkup(createElement(GameContext, { value: emerald }, createElement(TeamStrip, {
      team: ['blaziken', null, 'swampert', null, null, null], issues: ['conflict', null, 'conflict', null, null, null],
      activeSlot: null, open: false, editorId: 'editor', onToggle: () => {}, onEdit: () => {}, onChoose: () => {},
    })));
    expect(html).toContain('aria-label="Edit slot 1: Blaziken, Team conflict"');
    expect(html).toContain('aria-label="Choose Pokémon for slot 2"');
    expect(html).toContain('Team slots 1, 3 need a change.');
    expect(html.match(/class="strip-slot /g)).toHaveLength(6);
  });
});

it('shows shared weaknesses and coverage while the analysis is closed', () => {
  const html = renderToStaticMarkup(createElement(GameContext, { value: emerald },
    createElement(TypeAnalysis, { team: ['charizard', 'moltres', null, null, null, null] })));
  expect(html).toContain('<details class="analysis"><summary>');
  const summary = html.slice(0, html.indexOf('</summary>'));
  expect(summary).toContain('Shared weaknesses: Water, Electric, Rock');
  expect(summary).toMatch(/Coverage <\/span>\d+ \/ 17/);
});

describe('phone team editor', () => {
  let root: ReturnType<typeof createRoot> | null = null;
  afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; localStorage.clear(); });

  const find = <T extends HTMLElement>(selector: string) => {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing: ${selector}`);
    return element;
  };
  const click = (selector: string) => act(() => { find(selector).click(); });
  const expanded = () => find('.strip-toggle').getAttribute('aria-expanded');
  function mount() {
    root = createRoot(document.body.appendChild(document.createElement('div')));
    act(() => root!.render(createElement(App, { initialGame: emerald })));
  }

  it('shows analysis and export only when the team has a member', () => {
    mount();
    expect(document.querySelector('.analysis')).toBeNull();
    expect(document.querySelector('.planner-actions')).toBeNull();
    click('button[aria-label="Add Treecko to team"]');
    expect(document.querySelector('.analysis')).not.toBeNull();
    expect(document.querySelectorAll('.planner-actions button')).toHaveLength(2);
  }, 30_000);

  it('opens from a filled circle at its slot, keeps open on removal, and closes with Escape', () => {
    mount();
    click('button[aria-label="Add Treecko to team"]');
    click('button[aria-label="Add Mudkip to team"]');
    expect(expanded()).toBe('false');
    expect(find('.strip-toggle').getAttribute('aria-controls')).toBe(find('.team-editor').id);
    click('.strip-slot[aria-label="Edit slot 2: Mudkip"]');
    expect(expanded()).toBe('true');
    expect(document.activeElement?.closest('.team-slot')?.getAttribute('aria-label')).toBe('Team slot 2: Mudkip');
    click('.team-slot button[aria-label="Remove Mudkip from slot 2"]');
    expect(expanded()).toBe('true');
    expect(document.activeElement?.className).toBe('empty-slot-button');
    act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(expanded()).toBe('false');
    expect(document.activeElement).toBe(find('.strip-toggle'));
  }, 30_000);

  it('closes for a tap outside, but stays open for a tap in a dialog', () => {
    mount();
    click('.strip-toggle');
    act(() => { find('dialog').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    expect(expanded()).toBe('true');
    act(() => { find('.catalogue').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
    expect(expanded()).toBe('false');
  }, 30_000);
});
