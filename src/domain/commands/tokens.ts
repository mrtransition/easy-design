import type { DesignTokensPatch } from '../types';
import { mergeTokens } from '../tokens';
import type { Command } from './registry';

export function createUpdateTokensCommand(patch: DesignTokensPatch, opts: { coalesceKey?: string } = {}): Command {
  return {
    name: '修改设计 Token',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      draft.tokens = mergeTokens(draft.tokens, patch, draft.theme);
    },
  };
}
