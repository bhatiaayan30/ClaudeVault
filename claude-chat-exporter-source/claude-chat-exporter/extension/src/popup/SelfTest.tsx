// Articulated by Ayan Bhatia

import { useState } from 'react';
import browser from 'webextension-polyfill';
import { summarizeChecks, type Check, type CheckStatus, type Shape } from '@cce/shared';
import { requestFromTab } from '../lib/messaging';

const LABEL: Record<CheckStatus, string> = { pass: 'Pass', warn: 'Warn', fail: 'Fail', skip: 'Skip' };

interface Report {
  tool: string;
  version: string;
  at: string;
  userAgent: string;
  summary: Record<CheckStatus, number>;
  checks: Check[];
  shapes: Record<string, Shape>;
}

/** Contract Guard: checks the live Claude site against what this tool expects, and produces a report with no message text. */
export function SelfTest({ tabId, notify }: { tabId: number | null; notify: (m: string) => void }) {
  const [report, setReport] = useState<Report | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    if (tabId === null) return;
    setRunning(true);
    const checks: Check[] = [];
    let shapes: Record<string, Shape> = {};
    try {
      const granted = await browser.permissions.contains({ origins: ['https://claude.ai/*'] });
      checks.push({ id: 'permission', label: 'Access to claude.ai granted', status: granted ? 'pass' : 'fail', detail: granted ? 'Granted.' : 'Not granted. In Firefox open about:addons, choose this extension, and allow claude.ai under Permissions.' });
    } catch {
      checks.push({ id: 'permission', label: 'Access to claude.ai granted', status: 'skip', detail: 'This browser does not report permissions.' });
    }
    try {
      const r = await requestFromTab<{ checks: Check[]; shapes: Record<string, Shape> }>(tabId, { type: 'CCE_SELFTEST' });
      checks.push(...r.checks);
      shapes = r.shapes;
    } catch (e) {
      checks.push({ id: 'content-script', label: 'Extension running in the tab', status: 'fail', detail: `${e instanceof Error ? e.message : String(e)} Reload the claude.ai tab and try again.` });
    }
    setReport({ tool: 'claude-chat-exporter', version: browser.runtime.getManifest().version, at: new Date().toISOString(), userAgent: navigator.userAgent, summary: summarizeChecks(checks), checks, shapes });
    setRunning(false);
  };

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      notify('Self-test report copied (no message text in it)');
    } catch (e) {
      notify(`Could not copy: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="selftest">
      <div className="actions">
        <button className="secondary" onClick={() => void run()} disabled={tabId === null || running}>
          {running ? 'Testing…' : 'Run self-test'}
        </button>
        {report && <button className="secondary" onClick={() => void copy()}>Copy report</button>}
      </div>
      <p className="muted small">Checks your live Claude session against what this tool expects. The report has structure only, never message text.</p>
      {report && (
        <>
          <p role="status" className="small">
            <strong>{report.summary.pass} passed</strong>
            {report.summary.warn > 0 && `, ${report.summary.warn} to review`}
            {report.summary.fail > 0 && `, ${report.summary.fail} failed`}
            {report.summary.skip > 0 && `, ${report.summary.skip} skipped`}
          </p>
          <ul className="checks">
            {report.checks.map((c) => (
              <li key={c.id}>
                <span className={`badge ${c.status}`}>{LABEL[c.status]}</span>
                <span><strong>{c.label}.</strong> <span className="muted">{c.detail}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
