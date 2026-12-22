import { useState } from 'react';
import { Dropdown, Modal, Select, type MenuProps } from 'antd';
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  FolderOpen,
  Layers,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Rocket,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { DeployAgentInfo, SiteProject } from '../../types/studio';

export type WorkspaceViewMode = 'blueprint' | 'studio';

export interface SitesTopBarProps {
  sites: SiteProject[];
  currentSite: SiteProject | null;
  agents: DeployAgentInfo[];
  selectedAgentId: string;
  viewMode: WorkspaceViewMode;
  previewOpen: boolean;
  busyAction: string | null;
  /** CMS 已登录时可切直连 */
  cmsLoggedIn?: boolean;
  onSelectSite: (siteKey: string) => void;
  onOpenCreateModal: () => void;
  onTogglePreviewPane: () => void;
  onReopenBlueprint: () => void;
  onSelectAgent: (agentId: string) => void;
  onOpenPublishDrawer: () => void;
  onOpenFolder: (siteKey: string) => void;
  onOpenNativeAgent: (siteKey: string) => void;
  onRetryInstall: (siteKey: string) => void;
  onDeleteSite: (siteKey: string) => Promise<void>;
  /** 内容模式：local=seed / live=CMS 直连 */
  onSetContentMode?: (siteKey: string, mode: 'local' | 'live') => void | Promise<unknown>;
}

/**
 * WebDesign 子顶栏：
 * - 专注 sites/ 项目切换、弹窗新建与受控物理删除二次确认；
 * - 工作台模式下提供「开关右侧预览窗」按钮；
 * - 「重新配置建站蓝图」收纳进右侧更多菜单。
 */
