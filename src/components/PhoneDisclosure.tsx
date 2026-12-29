import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** Phones show one summary button and open the content below it. Wide screens show the content only. */
export function PhoneDisclosure({ label, summary, children }: { label: string; summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return <div className={`phone-disclosure${open ? ' open' : ''}`}>
    <button type="button" className="phone-disclosure-button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(value => !value)}>
      <span className="sr-only">{label}: </span><span className="phone-disclosure-summary">{summary}</span><ChevronDown className="chevron" size={16} aria-hidden="true" />
    </button>
    <div id={contentId} className="phone-disclosure-content">{children}</div>
  </div>;
}
