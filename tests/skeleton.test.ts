import { describe, expect, it } from 'vitest';
import { createTemplateProjectFile } from '../src/domain/factory';
import { parseSkeletonText, SkeletonParseError } from '../src/domain/textToSkeleton';

function project(): ReturnType<typeof createTemplateProjectFile> {
  return createTemplateProjectFile('测试工程', 'mobile');
}

describe('文字生成页面骨架', () => {
  it('解析「页面名：组件列表」并生成页面骨架', () => {
    const { name, pageType, page } = parseSkeletonText('登录页：手机号输入 + 密码输入 + 登录按钮', project().project);
    expect(name).toBe('登录页');
    expect(pageType).toBe('login');
    expect(page.name).toBe('登录页');
    expect(page.kind).toBe('page');
    expect(page.artboard).toEqual({ width: 375, height: 812 });
    expect(page.layers.length).toBeGreaterThan(3);
    const types = page.layers.map((l) => l.type);
    expect(types).toContain('input');
    expect(types).toContain('button');
  });

  it('自动识别页面类型（列表 / 仪表盘 / 表单 / 首页）', () => {
    expect(parseSkeletonText('商品列表页：搜索框 + 表格', project().project).pageType).toBe('list');
    expect(parseSkeletonText('数据看板：统计卡片 + 折线图', project().project).pageType).toBe('dashboard');
    expect(parseSkeletonText('新建表单：姓名输入 + 提交按钮', project().project).pageType).toBe('form');
    expect(parseSkeletonText('工作台首页：轮播 + 卡片列表', project().project).pageType).toBe('home');
  });

  it('支持组件数量参数 卡片(5)', () => {
    const { page } = parseSkeletonText('首页：卡片(5)', project().project);
    const cards = page.layers.filter((l) => l.type === 'card');
    expect(cards.length).toBe(5);
  });

  it('图表子类型识别（折线图 → line）', () => {
    const { page } = parseSkeletonText('数据看板：折线图', project().project);
    const chart = page.layers.find((l) => l.type === 'chart');
    expect(chart).toBeDefined();
    expect(chart?.props.type).toBe('line');
  });

  it('通栏组件贴边拉满宽度', () => {
    const { page } = parseSkeletonText('商品列表页：搜索框 + 表格', project().project);
    const search = page.layers.find((l) => l.type === 'search');
    expect(search?.x).toBe(0);
    expect(search?.width).toBe(375);
  });

  it('底部标签栏贴底', () => {
    const { page } = parseSkeletonText('首页：底部标签栏', project().project);
    const tab = page.layers.find((l) => l.type === 'bottomTab');
    expect(tab).toBeDefined();
    if (!tab) return;
    expect(tab.y + tab.height).toBe(page.artboard.height);
  });

  it('登录页无组件时补齐默认登录骨架', () => {
    const { page } = parseSkeletonText('登录页', project().project);
    const types = page.layers.map((l) => l.type);
    expect(types).toContain('card');
    expect(types).toContain('input');
    expect(types).toContain('button');
  });

  it('表单页无组件时补齐默认表单骨架', () => {
    const { page } = parseSkeletonText('新建表单', project().project);
    const types = page.layers.map((l) => l.type);
    expect(types).toContain('textarea');
    expect(types).toContain('select');
  });

  it('PC 画板使用 PC 尺寸', () => {
    const { page } = parseSkeletonText('数据看板：统计卡片(4) + 柱状图', createTemplateProjectFile('PC 工程', 'admin').project);
    expect(page.artboard).toEqual({ width: 1280, height: 800 });
  });

  it('无法识别组件时抛错并提示', () => {
    expect(() => parseSkeletonText('页面：未知组件xyz', project().project)).toThrow(SkeletonParseError);
    expect(() => parseSkeletonText('页面：未知组件xyz', project().project)).toThrow(/无法识别组件/);
  });

  it('空输入抛错', () => {
    expect(() => parseSkeletonText('', project().project)).toThrow(SkeletonParseError);
  });

  it('支持英文冒号分隔', () => {
    const { page } = parseSkeletonText('login page: 搜索框 + 表格', project().project);
    expect(page.layers.some((l) => l.type === 'search')).toBe(true);
    expect(page.layers.some((l) => l.type === 'table')).toBe(true);
  });
});
