import { useState } from 'react';
import browser from 'webextension-polyfill';

interface Release {
  version: string;
  date?: string;
  context: string;
  sections: { category: string; items: { title: string; body: string }[] }[];
}

// The build injects only released entries, using the planned version during a bump.
declare const __VAULT_ABOUT__: { license: string; releases: Release[] };

function releaseDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
}

export function AboutPanel() {
  const { license, releases } = __VAULT_ABOUT__;
  const [version] = useState(() => browser.runtime.getManifest().version);
  const [selected, setSelected] = useState(0);
  const entry = releases[selected];
  const date = releases[0].date;
  return <details className="card disclosure about">
    <summary>About Claude Vault <span className="tag">v{version}</span></summary>
    <dl>
      <dt>Release date</dt><dd>{date && <time dateTime={date}>{releaseDate(date)}</time>}</dd>
      <dt>License</dt><dd><a href="license.txt" target="_blank" rel="noopener noreferrer">{license}</a></dd>
    </dl>
    <div className="select-row">
      <label htmlFor="release-history">Changelog</label>
      <select id="release-history" value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
        {releases.map((release, i) => <option key={release.version} value={i}>v{release.version}{i === 0 ? ' · Installed' : ''}</option>)}
      </select>
    </div>
    <div className="release-history" key={entry.version} tabIndex={0} role="region" aria-label={'Changes in v' + entry.version}>
      {selected > 0 && entry.date && <time dateTime={entry.date}>{releaseDate(entry.date)}</time>}
      {entry.context && <p className="muted">{entry.context}</p>}
      {entry.sections.map(({ category, items }, i) => <section key={i}>
        <h2 className="eyebrow">{category}</h2>
        <ul>{items.map(({ title, body }, j) => <li key={j}>
          {title !== category && <strong>{title}. </strong>}{body}
        </li>)}</ul>
      </section>)}
    </div>
  </details>;
}
