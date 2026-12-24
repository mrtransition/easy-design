import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Bell,
  BellRing,
  Boxes,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  Camera,
  ChartPie,
  Check,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Contact,
  Download,
  Eye,
  Factory,
  FileSpreadsheet,
  FileText,
  Filter,
  Folder,
  Heart,
  History,
  Home,
  Image as ImageIcon,
  Info,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  PackageCheck,
  PackageSearch,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ScanBarcode,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  SquarePen,
  Stamp,
  Star,
  Tags,
  Trash2,
  Truck,
  Undo2,
  Upload,
  User,
  UserCog,
  Users,
  Wallet,
  Warehouse,
  Wifi,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { Spinner } from './state';
import { resolveStyle } from './theme';
import type { RendererProps } from './types';

/** 图标名 → lucide 组件（与 catalog.ICON_NAMES 一一对应） */
export const ICON_COMPONENTS: Record<string, LucideIcon> = {
  star: Star,
  heart: Heart,
  home: Home,
  user: User,
  search: Search,
  bell: Bell,
  settings: Settings,
  check: Check,
  x: X,
  plus: Plus,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  menu: Menu,
  mail: Mail,
  phone: Phone,
  calendar: Calendar,
  clock: Clock,
  download: Download,
  upload: Upload,
  'trash-2': Trash2,
  edit: SquarePen,
  eye: Eye,
  image: ImageIcon,
  folder: Folder,
  'file-text': FileText,
  'shopping-cart': ShoppingCart,
  'message-circle': MessageCircle,
  camera: Camera,
  wifi: Wifi,
  info: Info,
  'layout-dashboard': LayoutDashboard,
  warehouse: Warehouse,
  package: Package,
  'package-search': PackageSearch,
  'package-check': PackageCheck,
  boxes: Boxes,
  'clipboard-list': ClipboardList,
  'clipboard-check': ClipboardCheck,
  receipt: Receipt,
  'file-spreadsheet': FileSpreadsheet,
  calculator: Calculator,
  wallet: Wallet,
  banknote: Banknote,
  landmark: Landmark,
  users: Users,
  contact: Contact,
  'building-2': Building2,
  factory: Factory,
  truck: Truck,
  'scan-barcode': ScanBarcode,
  stamp: Stamp,
  history: History,
  'refresh-cw': RefreshCw,
  'badge-check': BadgeCheck,
  'shield-check': ShieldCheck,
  'key-round': KeyRound,
  briefcase: Briefcase,
  layers: Layers,
  tags: Tags,
  'bell-ring': BellRing,
  'alert-triangle': AlertTriangle,
  'arrow-left-right': ArrowLeftRight,
  printer: Printer,
  'chart-pie': ChartPie,
  'undo-2': Undo2,
  filter: Filter,
  'user-cog': UserCog,
  'map-pin': MapPin,
};

export function IconRenderer({ layer, styleMode, tokens }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const t = tokens ?? DEFAULT_TOKENS;
  const name = typeof layer.props.name === 'string' ? layer.props.name : 'star';
  const platform = typeof layer.props.platform === 'string' ? layer.props.platform : 'web';
  const state = typeof layer.props.state === 'string' ? layer.props.state : 'default';
  const Icon = ICON_COMPONENTS[name] ?? Star;
  const size = Math.max(8, Math.floor(Math.min(layer.width, layer.height)));
  const disabled = state === 'disabled';
  const loading = state === 'loading';
  const error = state === 'error';
  const color = s.lofi
    ? s.color
    : disabled
      ? t.colors.textSecondary
      : error
        ? t.colors.danger
        : s.color;
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color,
    opacity: disabled ? 0.55 : 1,
    boxSizing: 'border-box',
  };
  // 多端草图变体：iOS 圆角方形底、Android 圆形底、Web 保持透明底
  const wrapper: CSSProperties = {
    ...style,
    background: s.lofi
      ? 'transparent'
      : platform === 'ios' && !disabled
        ? t.colors.background
        : platform === 'android' && !disabled
          ? t.colors.background
          : 'transparent',
    borderRadius: platform === 'ios' ? Math.round(size * 0.24) : platform === 'android' ? '50%' : 0,
  };
  return (
    <span style={wrapper} data-icon-platform={platform} data-icon-state={state}>
      {loading ? <Spinner size={size} color="currentColor" /> : <Icon size={size} strokeWidth={2} color="currentColor" />}
    </span>
  );
}
