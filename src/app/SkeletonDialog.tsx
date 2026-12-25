import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { createAddPageCommand } from '../domain/commands/pageOps';
import { parseSkeletonText, SkeletonParseError } from '../domain/textToSkeleton';
import type { Project } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { toastSuccess } from '../ui/Toast';

export interface SkeletonDialogProps {
  open: boolean;
  onClose: () => void;
  /** 当前项目（用于画板类型与尺寸） */
  project: Project | null;
}

const EXAMPLES = [
  '登录页：手机号输入 + 密码输入 + 登录按钮 + 忘记密码',
  '商品订单列表页：搜索框 + 表格 + 底部标签栏',
  '数据看板：统计卡片(4) + 折线图 + 柱状图',
  '新建表单：姓名输入 + 手机号输入 + 下拉选择 + 提交按钮',
];

export function SkeletonDialog({ open, onClose, project }: SkeletonDialogProps): React.ReactElement | null {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!project) return null;

  const generate = (): void => {
    setError(null);
    try {
      const { page } = parseSkeletonText(text, project);
      const state = useEditorStore.getState();
      state.dispatch(createAddPageCommand(page));
      state.setCurrentPage(page.id);
      onClose();
      setText('');
      toastSuccess(`已生成「${page.name}」页面骨架，可继续调整文案与样式`);
    } catch (err) {
      if (err instanceof SkeletonParseError) setError(err.message);
      else setError('生成失败，请检查输入内容');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="文字生成页面骨架" width={520}>
      <div className="space-y-3">
        <p className="text-[11px] leading-5 text-zinc-500">
          用一句话描述页面，本地规则引擎（零网络请求）即时生成可编辑的页面骨架。格式：<code className="rounded bg-zinc-100 px-1">页面名：组件1 + 组件2(数量) + 组件3</code>
        </p>
        <textarea
          data-testid="skeleton-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="例如：登录页：手机号输入 + 密码输入 + 登录按钮"
          rows={3}
          className="w-full resize-y rounded-lg border border-zinc-200 px-3 py-2 text-[13px] text-zinc-800 outline-none placeholder:text-zinc-400 focus:border-blue-400"
        />
        {error ? (
          <p data-testid="skeleton-error" className="rounded-md bg-red-50 px-3 py-2 text-[12px] text-red-600">
            {error}
          </p>
        ) : null}
        <div className="rounded-md bg-zinc-50 px-3 py-2">
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-zinc-500">
            <Sparkles size={11} />
            示例（点击填入）
          </p>
          <div className="flex flex-col gap-1">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="rounded px-2 py-1 text-left text-[11px] text-zinc-500 transition-colors hover:bg-white hover:text-blue-600"
                onClick={() => {
                  setText(ex);
                  setError(null);
                }}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[10px] leading-4 text-zinc-400">
          支持组件：搜索框 / 输入框 / 按钮 / 卡片 / 列表 / 表格 / 图表 / 导航栏 / 统计卡片 / 头像 / 图片 / 下拉 / 开关 / 标签 等；页面类型自动识别：登录 / 列表 / 表单 / 仪表盘 / 详情 / 个人中心 / 首页。
        </p>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-zinc-100 px-5 py-3">
        <Button onClick={onClose}>取消</Button>
        <Button variant="primary" data-testid="skeleton-generate" onClick={generate} disabled={!text.trim()}>
          生成骨架
        </Button>
      </div>
    </Dialog>
  );
}
