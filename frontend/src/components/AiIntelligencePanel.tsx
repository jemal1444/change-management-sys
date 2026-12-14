import { useState } from 'react';
import { ArrowRight, BrainCircuit, CheckCircle2, LockKeyhole, Sparkles } from 'lucide-react';
import { AiAnalystItem, AiInsightsPayload, runAiAnalyze } from '../platformApi';

export function AiIntelligenceBanner({
  domain,
  insights,
  onNavigate,
}: {
  domain: string;
  insights?: AiInsightsPayload;
  onNavigate: (view: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [response, setResponse] = useState<string>('');
  const [error, setError] = useState<string>('');

  const match: AiAnalystItem | undefined =
    insights?.analysts.find(
      (a) =>
        a.domain.toLowerCase().includes(domain.toLowerCase()) ||
        a.capability.toLowerCase().includes(domain.toLowerCase())
    ) || insights?.analysts[0];

  const handleAnalyze = async () => {
    const q = prompt.trim() || `Summarize top operational risks, blockers, and recommended next human-authorized actions for ${domain}.`;
    setBusy(true);
    setError('');
    try {
      const res = await runAiAnalyze(domain, q);
      setResponse(res.analysis);
    } catch (err: any) {
      setError(err?.message || 'Unable to generate AI synthesis.');
    } finally {
      setBusy(false);
    }
  };

  if (!match) return null;

  return (
    <section className="ai-bar-card">
      <div className="ai-bar-top">
        <div className="ai-bar-title">
          <div className="ai-icon-box">
            <BrainCircuit size={18} />
          </div>
          <div>
            <div className="ai-kicker-row">
              <strong>{match.capability}</strong>
              <span className="cat-meta-text">· {match.domain}</span>
              <span className="cat-meta-text">· Human Authorization Required for Actions</span>
            </div>
            <p className="ai-summary-line">{match.summary}</p>
            <div className="ai-rec-line">
              <CheckCircle2 size={14} />
              <span>
                <b>Recommended:</b> {match.recommendation} ({match.authorizedRole})
              </span>
            </div>
          </div>
        </div>
        <div className="ai-bar-actions">
          <button type="button" className="btn-inline" onClick={() => setOpen((v) => !v)}>
            <Sparkles size={14} /> {open ? 'Close AI Brief' : 'Ask AI Analyst'}
          </button>
          <button
            type="button"
            className="btn-inline primary"
            onClick={() => onNavigate(match.targetView)}
          >
            Open Queue <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {open && (
        <div className="ai-drawer-inline">
          <div className="ai-prompt-row">
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={`Ask ${match.capability} about ${domain} trends, bottlenecks, or remediation priorities...`}
            />
            <button type="button" className="btn-inline primary" disabled={busy} onClick={handleAnalyze}>
              {busy ? 'Analyzing...' : 'Generate AI Brief'}
            </button>
          </div>
          <div className="ai-guard-note">
            <LockKeyhole size={13} />
            <span>
              Advisory intelligence only — privileged actions, risk acceptances, CAB sign-offs, and regulatory submissions remain strictly human-authorized.
            </span>
          </div>
          {error && <div className="ai-error-box">{error}</div>}
          {response && (
            <div className="ai-output-box">
              <strong>{domain} AI Advisory Brief</strong>
              <p>{response}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