export function SitesTopBar({
  sites,
  currentSite,
  agents,
  selectedAgentId,
  viewMode,
  previewOpen,
  busyAction,
  cmsLoggedIn = false,
  onSelectSite,
  onOpenCreateModal,
  onTogglePreviewPane,
  onReopenBlueprint,
  onSelectAgent,
  onOpenPublishDrawer,
  onOpenFolder,
  onOpenNativeAgent,
  onRetryInstall,
  onDeleteSite,
  onSetContentMode,
}: SitesTopBarProps) {
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const contentMode = currentSite?.dataSource === 'cms' ? 'live' : 'local';
  const contentModeBusy = busyAction === 'content-mode';

  const builtinAgents = agents.filter((a) => a.id === 'dsh_agent' || a.id === 'opencode_agent');
  const agentOptions =
    builtinAgents.length > 0
      ? builtinAgents.map((a) => ({
          value: a.id,
          label: a.id === 'dsh_agent' ? 'DSH Agent (RPC)' : 'OpenCode (CLI)',
        }))
      : [
          { value: 'dsh_agent', label: 'DSH Agent (RPC)' },
          { value: 'opencode_agent', label: 'OpenCode (CLI)' },
        ];

  const isDeletingCurrent = Boolean(
    currentSite && busyAction === `delete:${currentSite.siteKey}`,
  );

  const handleConfirmDelete = async () => {
    if (!currentSite) return;
    const targetKey = currentSite.siteKey;
    // 先关闭确认弹窗，交由全局全屏 Loading 遮罩锁屏直至物理删除彻底完成
    setDeleteModalOpen(false);
    await onDeleteSite(targetKey);
  };

  const moreMenuItems: MenuProps['items'] = currentSite
    ? [
        ...(viewMode === 'studio'
          ? [
              {
                key: 'reopen-blueprint',
                label: '重新打开建站向导',
                icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
                onClick: onReopenBlueprint,
              },
            ]
          : []),
        {
          key: 'folder',
          label: '打开本地站点目录',
          icon: <FolderOpen className="h-3.5 w-3.5" />,
          onClick: () => onOpenFolder(currentSite.siteKey),
        },
        {
          key: 'native-agent',
          label: '在原生 Agent 界面中打开',
          icon: <ExternalLink className="h-3.5 w-3.5" />,
          onClick: () => onOpenNativeAgent(currentSite.siteKey),
        },
        {
          key: 'reinstall',
          label: '重新安装站点依赖 (npm install)',
          icon: <RefreshCw className="h-3.5 w-3.5" />,
          onClick: () => onRetryInstall(currentSite.siteKey),
        },
        { type: 'divider' },
        {
          key: 'delete',
          danger: true,
          label: '物理删除当前站点项目',
          icon: <Trash2 className="h-3.5 w-3.5" />,
          onClick: () => setDeleteModalOpen(true),
        },
      ]
    : [];

  /** 顶栏控件统一高度：与 Ant Design Select middle（32px）对齐 */
  const ctrlH = 'h-8';
  const selectStyles = {
    root: { height: 32 },
  } as const;

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-900/5 bg-[#f3f1ec]/90 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex items-center gap-1.5 pr-1">
            <div className={`flex ${ctrlH} w-8 items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/15`}>
              <Layers className="h-4 w-4" />
            </div>
            <div className="hidden flex-col leading-none sm:flex">
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                磁帧鱼
              </span>
              <span className="text-sm font-semibold tracking-tight text-zinc-900">WebDesign</span>
            </div>
          </div>

          <span className="text-zinc-300">/</span>

          <Select
            showSearch
            optionFilterProp="label"
            placeholder="请选择"
            value={currentSite?.siteKey || ''}
            onChange={(v) => onSelectSite(typeof v === 'string' ? v : '')}
            className="wd-topbar-select min-w-[170px] max-w-[230px]"
            styles={selectStyles}
            options={[
              { value: '', label: '请选择' },
              ...sites.map((s) => ({
                value: s.siteKey,
                label: s.displayName !== s.siteKey ? `${s.displayName} (${s.siteKey})` : s.siteKey,
              })),
            ]}
          />

          <button
            type="button"
            onClick={onOpenCreateModal}
            className={`inline-flex ${ctrlH} cursor-pointer items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-3 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 hover:bg-white active:scale-[0.98]`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>添加</span>
          </button>

          {currentSite && (
            <button
              type="button"
              title="物理删除当前站点项目"
              disabled={Boolean(busyAction)}
              onClick={() => setDeleteModalOpen(true)}
              className={`inline-flex ${ctrlH} w-8 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-45`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {currentSite?.installStatus === 'installing' && (
            <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200/80 md:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
              后台安装依赖中
            </span>
          )}

          {currentSite && onSetContentMode && (
            <div
              className={`ml-1 flex ${ctrlH} items-center gap-0.5 rounded-full border border-zinc-300/80 bg-white/90 p-0.5 shadow-sm`}
              title={
                contentMode === 'live'
                  ? '直连线上：读写 CMS；完整同步仍靠更新部署'
                  : '本地：读写 seed；推上线用更新部署'
              }
              role="group"
              aria-label="内容数据模式"
            >
              <span className="hidden pl-2 pr-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400 sm:inline">
                数据
              </span>
              <button
                type="button"
                disabled={Boolean(busyAction) || contentModeBusy}
                onClick={() => void onSetContentMode(currentSite.siteKey, 'local')}
                className={`inline-flex ${ctrlH} cursor-pointer items-center rounded-full px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  contentMode === 'local'
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                本地
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction) || contentModeBusy || !cmsLoggedIn}
                title={cmsLoggedIn ? '直连线上 CMS' : '请先登录 CMS'}
                onClick={() => {
                  if (!cmsLoggedIn) return;
                  void onSetContentMode(currentSite.siteKey, 'live');
                }}
                className={`inline-flex ${ctrlH} cursor-pointer items-center rounded-full px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  contentMode === 'live'
                    ? 'bg-zinc-900 text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                直连
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className={`flex ${ctrlH} items-center gap-2 rounded-full border border-zinc-300/80 bg-white/80 pl-2.5 pr-1`}>
            <Bot className="h-5 w-5 shrink-0 text-zinc-700" strokeWidth={2} aria-hidden />
            <Select
              value={selectedAgentId}
              onChange={onSelectAgent}
              options={agentOptions}
              variant="borderless"
              className="wd-topbar-select w-[148px]"
              styles={selectStyles}
              popupMatchSelectWidth={false}
            />
          </div>

          {currentSite && viewMode === 'studio' && (
            <button
              type="button"
              title={previewOpen ? '关闭预览' : '打开预览'}
              aria-label={previewOpen ? '关闭预览' : '打开预览'}
              onClick={onTogglePreviewPane}
              className={`inline-flex ${ctrlH} w-8 cursor-pointer items-center justify-center rounded-full border transition ${
                previewOpen
                  ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                  : 'border-zinc-300/80 bg-white/80 text-zinc-700 hover:bg-white'
              }`}
            >
              {previewOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {currentSite && (
            <>
              <button
                type="button"
                title="交付与上线"
                aria-label="交付与上线"
                disabled={Boolean(busyAction)}
                onClick={onOpenPublishDrawer}
                className={`inline-flex ${ctrlH} w-8 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Rocket className="h-3.5 w-3.5" />
              </button>

              <Dropdown trigger={['click']} menu={{ items: moreMenuItems }} placement="bottomRight">
                <button
                  type="button"
                  aria-label="更多站点操作"
                  className={`inline-flex ${ctrlH} w-8 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-600 transition hover:bg-white hover:text-zinc-900`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </Dropdown>
            </>
          )}
        </div>
      </header>

      {/* 受控物理删除站点二次确认弹窗 */}
      <Modal
        open={deleteModalOpen && Boolean(currentSite)}
        onCancel={() => {
          if (!isDeletingCurrent) setDeleteModalOpen(false);
        }}
        footer={null}
        centered
        width={460}
        title={
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-4 w-4" />
            <span className="font-semibold">确认物理删除站点项目？</span>
          </div>
        }
      >
        {currentSite && (
          <div className="mt-3 space-y-3 text-xs text-zinc-600">
            <p className="leading-relaxed">
              即将从本机磁盘永久删除站点 <strong className="text-zinc-900">{currentSite.displayName}</strong>，并自动停止其预览/依赖进程、同步清理关联的底层 Agent 会话记录。此操作不可恢复。
            </p>
            <div className="rounded-lg border border-red-200/80 bg-red-50/60 px-3 py-2 font-mono text-[11px] text-red-800 break-all">
              {currentSite.path}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingCurrent}
                onClick={() => setDeleteModalOpen(false)}
                className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isDeletingCurrent}
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-50"
              >
                {isDeletingCurrent ? '正在物理删除…' : '确认物理删除'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
