import type { SearchHit } from '@claude-vault/shared/vault';

export function VaultResults({ hits, selected, onSelect, onPreview, onOpen, onDelete, canDelete, remaining, onMore, emptyMessage }: {
  hits: SearchHit[];
  selected: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onPreview: (id: string) => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  canDelete: boolean;
  remaining: number;
  onMore: () => void;
  emptyMessage: string;
}) {
  return <>
    {hits.length === 0 && <p className="empty-results">{emptyMessage}</p>}
    <ul className="hits">
      {hits.map((hit) => <li key={hit.id} className="hit">
        <label className="check">
          <input type="checkbox" aria-label={'Select ' + hit.title} checked={selected.has(hit.id)} onChange={() => onSelect(hit.id)} />
          <strong>{hit.titleParts.map((part, index) => part.match
            ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</strong>
        </label>
        <div className="muted">{hit.updatedAt?.slice(0, 10) ?? ''}{hit.model ? ' · ' + hit.model : ''} · {hit.messageCount} messages</div>
        {hit.snippets.map((snippet) => <p key={snippet.messageIndex} className="snip">
          <em>{snippet.role === 'user' ? 'You' : 'Claude'}:</em>{' '}
          {snippet.parts.map((part, index) => part.match
            ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}
        </p>)}
        <div className="bar">
          <button onClick={() => onPreview(hit.id)}>Preview</button>
          <button onClick={() => onOpen(hit.id)}>Open viewer</button>
          <button className="danger-action" disabled={!canDelete} onClick={() => onDelete(hit.id)}>Delete</button>
        </div>
      </li>)}
    </ul>
    {remaining > 0 && <div className="bar"><button onClick={onMore}>Show more ({remaining} remaining)</button></div>}
  </>;
}
