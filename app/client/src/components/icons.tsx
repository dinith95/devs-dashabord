// Inline SVG icons, previously string constants in server.ts and markup in index.html.

export const FolderIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M1.5 4.5v8h13v-7h-7l-1.5-2h-4.5z" />
  </svg>
);

export const CodeIcon = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5M9.5 3l-3 10" />
  </svg>
);

export const TrashIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
  </svg>
);

export const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

// Stats rail actions (design: design/repos-panel-stats-rail/).
export const RefreshIcon = ({ spinning }: { spinning: boolean }) => (
  <svg className={spinning ? "spin" : undefined} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 11a8 8 0 1 0-2.3 6.3" />
    <path d="M20 4v7h-7" />
  </svg>
);

export const SyncIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
);

export const CloseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

// Activity bar (design: the "Dashboard – VS Code style side menu" canvas). 24px, VS Code-like stroke.
export const DashboardIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const ClockIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const ChevronIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

// Pull request status icons (design: the PR status canvas).
const PrSvg = ({ children, w = 2.2 }: { children: React.ReactNode; w?: number }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const CheckIcon = () => <PrSvg w={2.4}><path d="M20 6 9 17l-5-5" /></PrSvg>;
export const PersonIcon = () => <PrSvg><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></PrSvg>;
export const AlertIcon = () => <PrSvg w={2.4}><path d="M12 8v5M12 17h.01" /><circle cx="12" cy="12" r="9" /></PrSvg>;
export const CrossIcon = () => <PrSvg w={2.4}><path d="M18 6 6 18M6 6l12 12" /></PrSvg>;
export const ConflictIcon = () => (
  <PrSvg><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M6 8.5V20M18 15.5V9a3 3 0 0 0-3-3h-4" /></PrSvg>
);
export const PencilIcon = () => <PrSvg><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></PrSvg>;
export const CommentIcon = () => <PrSvg><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></PrSvg>;

export const TicketIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" />
    <path d="M14 7v10" strokeDasharray="2 2" />
  </svg>
);

const Svg16 = ({ d, sw = 1.8 }: { d: string; sw?: number }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

// Commit dialog actions (design: design/commit-dialog-redesign/). 17px on a 32px icon button.
const ActionSvg = ({ children, w = 2 }: { children: React.ReactNode; w?: number }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const StageIcon = () => <ActionSvg w={2.4}><path d="M12 5v14M5 12h14" /></ActionSvg>;
export const UnstageIcon = () => <ActionSvg w={2.4}><path d="M5 12h14" /></ActionSvg>;
export const StageAllIcon = () => (
  <ActionSvg w={2.2}><path d="M12 7v10M7 12h10" /><path d="M3 3h18M3 21h18" strokeWidth={1.4} opacity={0.6} /></ActionSvg>
);
export const UnstageAllIcon = () => (
  <ActionSvg w={2.2}><path d="M5 12h14" /><path d="M3 5h18M3 19h18" strokeWidth={1.4} opacity={0.6} /></ActionSvg>
);
export const PanelCloseIcon = () => <ActionSvg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M16 10l-2 2 2 2" /></ActionSvg>;
export const PanelOpenIcon = () => <ActionSvg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M14 10l2 2-2 2" /></ActionSvg>;
export const ExpandAllIcon = () => <ActionSvg><path d="m7 15 5 5 5-5M7 9l5-5 5 5" /></ActionSvg>;
export const CollapseAllIcon = () => <ActionSvg><path d="m7 20 5-5 5 5M7 4l5 5 5-5" /></ActionSvg>;
export const SplitViewIcon = () => <ActionSvg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16" /></ActionSvg>;
export const UnifiedViewIcon = () => <ActionSvg><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 9h10M7 13h10M7 17h6" /></ActionSvg>;

export const PushIcon = () => <Svg16 d="M8 13V3M3.5 7.5L8 3l4.5 4.5" />;
export const DoneIcon = () => <Svg16 d="M3 8.5l3.2 3L13 4.5" sw={2} />;
export const BranchIcon = () => <Svg16 d="M4 5v6M12 7.6c0 2.4-4 1.6-8 3.4M5.6 3.5a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0zM5.6 12.5a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0zM13.6 6a1.6 1.6 0 11-3.2 0 1.6 1.6 0 013.2 0z" sw={1.6} />;
