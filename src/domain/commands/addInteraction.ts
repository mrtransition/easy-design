import type { Interaction } from '../types';
import type { Command } from './registry';

/** 一个图层最多一条 click 交互：同 sourceLayerId 的旧交互被覆盖。 */
export function createUpsertInteractionCommand(interaction: Interaction): Command {
  return {
    name: '设置交互',
    apply(draft) {
      const others = draft.interactions.filter((it) => it.sourceLayerId !== interaction.sourceLayerId);
      draft.interactions = [...others, interaction];
    },
  };
}

export function createRemoveInteractionCommand(layerId: string): Command {
  return {
    name: '删除交互',
    apply(draft) {
      draft.interactions = draft.interactions.filter((it) => it.sourceLayerId !== layerId);
    },
  };
}