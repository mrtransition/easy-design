import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EditorLayout } from '../src/app/layout/EditorLayout';
import { createProjectFile } from '../src/domain/factory';
import { Splitter } from '../src/ui/Splitter';
import { useEditorStore } from '../src/store/editorStore';

describe('编辑器主页布局', () => {
  it('组件库与页面树不再共用一列，页面树独立位于右侧分区', () => {
    useEditorStore.getState().loadProject(createProjectFile('layout-test', 'mobile'));
    render(<EditorLayout />);

    const left = screen.getByTestId('editor-left-dock');
    const right = screen.getByTestId('editor-right-dock');
    expect(left).toContainElement(screen.getByTestId('component-panel'));
    expect(left).not.toContainElement(screen.getByTestId('page-tree'));
    expect(right).toContainElement(screen.getByTestId('page-tree'));
    expect(right).not.toContainElement(screen.getByTestId('component-panel'));
    expect(screen.getAllByRole('separator')).toHaveLength(3);
  });

  it('分隔条支持键盘微调与边界钳制', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Splitter direction="x" label="调整组件库宽度" size={280} min={220} max={420} onChange={onChange} />,
    );
    const sep = screen.getByRole('separator');
    expect(sep).toHaveAttribute('aria-valuenow', '280');
    fireEvent.keyDown(sep, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(296);

    rerender(<Splitter direction="x" label="调整组件库宽度" size={296} min={220} max={420} onChange={onChange} />);
    fireEvent.keyDown(sep, { key: 'ArrowLeft', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(248);

    rerender(<Splitter direction="x" label="调整组件库宽度" size={248} min={220} max={420} onChange={onChange} />);
    fireEvent.keyDown(sep, { key: 'ArrowLeft', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(220);
  });
});
