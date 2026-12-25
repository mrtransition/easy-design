import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createTemplateProjectFile } from '../src/domain/factory';
import { buildDeliveryPackage } from '../src/exporter/deliveryPackage';
import { buildInteractionNotes } from '../src/exporter/deliveryPackage';

describe('一键交付包', () => {
  it('zip 内含草图 / AI 提示词(中英) / 交互说明 / README', () => {
    const file = createTemplateProjectFile('交付测试', 'mobile');
    const { bytes, fileName } = buildDeliveryPackage(file, new Date('2026-12-25T08:00:00.000Z'));
    const entries = unzipSync(bytes);
    const names = Object.keys(entries);
    expect(names.some((n) => n.endsWith('.html'))).toBe(true);
    expect(names).toContain('AI提示词-中文.md');
    expect(names).toContain('AI提示词-英文.md');
    expect(names).toContain('交互说明.md');
    expect(names).toContain('README.md');
    expect(fileName).toContain('交付包.zip');
  });

  it('HTML 草图为静态零脚本内容', () => {
    const file = createTemplateProjectFile('交付测试', 'mobile');
    const { bytes } = buildDeliveryPackage(file);
    const entries = unzipSync(bytes);
    const htmlName = Object.keys(entries).find((n) => n.endsWith('.html'))!;
    const html = strFromU8(entries[htmlName]);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('原型草图');
    expect(html).not.toContain('<script');
  });

  it('AI 提示词包含五段式结构', () => {
    const file = createTemplateProjectFile('交付测试', 'mobile');
    const { bytes } = buildDeliveryPackage(file);
    const entries = unzipSync(bytes);
    const zh = strFromU8(entries['AI提示词-中文.md']);
    expect(zh).toContain('页面概述');
    expect(zh).toContain('布局结构');
    expect(zh).toContain('交互逻辑');
  });

  it('交互说明按页面列出交互流程', () => {
    const file = createTemplateProjectFile('交付测试', 'mobile');
    const notes = buildInteractionNotes(file, 'zh');
    expect(notes).toContain('交互说明');
    // 模板工程自带交互，应至少有一个流程条目
    expect(notes).toMatch(/点击「/);
  });

  it('README 说明文件用途与使用建议', () => {
    const file = createTemplateProjectFile('交付测试', 'mobile');
    const { bytes } = buildDeliveryPackage(file);
    const entries = unzipSync(bytes);
    const readme = strFromU8(entries['README.md']);
    expect(readme).toContain('交付包');
    expect(readme).toContain('AI提示词');
    expect(readme).toContain('交互说明');
  });
});
