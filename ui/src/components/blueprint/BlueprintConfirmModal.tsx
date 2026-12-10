import { useEffect, useState } from 'react';
import { Modal, Tabs } from 'antd';
import { ArrowRight, CheckCircle2, FileCode2, Sparkles } from 'lucide-react';
import type { BlueprintGenerateResponse } from '../../types/studio';

export interface BlueprintConfirmModalProps {
  open: boolean;
  result: BlueprintGenerateResponse | null;
  onClose: () => void;
  onConfirmIntoStudio: (finalPrompt: string) => void;
}

/**
 * 蓝图双产物透明确认弹窗：
 * 清晰展示同步生成的「首轮建站提示词（可微调）」与「已写入站点的专属 Skill」，
 * 用户确认后自动切入构建与预览工作台，并将提示词填入对话框，一键发送即刻开建。
 */
export function BlueprintConfirmModal({
  open,
  result,
  onClose,
  onConfirmIntoStudio,
}: BlueprintConfirmModalProps) {
  const [draftPrompt, setDraftPrompt] = useState('');

  useEffect(() => {
    if (result?.initialPrompt) {
      setDraftPrompt(result.initialPrompt);
    }
  }, [result]);

  if (!result) return null;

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
          <span className="font-semibold">蓝图已保存 · 同步生成专属 Skill 与首轮构建提示词</span>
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
        </div>

        <Tabs
          defaultActiveKey="prompt"
          items={[
            {
              key: 'prompt',
              label: (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                  首轮建站提示词（将自动填入对话框）
                </span>
              ),
              children: (
                <div className="space-y-2">
                  <p className="text-[11px] text-zinc-500">
                    你可以直接在此微调提示词；点击下方确认后将进入「构建与预览」工作台并自动填入输入框，按发送即可调用无头 Agent 开始构建。
                  </p>
                  <textarea
                    rows={11}
                    value={draftPrompt}
                    onChange={(e) => setDraftPrompt(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 font-mono text-xs leading-relaxed text-zinc-800 outline-none focus:border-blue-500 focus:bg-white"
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

        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            返回继续调整蓝图
          </button>
          <button
            type="button"
            onClick={() => onConfirmIntoStudio(draftPrompt.trim() || result.initialPrompt)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800"
          >
            <span>确认并填入对话框</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Modal>
  );
}
