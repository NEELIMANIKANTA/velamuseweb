import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Brain, CheckCircle2, ClipboardPaste, Eye, EyeOff, ImageIcon, MessageCircle, Power, Save, Sparkles, Store, Zap } from 'lucide-react';
import { api, ApiError, errorText } from '@/lib/api';
import { hasRole, useAuth } from '@/lib/auth';
import { Banner, Card, Empty, ErrorState, Field, PageHeader, Pill, Spinner, Switch, useToast } from '@/components/ui';
import { useSalons, type AiConfig } from './shared';
import './admin.css';

type Provider = 'gemini' | 'openai';

const PROVIDERS: { value: Provider; label: string }[] = [
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openai', label: 'OpenAI (ChatGPT)' },
];
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash'];
const OPENAI_MODELS = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'];

/** Keys are write-only: the hint says whether the server already has one. Never shows the key. */
function keyHint(hasKey: boolean, source: string, example: string) {
  if (!hasKey) return `No key on server. Paste one (${example})`;
  return source === 'server' ? 'Using server default key. Paste a new one to override' : 'Key saved on server. Leave blank to keep it';
}

/** AI provider settings (GET/PUT /ai/config, POST /ai/test). Admins only. */
export default function AiSettings() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['admin', 'ai-config'], queryFn: () => api.get<AiConfig>('/ai/config') });
  if (!hasRole(user, 'ROLE_ADMIN')) return <Empty title="Admins only" message="Only admins can change AI settings." />;
  return (
    <>
      <PageHeader eyebrow="Admin" title="AI settings" sub="Provider, model and keys for the consultation AI." />
      {q.isLoading ? <Spinner /> : q.error ? <ErrorState error={errorText(q.error)} onRetry={() => q.refetch()} /> : q.data && (
        <div className="stack-lg">
          <AiSwitches cfg={q.data} />
          <AiForm cfg={q.data} />
        </div>
      )}
    </>
  );
}

