import { useState } from 'react';
import { Dropdown, Modal, Select, type MenuProps } from 'antd';
import {
  AlertTriangle,
  Bot,
  Cpu,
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
  currentModelLabel?: string;
  viewMode: WorkspaceViewMode;
  previewOpen: boolean;
  busyAction: string | null;
  onSelectSite: (siteKey: string) => void;
  onOpenCreateModal: () => void;
  onOpenModelModal: () => void;
  onTogglePreviewPane: () => void;
  onReopenBlueprint: () => void;
  onSelectAgent: (agentId: string) => void;
  onOpenPublishDrawer: () => void;
  onOpenFolder: (siteKey: string) => void;
  onOpenNativeAgent: (siteKey: string) => void;
  onRetryInstall: (siteKey: string) => void;
  onDeleteSite: (siteKey: string) => Promise<void>;
  onRefresh: () => void;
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
  currentModelLabel,
  viewMode,
  previewOpen,
  busyAction,
  onSelectSite,
  onOpenCreateModal,
  onOpenModelModal,
  onTogglePreviewPane,
  onReopenBlueprint,
  onSelectAgent,
  onOpenPublishDrawer,
  onOpenFolder,
  onOpenNativeAgent,
  onRetryInstall,
  onDeleteSite,
  onRefresh,
}: SitesTopBarProps) {
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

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
                label: '重新配置建站蓝图',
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

  return (
    <>
      <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex items-center gap-1.5 pr-1">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white shadow-xs">
              <Layers className="h-4 w-4" />
            </div>
            <span className="hidden text-sm font-semibold tracking-tight text-zinc-900 sm:inline">
              WebDesign
            </span>
          </div>

          <span className="text-zinc-300">/</span>

          <Select
            size="small"
            showSearch
            optionFilterProp="label"
            placeholder="选择 sites 项目"
            value={currentSite?.siteKey || undefined}
            onChange={(v) => onSelectSite(v)}
            className="min-w-[170px] max-w-[230px]"
            options={sites.map((s) => ({
              value: s.siteKey,
              label: s.displayName !== s.siteKey ? `${s.displayName} (${s.siteKey})` : s.siteKey,
            }))}
          />

          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 active:scale-[0.98]"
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {currentSite?.installStatus === 'installing' && (
            <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200/80 md:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
              后台安装依赖中
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Bot className="h-3.5 w-3.5 text-zinc-500" />
            <Select
              size="small"
              value={selectedAgentId}
              onChange={onSelectAgent}
              options={agentOptions}
              className="w-[140px]"
            />
            <button
              type="button"
              title="切换 Agent 模型 / 配置 Free Token 网关"
              onClick={onOpenModelModal}
              className="inline-flex h-7 max-w-[165px] items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 transition hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
            >
              <Cpu className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span className="truncate">{currentModelLabel || '模型设置'}</span>
            </button>
          </div>

          {currentSite && viewMode === 'studio' && (
            <button
              type="button"
              onClick={onTogglePreviewPane}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition ${
                previewOpen
                  ? 'border-blue-200 bg-blue-50/70 text-blue-700 hover:bg-blue-50'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {previewOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{previewOpen ? '关闭预览' : '打开预览'}</span>
            </button>
          )}

          <button
            type="button"
            title="刷新状态"
            onClick={onRefresh}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          {currentSite && (
            <>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={onOpenPublishDrawer}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50"
              >
                <Rocket className="h-3.5 w-3.5" />
                <span>交付与上线</span>
              </button>

              <Dropdown trigger={['click']} menu={{ items: moreMenuItems }} placement="bottomRight">
                <button
                  type="button"
                  aria-label="更多站点操作"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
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
