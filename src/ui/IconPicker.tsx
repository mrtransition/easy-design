import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ICON_LABELS, iconNamesOf, searchIconNames } from '../components/catalog';
import { ICON_COMPONENTS } from '../components/renderers/IconRenderer';
import { cn } from './cn';

export interface IconPickerProps {
  value: string;
  onChange: (name: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'erp'>('all');
  const results = useMemo(() => searchIconNames(query, category), [query, category]);
  const total = iconNamesOf(category).length;
  const selectedLabel = value ? ICON_LABELS[value as keyof typeof ICON_LABELS] ?? value : '未选择';
  const hasSelected = results.includes(value as (typeof results)[number]);

  return (
    <div className="space-y-2" data-testid="icon-picker">
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search size={12} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            className={cn('h-7 w-full rounded border border-zinc-200 bg-white pl-7 pr-6 text-xs text-zinc-800 outline-none transition-colors placeholder:text-zinc-400 focus:border-blue-400 focus:ring-1 focus:ring-blue-100')}
            aria-label="搜索图标"
            data-testid="icon-search"
            placeholder="搜索名称或用途，如 库存 / 财务"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button
              type="button"
              aria-label="清空图标搜索"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
              onClick={() => setQuery('')}
            >
              <X size={11} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="图标分类">
        {(
          [
            { key: 'all', label: '全部' },
            { key: 'erp', label: 'ERP 常用' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            data-testid={`icon-group-${item.key}`}
            aria-pressed={category === item.key}
            onClick={() => setCategory(item.key)}
            className={cn(
              'rounded px-2 py-0.5 text-[11px] transition-colors',
              category === item.key ? 'bg-zinc-900 text-white' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        className="grid max-h-44 grid-cols-6 gap-1 overflow-y-auto rounded-md border border-zinc-200 bg-zinc-50/60 p-1.5"
        role="listbox"
        aria-label="图标列表"
      >
        {results.length === 0 ? (
          <p className="col-span-6 py-4 text-center text-[11px] text-zinc-400">没有匹配的图标，试试“库存”“审批”“客户”</p>
        ) : (
          results.map((name) => {
            const Icon = ICON_COMPONENTS[name];
            const selected = value === name;
            return (
              <button
                key={name}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={`${ICON_LABELS[name]}（${name}）`}
                title={`${ICON_LABELS[name]} · ${name}`}
                data-testid={`icon-option-${name}`}
                data-selected={selected ? 'true' : 'false'}
                onClick={() => onChange(name)}
                className={cn(
                  'flex aspect-square items-center justify-center rounded border text-zinc-600 transition-colors',
                  selected
                    ? 'border-blue-500 bg-blue-50 text-blue-600 ring-1 ring-blue-200'
                    : 'border-transparent bg-white hover:border-zinc-300 hover:text-zinc-900',
                )}
              >
                {Icon ? <Icon size={16} strokeWidth={2} /> : name.slice(0, 1)}
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
        <span className="truncate" data-testid="icon-selected-label">
          已选：{selectedLabel}
        </span>
        <span className="shrink-0">
          {results.length === total ? total : `${results.length}/${total}`} 个
        </span>
      </div>
      {!hasSelected && value ? (
        <p className="text-[11px] text-amber-600">当前图标不在筛选中，可直接搜索或切换分类后重新选择。</p>
      ) : null}
    </div>
  );
}
