// Articulated by Ayan Bhatia

import type { ApiMessage } from './types';

export interface ArtifactState {
  id: string;
  title: string;
  /** MIME-like type, e.g. text/html or application/vnd.ant.react. */
  type?: string;
  language?: string;
  content: string;
  /** Position of the last edit: the artifact is rendered once, here. */
  lastEdit: { msg: number; block: number };
}

export interface ArtifactFold {
  artifacts: Map<string, ArtifactState>;
  warnings: string[];
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/**
 * API CONTRACT: artifacts are `tool_use` blocks named `artifacts` whose `input` has
 * `{ id, command: create | rewrite | update, type, title, language, content, old_str, new_str }`.
 * We fold all edits in conversation order so each artifact can be rendered once, in its final form.
 */
export function foldArtifacts(messages: ApiMessage[]): ArtifactFold {
  const artifacts = new Map<string, ArtifactState>();
  const warnings: string[] = [];

  messages.forEach((msg, mi) => {
    (msg.content ?? []).forEach((block, bi) => {
      if (block.type !== 'tool_use' || block.name !== 'artifacts') return;
      const input = block.input ?? {};
      const id = str(input.id);
      if (!id) return;
      const command = str(input.command) ?? (str(input.content) !== undefined ? 'create' : '');
      const prev = artifacts.get(id);
      const lastEdit = { msg: mi, block: bi };

      if (command === 'create' || command === 'rewrite') {
        artifacts.set(id, {
          id,
          title: str(input.title) ?? prev?.title ?? 'Untitled artifact',
          type: str(input.type) ?? prev?.type,
          language: str(input.language) ?? prev?.language,
          content: str(input.content) ?? '',
          lastEdit,
        });
      } else if (command === 'update') {
        const oldStr = str(input.old_str);
        const newStr = str(input.new_str);
        if (!prev) {
          warnings.push(`Artifact "${id}" was updated but its creation is not on the exported branch; skipped.`);
        } else if (oldStr === undefined || newStr === undefined || !prev.content.includes(oldStr)) {
          warnings.push(`An update to artifact "${prev.title}" could not be applied; showing the last version that could.`);
          prev.lastEdit = lastEdit;
        } else {
          // Function replacer: new_str may contain "$&" or "$1", which String.replace would interpret.
          prev.content = prev.content.replace(oldStr, () => newStr);
          prev.title = str(input.title) ?? prev.title;
          prev.lastEdit = lastEdit;
        }
      }
    });
  });

  return { artifacts, warnings };
}
