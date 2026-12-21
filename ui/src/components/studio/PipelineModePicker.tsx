import { Segmented, Tooltip } from 'antd';
import type { PipelineMode } from '../../types/studio';

const OPTIONS: Array<{ value: PipelineMode; label: string; tip: string }> = [
  {
    value: 'auto',
    label: '自动',
    tip: '默认：由 Agent 根据本回合提示词判定完整或轻量链路',
  },
  {
    value: 'full',
    label: '完整链路',
    tip: '强制完整交付纪律（门禁按需）；适合大改或上线前自检',
  },
  {
    value: 'light',
    label: '轻量改动',
    tip: '强制轻量：只改目标、完成即停，禁止习惯性全套门禁',
  },
];

export interface PipelineModePickerProps {
  value: PipelineMode;
  onChange: (next: PipelineMode) => void;
  disabled?: boolean;
}

/**
 * 专业用户可覆盖执行链路；缺省「自动」交 Agent 按提示词判定。
 */
export function PipelineModePicker({ value, onChange, disabled }: PipelineModePickerProps) {
  return (
    <div className="pipeline-mode-picker" role="group" aria-label="执行链路">
      <span className="pipeline-mode-picker__label">执行链路</span>
      <Segmented
        size="small"
        disabled={disabled}
        value={value}
        onChange={(v) => onChange(String(v) as PipelineMode)}
        options={OPTIONS.map((o) => ({
          value: o.value,
          label: (
            <Tooltip title={o.tip} placement="top">
              <span className="pipeline-mode-picker__opt">{o.label}</span>
            </Tooltip>
          ),
        }))}
      />
    </div>
  );
}
