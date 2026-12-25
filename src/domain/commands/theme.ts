import { mergeTheme } from '../theme';
import type { ProjectThemePatch } from '../types';
import type { Command } from './registry';

/** 修改项目级 M3 主题（种子色 / 明暗 / 对比度 / 形状 / 字体 / 动效），一步撤销。 */
export function createSetThemeCommand(patch: ProjectThemePatch, opts: { coalesceKey?: string } = {}): Command {
  return {
    name: '修改主题',
    coalesceKey: opts.coalesceKey,
    apply(draft) {
      draft.theme = mergeTheme(draft.theme, patch);
    },
  };
}
