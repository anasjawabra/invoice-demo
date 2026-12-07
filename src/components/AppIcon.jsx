import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { GlobalIcon } from '@hugeicons/core-free-icons';
import { PrinterIcon } from '@hugeicons/core-free-icons';
import { UserGroupIcon } from '@hugeicons/core-free-icons';
import { ArrowRightDoubleIcon } from '@hugeicons/core-free-icons';
import { SignalZeroIcon, SignalLow02Icon, SignalMedium02Icon, SignalFull02Icon, DashedLineCircleIcon } from '@hugeicons/core-free-icons';
import { Clock01Icon, ArrowUp01Icon, ArrowRight01Icon, ArrowLeft01Icon, ArrowDownDoubleIcon, MinusSignCircleIcon, PieChartIcon, ArrowReloadHorizontalIcon, Attachment01Icon, Search01Icon, FilterIcon, Calendar03Icon, SentIcon, Copy01Icon, Building03Icon, Layers01Icon, Table01Icon } from '@hugeicons/core-free-icons';
import { Add01Icon, Alert02Icon, ArrowDown01Icon, ArrowLeftDoubleIcon, ArrowTurnBackwardIcon, BubbleChatIcon, Cancel01Icon, ChartIncreaseIcon, CircleIcon, DashboardSquare01Icon, Database01Icon, Delete02Icon, Edit02Icon, File01Icon, InformationCircleIcon, Invoice01Icon, JusticeScale01Icon, LockKeyIcon, Logout01Icon, Menu01Icon, MinusSignIcon, Moon02Icon, MoreHorizontalIcon, Settings01Icon, SlidersHorizontalIcon, StopIcon, Sun01Icon, Target01Icon, Tick02Icon, ViewIcon } from '@hugeicons/core-free-icons';

const icons = {
  print: PrinterIcon,
  users: UserGroupIcon,
  language: GlobalIcon,
  'level-very-low': SignalZeroIcon, 'level-low': SignalLow02Icon,
  'level-medium': SignalMedium02Icon, 'level-high': SignalFull02Icon,
  'level-unavailable': DashedLineCircleIcon,
  next: ArrowRight01Icon, previous: ArrowLeft01Icon, first: ArrowLeftDoubleIcon, last: ArrowRightDoubleIcon,
  up: ArrowUp01Icon, down: ArrowDown01Icon, right: ArrowRight01Icon, left: ArrowLeft01Icon,
  'down-double': ArrowDownDoubleIcon, medium: PieChartIcon, unavailable: MinusSignCircleIcon,
  refresh: ArrowReloadHorizontalIcon, attachment: Attachment01Icon, search: Search01Icon,
  filter: FilterIcon, calendar: Calendar03Icon, send: SentIcon, copy: Copy01Icon,
  building: Building03Icon, layers: Layers01Icon, table: Table01Icon, alert: Alert02Icon,
  x: Cancel01Icon, ban: MinusSignCircleIcon, clock: Clock01Icon,
  'dashboard': DashboardSquare01Icon,
  'invoices': Invoice01Icon,
  'risk': Alert02Icon,
  'settings': Settings01Icon,
  'collection': ChartIncreaseIcon,
  'assistant': BubbleChatIcon,
  'enforcement': JusticeScale01Icon,
  'invoice-paid': Invoice01Icon,
  'invoice-open': Invoice01Icon,
  'contracts': File01Icon,
  'chevrons': ArrowLeftDoubleIcon,
  'data-sources': Database01Icon,
  'smart-reports': File01Icon,
  'what-if': ChartIncreaseIcon,
  'decision-room': Target01Icon,
  'menu': Menu01Icon,
  'more': MoreHorizontalIcon,
  'close': Cancel01Icon,
  'cross': Cancel01Icon,
  'chevron': ArrowDown01Icon,
  'sun': Sun01Icon,
  'moon': Moon02Icon,
  'logout': Logout01Icon,
  'check': Tick02Icon,
  'lock': LockKeyIcon,
  'edit': Edit02Icon,
  'delete': Delete02Icon,
  'chart': ChartIncreaseIcon,
  'tune': SlidersHorizontalIcon,
  'info': InformationCircleIcon,
  'plus': Add01Icon,
  'eye': ViewIcon,
  'undo': ArrowTurnBackwardIcon,
  'minus': MinusSignIcon,
  'stop': StopIcon,
  'circle': CircleIcon,
};

/** Shared decorative icons; the containing control supplies its accessible label. */
export default function AppIcon({ name, size = 20, ...props }) {
  return <HugeiconsIcon icon={icons[name] || icons.info} size={size} strokeWidth={2} color="currentColor" aria-hidden="true" focusable="false" data-app-icon={name} className="app-icon" {...props} />;
}
