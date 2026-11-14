// Conflicts confirmed with the client ("What we agreed"), the men's cut card, the roller set card and the
// wet-set note: edited on step 07 and shown on step 08, the signed record and the supervisor review.
import { CheckCircle2, Droplets, FlaskConical, Handshake, MessageSquareWarning, Palette, Scissors, ShieldAlert } from 'lucide-react';
import { Card, Pill, type Tone } from '@/components/ui';
import {
  HAIR_INTEGRITY_CLIENT_FRAGILE, HAIR_INTEGRITY_CLIENT_OVER, HAIR_INTEGRITY_EXPLAINED, HAIR_INTEGRITY_NOT_EXPLAINED, OUTCOMES, menCutRows, outcomeLabel, resolutionComplete, resolutionFor, needsConfirm, severityTone, testPieceText,
  type ColorPlan, type Conflict, type ConflictResolution, type MenCutDetails, type ResolutionOutcome, type RollerSet,
} from './model';
import type { Tr } from './i18n';

const ident: Tr = (x) => x;

/** "Discussed with client" with the outcome and what was agreed, under one conflict on step 07. */
export function ConflictConfirm({ c, list, onChange, disabled, idx }: {
  c: Conflict; list: ConflictResolution[]; onChange: (next: ConflictResolution[]) => void; disabled?: boolean; idx: number;
}) {
  const r = resolutionFor(list, c.title);
  const base = `cc-${idx}`;
  const required = needsConfirm(c);
  const others = list.filter((x) => x !== r);
  const put = (patch: Partial<ConflictResolution>) => {
    const cur: ConflictResolution = r ?? { title: c.title, severity: c.severity, outcome: 'RECOMMENDED', agreed: '', at: new Date().toISOString() };
    onChange([...others, { ...cur, ...patch, title: c.title, severity: c.severity, at: new Date().toISOString() }]);
  };
  const needsText = !!r && r.outcome !== 'RECOMMENDED';
  const done = resolutionComplete(r);
  return (
    <div className={`cs-confirm ${r ? 'on' : ''}`}>
      <label className="check">
        <input type="checkbox" checked={!!r} disabled={disabled}
          onChange={(e) => (e.target.checked ? put({}) : onChange(others))} />
        <span>
          <span className="bold">Discussed with client</span>
          {required && !done && <span className="tiny" style={{ display: 'block', color: 'var(--danger-text)' }}>Needed before the next step</span>}
          {done && <span className="tiny" style={{ display: 'block', color: 'var(--ok-text)' }}><CheckCircle2 size={12} aria-hidden="true" /> Confirmed</span>}
        </span>
      </label>
      {r && (
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>
          <div className="cs-outcomes" role="radiogroup" aria-label={`Outcome for ${c.title}`}>
            {OUTCOMES.map((o) => (
              <label key={o.value} className="cs-outcome">
                <input type="radio" name={`${base}-o`} value={o.value} checked={r.outcome === o.value} disabled={disabled}
                  onChange={() => put({ outcome: o.value as ResolutionOutcome })} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
          <div className="field">
            <label htmlFor={`${base}-a`} className="small bold">What was agreed{needsText ? ' (required)' : ' (optional)'}</label>
            <textarea id={`${base}-a`} className="textarea" rows={2} value={r.agreed} disabled={disabled}
              aria-invalid={needsText && !r.agreed.trim() ? true : undefined}
              placeholder={r.outcome === 'ACCEPTED_RISK' ? 'e.g., Client knows the front pieces will fall out of the ponytail and wants them anyway.' : 'e.g., Chin-length framing that still ties back.'}
              onChange={(e) => put({ agreed: e.target.value })} />
            {needsText && !r.agreed.trim() && <span className="hint" style={{ color: 'var(--danger-text)' }}>Write what you and the client agreed.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** "What we agreed": every conflict confirmed with the client. */
export function AgreedCard({ items, tr = ident }: { items: ConflictResolution[]; tr?: Tr }) {
  if (!items.length) return null;
  return (
    <Card className="warm">
      <p className="cs-label row" style={{ gap: 6 }}><Handshake size={15} aria-hidden="true" /> {tr('What we agreed')}</p>
      <div className="stack" style={{ gap: 10 }}>
        {items.map((r, i) => {
          const tone = severityTone(r.severity || 'Notice');
          return (
            <div key={`${r.title}-${i}`} className={`cs-risk ${tone}`}>
              <div className="row between wrap" style={{ alignItems: 'flex-start' }}>
                <p className="bold" style={{ minWidth: 0 }}>{tr(r.title)}</p>
                <Pill tone={(r.outcome === 'ACCEPTED_RISK' ? 'warn' : 'ok') as Tone}>{tr(outcomeLabel(r.outcome))}</Pill>
              </div>
              {r.agreed.trim() && <p className="small" style={{ marginTop: 6 }}><b>{tr('What was agreed')}:</b> {r.agreed}</p>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function MenCutCard({ m, tr = ident }: { m: MenCutDetails; tr?: Tr }) {
  const rows = menCutRows(m, tr);
  if (!rows.length) return null;
  return (
    <Card>
      <p className="cs-label row" style={{ gap: 6 }}><Scissors size={15} aria-hidden="true" /> {tr('Your cut')}</p>
      <dl className="cs-kv">
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function RollerSetCard({ r, tr = ident }: { r: RollerSet; tr?: Tr }) {
  return (
    <Card>
      <p className="cs-label row" style={{ gap: 6 }}><Droplets size={15} aria-hidden="true" /> {tr('Roller set')}</p>
      <dl className="cs-kv">
        <dt>{tr('Setting foam')}</dt>
        <dd>{r.foam === 'YES' ? tr('Client agrees') : r.foam === 'NO' ? tr('Client declines') : tr('Not decided yet')}</dd>
        {r.expectations && <><dt>{tr('Expectations we discussed')}</dt><dd>{tr(r.expectations)}</dd></>}
      </dl>
      {r.foam === 'NO' && r.declinedStatement && (
        <p className="small cs-quote" style={{ marginTop: 10 }}>“{tr(r.declinedStatement)}”{r.clientAgreed ? ' ✓' : ''}</p>
      )}
    </Card>
  );
}

export function WetSetNote({ tr = ident }: { tr?: Tr }) {
  return (
    <div className="banner warn" role="note">
      <MessageSquareWarning size={18} aria-hidden="true" />
      <div>
        <p className="bold">{tr('Recommended: wet set instead of heat')}</p>
        <p className="small">{tr('Your hair is already damaged, so today we use a wet set (roller set) instead of heat styling.')}</p>
      </div>
    </div>
  );
}

/**
 * The color plan: each zone's level and the target, the application order and the test piece in plain words.
 * `staff` adds the formula, developer, timing and why a test piece is needed (record and review).
 */
export function ColorPlanCard({ plan, tr = ident, staff }: { plan: ColorPlan; tr?: Tr; staff?: boolean }) {
  const target = plan.targetLevel;
  const tp = plan.testPiece;
  const tpText = testPieceText(tp);
  const flagged = !!tp && (tp.required || !!tp.result);
  return (
    <Card>
      <p className="cs-label row" style={{ gap: 6 }}><Palette size={15} aria-hidden="true" /> {tr('Color plan')}</p>
      <dl className="cs-kv">
        <dt>{tr('Target level')}</dt>
        <dd className="bold">{target != null ? `${tr('Level')} ${target}` : tr('Not set')}</dd>
        {plan.zones.map((z) => {
          const from = z.level != null ? `${tr('Level')} ${z.level}` : tr('Not set');
          const details = staff ? [z.formula, z.developer, z.minutes != null ? `${z.minutes} min` : '', z.condition, z.pastColor].filter(Boolean).join(' • ') : '';
          return (
            <div key={z.zone} style={{ display: 'contents' }}>
              <dt>{tr(z.name)}</dt>
              <dd>
                <span>{from}{target != null ? ` → ${target}` : ''}</span>
                {details && <span className="small muted" style={{ display: 'block' }}>{details}</span>}
              </dd>
            </div>
          );
        })}
        {plan.applicationOrder && <><dt>{tr('Application order')}</dt><dd>{tr(plan.applicationOrder)}</dd></>}
        <dt>{tr('Test piece')}</dt>
        <dd>
          <span className={flagged ? 'bold' : undefined}>{tr(tpText.text)}</span>
          {tpText.extra && <span className="small muted" style={{ display: 'block' }}>{tr('Reason: ')}{tpText.extra}</span>}
          {staff && tp && tp.reasons.length > 0 && (
            <span className="small muted" style={{ display: 'block' }}><FlaskConical size={12} aria-hidden="true" /> {tr('Why: ')}{tp.reasons.join('; ')}</span>
          )}
          {staff && tp && (tp.minutes != null || tp.notes) && (
            <span className="small muted" style={{ display: 'block' }}>{[tp.minutes != null ? `${tp.minutes} min` : '', tp.notes].filter(Boolean).join(' • ')}</span>
          )}
        </dd>
      </dl>
      {plan.hairIntegrity && <HairIntegrityNote plan={plan} tr={tr} />}
    </Card>
  );
}

/** The hair integrity warning under the color plan: which zones, what it means, and that the risk was explained. */
function HairIntegrityNote({ plan, tr }: { plan: ColorPlan; tr: Tr }) {
  const h = plan.hairIntegrity;
  if (!h) return null;
  const flagged = plan.zones.filter((z) => h.overProcessed.includes(z.zone) || h.fragile.includes(z.zone));
  return (
    <div className="banner danger cs-integrity-note" role="note" style={{ marginTop: 12 }}>
      <ShieldAlert size={18} aria-hidden="true" />
      <div className="stack" style={{ gap: 4, minWidth: 0 }}>
        <p className="bold">{tr('Hair integrity warning')}</p>
        {flagged.map((z) => <p key={z.zone} className="small"><b>{tr(z.name)}:</b> {tr(z.condition)}</p>)}
        {h.fragile.length > 0 && <p className="small">{tr(HAIR_INTEGRITY_CLIENT_FRAGILE)}</p>}
        {h.overProcessed.length > 0 && <p className="small">{tr(HAIR_INTEGRITY_CLIENT_OVER)}</p>}
        <p className="small bold" style={{ color: plan.hairIntegrityAck ? 'var(--ok-text)' : undefined }}>
          {plan.hairIntegrityAck ? <><CheckCircle2 size={13} aria-hidden="true" /> {tr(HAIR_INTEGRITY_EXPLAINED)}</> : tr(HAIR_INTEGRITY_NOT_EXPLAINED)}
        </p>
      </div>
    </div>
  );
}
