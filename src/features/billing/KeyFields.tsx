import { useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Eye, EyeOff, KeyRound, Zap } from 'lucide-react';
import { Banner, Pill, useToast } from '@/components/ui';
import type { KeyChanges, Keys, TestResult } from './types';

/** Unsaved changes to a Stripe account's keys. Secrets are write-only: the server only sends a hint. */
export interface KeyDraft {
  pk: string;
  sk: string;
  wh: string;
  editSk: boolean;
  clearSk: boolean;
  editWh: boolean;
  clearWh: boolean;
}

export function draftFrom(k: Keys): KeyDraft {
  return { pk: k.publishableKey ?? '', sk: '', wh: '', editSk: !k.hasSecretKey, clearSk: false, editWh: !k.hasWebhookSecret, clearWh: false };
}

/** Only what changed. A blank secret field keeps the saved one. */
export function changesOf(d: KeyDraft, k: Keys): KeyChanges {
  const out: KeyChanges = {};
  if (d.pk.trim() !== (k.publishableKey ?? '')) out.publishableKey = d.pk.trim();
  if (d.clearSk) out.clearSecretKey = true;
  else if (d.editSk && d.sk.trim()) out.secretKey = d.sk.trim();
  if (d.clearWh) out.clearWebhookSecret = true;
  else if (d.editWh && d.wh.trim()) out.webhookSecret = d.wh.trim();
  return out;
}

export function ModePill({ mode }: { mode: Keys['mode'] }) {
  if (mode === 'live') return <Pill tone="ok">Live mode</Pill>;
  if (mode === 'test') return <Pill tone="info">Test mode</Pill>;
  return <Pill tone="neutral">Not connected</Pill>;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={async () => {
        const ok = await copyText(text);
        toast(ok ? 'Copied' : "Couldn't copy. Select the text and copy it instead.", !ok);
      }}
    >
      <Copy size={16} />
    </button>
  );
}

function SecretField({
  id, label, hint, has, placeholder, value, editing, clearing, onValue, onEdit, onClear,
}: {
  id: string; label: string; hint?: string | null; has: boolean; placeholder: string; value: string; editing: boolean; clearing: boolean;
  onValue: (v: string) => void; onEdit: (v: boolean) => void; onClear: (v: boolean) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={editing ? id : undefined} id={`${id}-l`}>{label}</label>
      {has && !editing ? (
        <div className="bl-saved" aria-labelledby={`${id}-l`}>
          <KeyRound size={16} aria-hidden="true" style={{ color: 'var(--bronze)' }} />
          {clearing ? (
            <span className="grow small" style={{ color: 'var(--danger-text)' }}>Will be removed when you save.</span>
          ) : (
            <span className="grow small">
              Saved: <span className="bl-mono">{hint || '••••'}</span>
            </span>
          )}
          {clearing ? (
            <button type="button" className="btn btn-text btn-sm" onClick={() => onClear(false)}>Undo</button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(true)}>Replace</button>
              <button type="button" className="btn btn-danger-text btn-sm" onClick={() => onClear(true)}>Remove</button>
            </>
          )}
        </div>
      ) : (
        <div className="bl-keyrow">
          <input
            id={id}
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            spellCheck={false}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onValue(e.target.value)}
          />
          <button type="button" className="icon-btn" aria-label={show ? `Hide ${label}` : `Show ${label}`} aria-pressed={show} onClick={() => setShow((s) => !s)}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
          {has && (
            <button type="button" className="btn btn-text btn-sm" onClick={() => { onValue(''); onEdit(false); }}>
              Keep saved
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Publishable key, secret key and webhook secret, plus the webhook address to paste into Stripe. */
export function KeyFields({ idPrefix, keys, draft, onChange }: { idPrefix: string; keys: Keys; draft: KeyDraft; onChange: (d: KeyDraft) => void }) {
  const set = (p: Partial<KeyDraft>) => onChange({ ...draft, ...p });
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={`${idPrefix}-pk`}>Publishable key</label>
        <input
          id={`${idPrefix}-pk`}
          className="input bl-mono"
          autoComplete="off"
          spellCheck={false}
          placeholder="pk_test_… or pk_live_…"
          value={draft.pk}
          onChange={(e) => set({ pk: e.target.value })}
        />
      </div>
      <SecretField
        id={`${idPrefix}-sk`}
        label="Secret key"
        hint={keys.secretKeyHint}
        has={keys.hasSecretKey}
        placeholder="sk_test_… or sk_live_…"
        value={draft.sk}
        editing={draft.editSk}
        clearing={draft.clearSk}
        onValue={(v) => set({ sk: v })}
        onEdit={(v) => set({ editSk: v, clearSk: false })}
        onClear={(v) => set({ clearSk: v })}
      />
      <SecretField
        id={`${idPrefix}-wh`}
        label="Webhook signing secret"
        hint={keys.webhookSecretHint}
        has={keys.hasWebhookSecret}
        placeholder="whsec_…"
        value={draft.wh}
        editing={draft.editWh}
        clearing={draft.clearWh}
        onValue={(v) => set({ wh: v })}
        onEdit={(v) => set({ editWh: v, clearWh: false })}
        onClear={(v) => set({ clearWh: v })}
      />
      <p className="tiny muted">Saved secrets are never shown again. Leave a field as it is to keep what's saved.</p>
    </div>
  );
}

export function WebhookInfo({ keys }: { keys: Keys }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="label">Webhook address</p>
      <div className="bl-copy">
        <code>{keys.webhookUrl}</code>
        <CopyButton text={keys.webhookUrl} label="Copy webhook address" />
      </div>
      <div className="row between wrap" style={{ gap: 8 }}>
        <p className="label">Events to send</p>
        <CopyButton text={keys.webhookEvents.join('\n')} label="Copy event names" />
      </div>
      <div className="bl-events">
        {keys.webhookEvents.map((e) => (
          <code key={e}>{e}</code>
        ))}
      </div>
      <p className="tiny muted">
        In Stripe, go to Developers → Webhooks → Add endpoint. Paste this address, choose these events, then copy the signing secret (whsec_…) into
        Webhook signing secret above.
      </p>
    </div>
  );
}

export function TestButton({ busy, onTest, result }: { busy: boolean; onTest: () => void; result: TestResult | null }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row wrap" style={{ gap: 8 }}>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onTest}>
          <Zap size={17} /> {busy ? 'Testing…' : 'Test connection'}
        </button>
        <span className="tiny muted">Checks the saved secret key with Stripe.</span>
      </div>
      {result && (
        <Banner tone={result.success ? 'ok' : 'danger'}>
          {result.success ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
          <span style={{ overflowWrap: 'anywhere' }}>{result.message}</span>
        </Banner>
      )}
    </div>
  );
}
