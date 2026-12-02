import { useEffect, useState } from 'react';
import { Check, Link } from 'lucide-react';
import type { PlannerPage } from '../../components/AppHeader';
import { writePlan } from './saved-plan';
import type { PlannerState } from './state';

const successMs = 2000;

/** Copies a link that opens this plan. Like the PNG export, success shows a check and errors show text. */
export function CopyPlanLinkButton({ state, page }: { state: PlannerState; page: PlannerPage }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), successMs);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    setCopied(false); setError('');
    const { origin, pathname, search } = window.location;
    try {
      await navigator.clipboard.writeText(`${origin}${pathname}${search}#${writePlan({ state, page })}`);
      setCopied(true);
    } catch (cause) {
      console.error('Plan link copy failed:', cause);
      setError('Could not copy the link.');
    }
  }
  return <div className="team-export">
    <button type="button" className={`secondary-button export-button copy-link-button${copied ? ' export-saved' : ''}`} aria-label="Copy plan link" onClick={copy}>
      <span className="export-icons" aria-hidden="true"><Link size={18} className="export-icon" /><Check size={18} className="export-done-icon" /></span>
      <span className="export-label">Copy link</span>
    </button>
    <p className="sr-only" role="status">{copied ? 'Plan link copied.' : ''}</p>
    {error && <p className="small" role="alert">{error}</p>}
  </div>;
}
