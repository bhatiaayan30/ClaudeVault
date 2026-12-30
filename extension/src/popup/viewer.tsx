import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EXPORTERS, renderHtml, saveTextFile, type Conversation, type Diagnostics, type ExportFormat, type ParseResult } from '@claude-vault/shared';
import { openVault } from '@claude-vault/shared/vault';
import browser from 'webextension-polyfill';
import { renderExport, type Rendered } from '../lib/export';
import { requestFromTab } from '../lib/messaging';
import { loadSettings } from '../lib/storage';
import { useTheme } from './useTheme';
import './viewer.css';

interface SessionStash {
  result: ParseResult;
  createdAt: number;
}

function Viewer() {
  const [output, setOutput] = useState<Rendered | null>(null);
  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [conv, setConv] = useState<Conversation | null>(null);
  const [html, setHtml] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [source, setSource] = useState(false);
  const [status, setStatus] = useState('');
  const q = new URLSearchParams(location.search);
  const initialFormat = (q.get('format') as ExportFormat | null) ?? 'md';
  const [format, setFormat] = useState<ExportFormat>(EXPORTERS.some((e) => e.id === initialFormat) ? initialFormat : 'md');
  const vaultIdParam = q.get('vaultId');
  const tabParam = Number(q.get('tab'));
  const sessionKey = q.get('session');
  const def = EXPORTERS.find((e) => e.id === format);

  useTheme();

  // Load source conversation once (Vault ID -> offline IDB; session handoff -> zero extra API call; else tab CCE_LOAD).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (vaultIdParam) {
        const v = await openVault(indexedDB);
        try {
          const rec = await v.get(vaultIdParam);
          if (!rec) throw new Error('This conversation is no longer in the Vault.');
          if (!cancelled) setConv(rec.conversation);
        } finally {
          v.close();
        }
        return;
      }
      if (sessionKey) {
        const session = (browser.storage as typeof browser.storage & {
          session?: { get: (k: string) => Promise<Record<string, unknown>>; remove: (k: string) => Promise<void> };
        }).session;
        if (session?.get) {
          try {
            const got = (await session.get(sessionKey))[sessionKey] as SessionStash | undefined;
            void session.remove(sessionKey).catch(() => undefined);
            if (got?.result && Date.now() - got.createdAt < 60_000) {
              if (!cancelled) {
                setConv(got.result.conversation);
                setDiag(got.result.diagnostics);
              }
              return;
            }
          } catch {
            /* fall back to live tab load */
          }
        }
      }
      if (!Number.isInteger(tabParam) || tabParam <= 0) throw new Error('Invalid preview link.');
      const res = await requestFromTab<ParseResult>(tabParam, { type: 'CCE_LOAD' });
      if (!cancelled) {
        setConv(res.conversation);
        setDiag(res.diagnostics);
      }
    })().catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : String(e));
    });
    return () => { cancelled = true; };
  }, [vaultIdParam, tabParam, sessionKey]);

  // Render the selected format whenever conversation or format changes.
  useEffect(() => {
    if (!conv || !def?.implemented) return;
    let cancelled = false;
    let objectUrl = '';
    void (async () => {
      const settings = await loadSettings();
      const params = new URLSearchParams(location.search);
      const handoff = params.has('handoff') ? params.get('handoff') !== '0' : settings.handoff;
      const rawMax = params.get('maxTokens') ? Number(params.get('maxTokens')) : settings.contextMaxTokens;
      const maxTokens = rawMax && Number.isFinite(rawMax) && rawMax >= 256 ? Math.floor(rawMax) : null;
      const rendered = await renderExport(format, conv, {
        handoff,
        maxTokens: format === 'context' ? maxTokens : null,
        filenameTemplate: settings.filenameTemplate,
      });
      if (cancelled) return;
      if (format === 'pdf') {
        objectUrl = URL.createObjectURL(new Blob([rendered.data as BlobPart], { type: rendered.mime }));
        setUrl(objectUrl);
      } else {
        setUrl('');
      }
      setHtml(format === 'docx' ? renderHtml(conv) : '');
      setOutput(rendered);
      document.title = `${rendered.name} · Export preview`;
    })().catch((e: unknown) => {
      if (!cancelled) setError(e instanceof Error ? e.message : String(e));
    });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [conv, format, def]);

  const copyOutput = async () => {
    if (!output || typeof output.data !== 'string') return;
    try {
      await navigator.clipboard.writeText(output.data);
      setStatus('Copied to clipboard.');
    } catch (e) {
      setStatus(`Could not copy: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const openPrintView = () => {
    if (!conv) return;
    const blobUrl = URL.createObjectURL(new Blob([renderHtml(conv)], { type: 'text/html;charset=utf-8' }));
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  };

  return <main className="viewer">
    <header>
      <img src="./icons/icon.svg" alt="" width="36" height="36" />
      <div className="viewer-title"><h1>{def?.label ?? 'Export'} preview</h1><p>{output?.name ?? conv?.title ?? 'Claude Vault'}</p></div>
      <div className="viewer-actions">
        {diag && diag.completeness !== 'complete' && (
          <span className="status-pill warn" role="status">
            {diag.completeness === 'fallback' ? 'Page fallback' : 'Partial'}
          </span>
        )}
        {vaultIdParam && <span className="status-pill">Vault (offline)</span>}
        {conv && (
          <select aria-label="Preview format" value={format} onChange={(e) => {
            setOutput(null);
            setUrl('');
            setHtml('');
            setSource(false);
            setError('');
            setStatus('');
            setFormat(e.target.value as ExportFormat);
          }}>
            {EXPORTERS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
        )}
        {conv && <button className="secondary" onClick={openPrintView}>Print / Save PDF</button>}
        {output?.copyable && <button className="secondary" onClick={() => void copyOutput()}>Copy</button>}
        {output && <button className="primary" onClick={() => saveTextFile(document, output.data, output.name, output.mime)}>Download file</button>}
      </div>
    </header>
    {status && <p role="status" className="note">{status}</p>}
    {error && <p role="alert">Could not open preview. {vaultIdParam ? '' : 'Keep the original Claude tab open and try again. '}{error}</p>}
    {!output && !error && <p role="status">Preparing preview…</p>}
    {output && <>
      {(format === 'html' || (format === 'pdf' && url)) && (
        <div className="viewer-toolbar">
          {format === 'html' && <button className="mode" onClick={() => setSource(!source)}>{source ? 'Show preview' : 'Show source'}</button>}
          {format === 'pdf' && url && <a className="mode" href={url} target="_blank" rel="noreferrer">Open PDF in browser</a>}
        </div>
      )}
      {format === 'pdf' && url && (
        /* oxlint-disable-next-line react/iframe-missing-sandbox -- Native PDF viewers require an unsandboxed frame. */
        <iframe className="pdf" title="PDF document" src={url} />
      )}
      {(format === 'html' || format === 'docx') && !(format === 'html' && source)
        ? <iframe title="Document preview" sandbox="" srcDoc={format === 'docx' ? html : String(output.data)} />
        : format !== 'pdf' && <pre>{String(output.data)}</pre>}
      {format === 'docx' && <p className="note">This is a reading preview. Download the DOCX to view the Word document.</p>}
    </>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<Viewer />);
