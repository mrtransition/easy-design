import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorLayout } from '../src/app/layout/EditorLayout';
import { createProjectFile } from '../src/domain/factory';
import { Splitter } from '../src/ui/Splitter';
import { useEditorStore } from '../src/store/editorStore';

beforeEach(() => {
  localStorage.clear();
});

describe('编辑器主页布局', () => {
  it('左栏 Tab 化：组件库与页面树在同一侧栏，通过 Tab 切换；右栏为属性 / 交互 / 主题', () => {
    useEditorStore.getState().loadProject(createProjectFile('layout-test', 'mobile'));
    render(<EditorLayout />);

    const left = screen.getByTestId('editor-left-dock');
    const right = screen.getByTestId('editor-right-dock');
    expect(left).toContainElement(screen.getByTestId('component-panel'));
    expect(right).toContainElement(screen.getByTestId('inspector-panel'));
    expect(screen.queryByTestId('page-tree')).toBeNull();

    fireEvent.click(screen.getByTestId('left-tab-pages'));
    expect(left).toContainElement(screen.getByTestId('page-tree'));
    expect(screen.queryByTestId('component-panel')).toBeNull();

    fireEvent.click(screen.getByTestId('left-tab-layers'));
    expect(left).toContainElement(screen.getByTestId('layers-panel'));

    fireEvent.click(screen.getByTestId('right-tab-theme'));
    expect(right).toContainElement(screen.getByTestId('theme-panel'));
    expect(screen.queryByTestId('inspector-panel')).toBeNull();

    // 左右各一条可拖拽分隔条
    expect(screen.getAllByRole('separator')).toHaveLength(2);
  });

  it('侧栏可收起为图标栏，并可再次展开', () => {
    useEditorStore.getState().loadProject(createProjectFile('layout-collapse', 'mobile'));
    render(<EditorLayout />);
    fireEvent.click(screen.getByTestId('left-collapse'));
    expect(screen.getByTestId('left-rail-components')).toBeInTheDocument();
    expect(screen.queryByTestId('component-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('left-rail-layers'));
    expect(screen.getByTestId('layers-panel')).toBeInTheDocument();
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
