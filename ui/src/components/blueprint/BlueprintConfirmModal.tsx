import { useEffect, useState } from 'react';
import { Modal, Select, Tabs } from 'antd';
import { ArrowRight, Bot, CheckCircle2, FileCode2, Sparkles } from 'lucide-react';
import type { BlueprintGenerateResponse, DeployAgentInfo } from '../../types/studio';

export interface BlueprintConfirmModalProps {
  open: boolean;
  result: BlueprintGenerateResponse | null;
  agents: DeployAgentInfo[];
  selectedAgentId: string;
  onSelectAgent: (agentId: string) => void;
  onClose: () => void;
  onConfirmAndStartBuild: (finalPrompt: string) => void;
}

/**
 * Blueprint dual-artifact confirm modal.
 * Shows generated prompt + SKILL; on confirm starts a new chat and headless build.
 */
export function BlueprintConfirmModal({
  open,
  result,
  agents,
  selectedAgentId,
  onSelectAgent,
  onClose,
  onConfirmAndStartBuild,
}: BlueprintConfirmModalProps) {
  const [draftPrompt, setDraftPrompt] = useState('');

  useEffect(() => {
    if (result?.initialPrompt) {
      setDraftPrompt(result.initialPrompt);
    }
  }, [result]);

  if (!result) return null;

  const isUpdate = result.buildMode === 'update' || Boolean(result.blueprint?.hasBuiltOnce);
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

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={720}
      title={
        <div className="flex items-center gap-2 text-zinc-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span className="font-semibold">
            {isUpdate
              ? '蓝图已更新 · 确认后按增量更新构建'
              : '蓝图已保存 · 确认后自动创建对话并开始构建'}
          </span>
        </div>
      }
    >
      <div className="mt-3 space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-900">
          <span>已确定性写入：</span>
          <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200/70">
            {result.skillPath}
          </code>
          <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200/70">
            collections.contract.ts ({result.contractCount} 集合)
          </code>
          {isUpdate && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200/80">
              更新构建
            </span>
          )}
        </div>

        <Tabs
          defaultActiveKey="prompt"
          items={[
            {
              key: 'prompt',
              label: (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Sparkles className="h-3.5 w-3.5 text-zinc-900" />
                  {isUpdate ? '更新构建提示词（确认后自动发送）' : '首轮建站提示词（确认后自动发送执行）'}
                </span>
              ),
              children: (
                <div className="space-y-2">
                  <p className="text-[11px] text-zinc-500">
                    {isUpdate
                      ? '可微调增量更新提示词；确认后将创建新对话，Agent 仅按蓝图变更修改对应位置。'
                      : '你可以直接在此微调首轮提示词；点击下方确认后，将自动创建新对话并立即调用所选无头 Agent 开始站点构建。'}
                  </p>
                  <textarea
                    rows={11}
                    value={draftPrompt}
                    onChange={(e) => setDraftPrompt(e.target.value)}
                    className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] p-3 font-mono text-sm leading-relaxed text-zinc-800 outline-none focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                  />
                </div>
              ),
            },
            {
              key: 'skill',
              label: (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <FileCode2 className="h-3.5 w-3.5 text-zinc-600" />
                  已生成的站点专属 Skill (SKILL.md)
                </span>
              ),
              children: (
                <pre className="max-h-[290px] overflow-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 text-[11px] leading-relaxed text-zinc-100">
                  {result.skillMarkdown}
                </pre>
              ),
            },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <Bot className="h-4 w-4 text-zinc-900" />
            <span className="font-medium text-zinc-700">执行 Agent：</span>
            <Select
              size="small"
              value={selectedAgentId}
              onChange={onSelectAgent}
              options={agentOptions}
              className="w-[155px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-zinc-300/80 bg-white/80 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-white"
            >
              返回继续调整蓝图
            </button>
            <button
              type="button"
              onClick={() => onConfirmAndStartBuild(draftPrompt.trim() || result.initialPrompt)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800"
            >
              <span>{isUpdate ? '确认并更新构建' : '确认并立即开始构建'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
