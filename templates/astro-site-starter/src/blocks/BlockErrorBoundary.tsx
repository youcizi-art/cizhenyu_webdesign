import React from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';

interface BlockErrorBoundaryProps {
  blockName: string;
  blockId?: string;
  children: React.ReactNode;
}

interface BlockErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * 单区块容错边界：
 * 当 AI 生成的自定义区块或异常 props 导致渲染报错时，隔离在当前区块框内，
 * 绝不导致整个 Puck 画布或线上页面白屏，并提供一键唤起 AI 修复入口。
 */
export class BlockErrorBoundary extends React.Component<
  BlockErrorBoundaryProps,
  BlockErrorBoundaryState
> {
  constructor(props: BlockErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): BlockErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  private handleRequestAiFix = () => {
    if (typeof window === 'undefined' || window.parent === window) return;
    window.parent.postMessage(
      {
        type: 'webdesign:ai-fix-block',
        blockName: this.props.blockName,
        blockId: this.props.blockId || '',
        error: this.state.errorMessage,
      },
      '*',
    );
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="my-4 rounded-2xl border border-red-200 bg-red-50/80 p-5 text-red-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span>区块「{this.props.blockName}」渲染异常（已安全隔离）</span>
          </div>
          <button
            type="button"
            onClick={this.handleRequestAiFix}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>让 AI 自动修复此区块</span>
          </button>
        </div>
        <p className="mt-2 font-mono text-xs text-red-700/90 break-all">
          {this.state.errorMessage}
        </p>
      </div>
    );
  }
}
