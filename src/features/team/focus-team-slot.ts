/** Focuses the slot in the team editor, or its circle in the phone strip while the editor is closed. */
export function focusTeamSlot(scope: ParentNode | null, slot: number) {
  const control = scope?.querySelector<HTMLElement>(`.team-slot:nth-child(${slot + 1}) .card-link`);
  control?.focus({ preventScroll: true });
  // A hidden control does not take focus.
  if (control && document.activeElement !== control) {
    scope?.querySelector<HTMLElement>(`.team-strip li:nth-child(${slot + 1}) .strip-slot`)?.focus({ preventScroll: true });
  }
}
