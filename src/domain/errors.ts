export type ErrorCode =
  | 'E_FILE_INVALID'
  | 'E_SCHEMA_VERSION_UNSUPPORTED'
  | 'E_LAYER_LIMIT'
  | 'E_ASSET_MISSING'
  | 'E_INTERACTION_DANGLING'
  | 'E_EXPORT_TOO_LARGE'
  | 'E_EXPORT_FAILED'
  | 'E_QUOTA_EXCEEDED';

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  E_FILE_INVALID: '文件已损坏，无法打开',
  E_SCHEMA_VERSION_UNSUPPORTED: '该工程由更新版本创建，请升级工具',
  E_LAYER_LIMIT: '当前页元素过多，建议拆分为多个页面',
  E_ASSET_MISSING: '图片资源丢失，已显示占位',
  E_INTERACTION_DANGLING: '已自动移除无效交互（N 条）',
  E_EXPORT_TOO_LARGE: '工程体积过大，请压缩图片后重试',
  E_EXPORT_FAILED: '导出失败，请重试',
  E_QUOTA_EXCEEDED: '本地存储已满，请清理历史项目',
};

export class DomainError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'DomainError';
    this.code = code;
  }
}

/** 把任意异常翻译为面向用户的中文提示。 */
export function errorMessage(err: unknown): string {
  if (err instanceof DomainError) {
    return ERROR_MESSAGES[err.code] ?? err.message;
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code: unknown }).code;
    if (typeof code === 'string' && code in ERROR_MESSAGES) {
      return ERROR_MESSAGES[code as ErrorCode];
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return '操作失败，请重试';
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}