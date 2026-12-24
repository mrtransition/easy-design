import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  Clock,
  Download,
  Eye,
  FileText,
  Folder,
  Heart,
  Home,
  Image as ImageIcon,
  Info,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Settings,
  ShoppingCart,
  Star,
  Trash2,
  Upload,
  User,
  Wifi,
  X,
  SquarePen,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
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
};

export function IconRenderer({ layer, styleMode }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const name = typeof layer.props.name === 'string' ? layer.props.name : 'star';
  const Icon = ICON_COMPONENTS[name] ?? Star;
  const size = Math.max(8, Math.floor(Math.min(layer.width, layer.height)));
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: s.color,
  };
  return (
    <span style={style}>
      <Icon size={size} strokeWidth={2} color="currentColor" />
    </span>
  );
}