/** AI on/off for all salons and per salon. Each switch saves straight away (PUT /ai/config). */
function AiSwitches({ cfg }: { cfg: AiConfig }) {
  const qc = useQueryClient();
  const toast = useToast();
  const salons = useSalons();
  const [on, setOn] = useState(cfg.aiEnabled !== false);
  const [off, setOff] = useState<number[]>(cfg.disabledSalonIds ?? []);
  const offKey = (cfg.disabledSalonIds ?? []).join(',');
  useEffect(() => {
    setOn(cfg.aiEnabled !== false);
    setOff(cfg.disabledSalonIds ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.aiEnabled, offKey]);

  const save = useMutation({
    mutationFn: (body: { aiEnabled?: boolean; disabledSalonIds?: number[] }) => api.put<AiConfig>('/ai/config', body),
    onSuccess: (d, body) => {
      if (d) qc.setQueryData<AiConfig>(['admin', 'ai-config'], (old) => (old ? { ...old, aiEnabled: d.aiEnabled, disabledSalonIds: d.disabledSalonIds } : d));
      toast(body.aiEnabled === false ? 'AI analysis is now off for all salons.' : body.aiEnabled ? 'AI analysis is now on.' : 'Salon setting saved.');
    },
    onError: (e) => {
      setOn(cfg.aiEnabled !== false);
      setOff(cfg.disabledSalonIds ?? []);
      toast(e instanceof ApiError && e.status === 403 ? 'Only admins can change AI settings.' : errorText(e), true);
    },
  });

  const setAll = (v: boolean) => {
    setOn(v);
    save.mutate({ aiEnabled: v });
  };
  const setSalon = (id: number, isOff: boolean) => {
    const next = isOff ? [...off.filter((x) => x !== id), id] : off.filter((x) => x !== id);
    setOff(next);
    save.mutate({ disabledSalonIds: next });
  };
  const list = salons.data ?? [];

  return (
    <Card>
      <div className="row" style={{ gap: 12 }}>
        <span className="adm-ico" aria-hidden="true"><Power size={20} /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <p className="bold">AI analysis</p>
            <Pill tone={on ? 'ok' : 'neutral'}>{on ? 'On' : 'Off'}</Pill>
          </div>
          <p className="small muted">When off, staff write the analysis themselves at step 7.</p>
        </div>
        <Switch label="AI analysis for all salons" checked={on} disabled={save.isPending} onChange={setAll} />
      </div>
      <hr className="sep" />
      <p className="label" style={{ marginBottom: 8 }}>Off for one salon</p>
      {!on && <p className="small muted" style={{ marginBottom: 8 }}>The AI is off for every salon right now. These choices apply once it is back on.</p>}
      {salons.isLoading ? <Spinner /> : salons.error ? (
        <p className="small muted">{errorText(salons.error)}</p>
      ) : list.length === 0 ? (
        <p className="small muted">No salons yet.</p>
      ) : (
        <div className="adm-switch-grid">
          {list.map((sl) => {
            const isOff = off.includes(sl.salonId);
            return (
              <div key={sl.salonId} className="adm-mini">
                <Store size={16} aria-hidden="true" style={{ color: 'var(--bronze)', flex: '0 0 auto' }} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="bold small ellipsis" style={{ display: 'block' }}>{sl.name}</span>
                  <span className="tiny muted">{isOff ? 'Off for this salon' : on ? 'AI on' : 'Off (all salons)'}</span>
                </span>
                <Switch label={`Off for this salon: ${sl.name}`} checked={isOff} disabled={save.isPending} onChange={(v) => setSalon(sl.salonId, v)} />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function AiForm({ cfg }: { cfg: AiConfig }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [provider, setProvider] = useState<Provider>(cfg.provider === 'openai' ? 'openai' : 'gemini');
  const [geminiKey, setGeminiKey] = useState('');
  const [openAiKey, setOpenAiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(cfg.geminiModel || GEMINI_MODELS[0]);
  const [openAiModel, setOpenAiModel] = useState(cfg.openAiModel || OPENAI_MODELS[0]);
  const [multimodal, setMultimodal] = useState(cfg.multimodalEnabled);
  const [show, setShow] = useState(false);
  const [test, setTest] = useState<{ success: boolean; message: string } | null>(null);

  // After a save the server sends fresh settings. Only these fields reset the form, so turning the
  // AI on or off (saved on its own) doesn't throw away unsaved changes here.
  useEffect(() => {
    setProvider(cfg.provider === 'openai' ? 'openai' : 'gemini');
    setGeminiModel(cfg.geminiModel || GEMINI_MODELS[0]);
    setOpenAiModel(cfg.openAiModel || OPENAI_MODELS[0]);
    setMultimodal(cfg.multimodalEnabled);
  }, [cfg.provider, cfg.geminiModel, cfg.openAiModel, cfg.multimodalEnabled]);

  const isGemini = provider === 'gemini';
  const key = isGemini ? geminiKey : openAiKey;
  const setKey = isGemini ? setGeminiKey : setOpenAiKey;
  const model = isGemini ? geminiModel : openAiModel;
  const setModel = isGemini ? setGeminiModel : setOpenAiModel;
  const baseModels = isGemini ? GEMINI_MODELS : OPENAI_MODELS;
  const models = baseModels.includes(model) ? baseModels : [model, ...baseModels];
  const hasKey = isGemini ? cfg.hasGeminiKey : cfg.hasOpenAiKey;
  const source = isGemini ? cfg.geminiKeySource : cfg.openAiKeySource;

  const testIt = useMutation({
    mutationFn: () =>
      api.post<{ success?: boolean; message?: string }>('/ai/test', { provider, model, ...(key.trim() ? { apiKey: key.trim() } : {}) }),
    onMutate: () => setTest(null),
    onSuccess: (d) => setTest({ success: d?.success === true, message: d?.message ? String(d.message) : 'No response from server.' }),
    onError: (e) =>
      setTest({ success: false, message: e instanceof ApiError && e.status === 403 ? 'Only admins can test AI keys.' : errorText(e) }),
  });

  const save = useMutation({
    mutationFn: () =>
      api.put<AiConfig>('/ai/config', {
        provider,
        geminiModel,
        openAiModel,
        multimodalEnabled: multimodal,
        ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
        ...(openAiKey.trim() ? { openAiApiKey: openAiKey.trim() } : {}),
      }),
    onSuccess: (d) => {
      // Keys go back to blank (they are never sent to the app).
      setGeminiKey('');
      setOpenAiKey('');
      if (d) qc.setQueryData(['admin', 'ai-config'], d);
      qc.invalidateQueries({ queryKey: ['admin', 'ai-config'] });
      toast('AI settings saved to the server.');
    },
    onError: (e) => toast(e instanceof ApiError && e.status === 403 ? 'Only admins can change AI settings.' : errorText(e), true),
  });

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setKey(text.trim());
    } catch {
      toast("Couldn't read the clipboard. Paste into the field instead.", true);
    }
  }

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <div className="stack-lg">
        <Card>
          <div className="row-top" style={{ gap: 14 }}>
            <span className="adm-ico" aria-hidden="true"><Brain size={22} /></span>
            <div>
              <p className="bold">Consultation AI</p>
              <p className="small muted">Use Google Gemini or OpenAI ChatGPT to power the hair feasibility check and inspiration photo reading in consultations.</p>
            </div>
          </div>
        </Card>

        <Card>
          <p className="label" id="ai-provider-label" style={{ marginBottom: 8 }}>Active AI provider</p>
          <div className="adm-provider" role="group" aria-labelledby="ai-provider-label">
            {PROVIDERS.map((p) => (
              <button key={p.value} type="button" aria-pressed={provider === p.value} onClick={() => { setProvider(p.value); setTest(null); }}>
                {p.value === 'gemini' ? <Sparkles size={16} aria-hidden="true" /> : <MessageCircle size={16} aria-hidden="true" />} {p.label}
              </button>
            ))}
          </div>

          <div className="stack" style={{ marginTop: 18 }}>
            <div className="field">
              <div className="row between wrap" style={{ gap: 6 }}>
                <label htmlFor="ai-key">{isGemini ? 'Google Gemini API key' : 'OpenAI API key'}</label>
                <Pill tone={hasKey ? 'ok' : 'warn'}>{!hasKey ? 'No key' : source === 'server' ? 'Server default' : 'Saved on server'}</Pill>
              </div>
              <div className="adm-keyrow">
                <input
                  id="ai-key"
                  className="input"
                  type={show ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={keyHint(hasKey, source, isGemini ? 'AIzaSy...' : 'sk-proj-...')}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <button type="button" className="icon-btn" aria-label={show ? 'Hide key' : 'Show key'} aria-pressed={show} onClick={() => setShow((s) => !s)}>
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
                <button type="button" className="icon-btn" aria-label="Paste key from clipboard" title="Paste from clipboard" onClick={paste}>
                  <ClipboardPaste size={17} />
                </button>
              </div>
              <span className="hint">{keyHint(hasKey, source, isGemini ? 'AIzaSy...' : 'sk-proj-...')}. Saved keys are never shown.</span>
            </div>

            <Field label={isGemini ? 'Gemini model' : 'OpenAI model'} htmlFor="ai-model">
              <select id="ai-model" className="select" value={model} onChange={(e) => setModel(e.target.value)}>
                {models.map((m) => (
                  <option key={m} value={m}>{m === 'gpt-4o' ? `${m} (Omni vision model)` : m}</option>
                ))}
              </select>
            </Field>
          </div>
        </Card>
      </div>

      <div className="stack-lg">
        <Card>
          <div className="row" style={{ gap: 12 }}>
            <ImageIcon size={22} style={{ color: 'var(--bronze)', flex: '0 0 auto' }} aria-hidden="true" />
            <div className="grow">
              <p className="bold">Photo reading</p>
              <p className="small muted">Send client hair and inspiration photos to the AI for a visual read.</p>
            </div>
            <Switch label="Photo reading" checked={multimodal} onChange={setMultimodal} />
          </div>
        </Card>

        {test && (
          <Banner tone={test.success ? 'ok' : 'danger'}>
            {test.success ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
            <span>{test.message}</span>
          </Banner>
        )}

        <div className="grid-2">
          <button className="btn btn-ghost" disabled={testIt.isPending} onClick={() => testIt.mutate()}>
            <Zap size={17} /> {testIt.isPending ? 'Testing…' : 'Test connection'}
          </button>
          <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
            <Save size={17} /> {save.isPending ? 'Saving…' : 'Save settings'}
          </button>
        </div>
        <p className="tiny muted">
          Test connection checks the {isGemini ? 'Gemini' : 'OpenAI'} key you typed, or the key already on the server if the field is blank. Nothing is saved until you choose Save settings.
        </p>
      </div>
    </div>
  );
}
