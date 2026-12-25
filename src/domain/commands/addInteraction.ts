import type { Interaction } from '../types';
import type { Command } from './registry';

/** 交互槽位键：整组件级（无 itemIndex）与各条目级各占一个槽。 */
const slotKey = (it: Pick<Interaction, 'sourceLayerId' | 'itemIndex'>): string => `${it.sourceLayerId}:${it.itemIndex ?? -1}`;

/**
 * upsert 一条 click 交互：同 (sourceLayerId, itemIndex) 槽位的旧交互被覆盖，
 * 其余槽位（整组件级 / 其他条目）不受影响。
 */
export function createUpsertInteractionCommand(interaction: Interaction): Command {
  return {
    name: '设置交互',
    apply(draft) {
      const others = draft.interactions.filter((it) => slotKey(it) !== slotKey(interaction));
      draft.interactions = [...others, interaction];
    },
  };
}

/**
 * 删除交互：省略 itemIndex 只删整组件级（条目级保留）；
 * 指定 itemIndex 则只删该条目的交互。图层删除时的整体清理走 deleteLayers 命令。
 */
export function createRemoveInteractionCommand(layerId: string, itemIndex?: number): Command {
  return {
    name: '删除交互',
    apply(draft) {
      draft.interactions = draft.interactions.filter(
        (it) => it.sourceLayerId !== layerId || (itemIndex === undefined ? it.itemIndex !== undefined : it.itemIndex !== itemIndex),
      );
    },
  };
}
