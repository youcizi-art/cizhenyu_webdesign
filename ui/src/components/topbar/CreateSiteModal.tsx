import { useState, type FormEvent } from 'react';
import { Modal } from 'antd';
import { FolderPlus } from 'lucide-react';

export interface CreateSiteModalProps {
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onSubmit: (siteKey: string, displayName: string) => Promise<void>;
}

/**
 * 新建 sites/ 前端站点弹窗：仅需填写站点标识（必填）与显示名称（选填）。
 */
export function CreateSiteModal({ open, loading, onClose, onSubmit }: CreateSiteModalProps) {
  const [siteKey, setSiteKey] = useState('');
  const [displayName, setDisplayName] = useState('');

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleaned = siteKey.trim();
    if (!cleaned || loading) return;
    await onSubmit(cleaned, displayName.trim());
    setSiteKey('');
    setDisplayName('');
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={460}
      title={
        <div className="flex items-center gap-2 text-zinc-900">
          <FolderPlus className="h-4 w-4 text-blue-600" />
          <span className="font-semibold">新建站点项目 (sites/)</span>
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
        <div>
          <label htmlFor="wd-new-site-key" className="mb-1.5 block text-xs font-medium text-zinc-700">
            站点标识 (siteKey) <span className="text-red-500">*</span>
          </label>
          <input
            id="wd-new-site-key"
            autoFocus
            value={siteKey}
            onChange={(e) => setSiteKey(e.target.value)}
            placeholder="例如：acme-dental（将创建于 sites/acme-dental）"
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
          <p className="mt-1 text-xs text-zinc-500">
            仅使用英文字母、数字与连字符，同时作为 CMS 集合命名空间前缀。
          </p>
        </div>

        <div>
          <label htmlFor="wd-new-site-name" className="mb-1.5 block text-xs font-medium text-zinc-700">
            名称（选填）
          </label>
          <input
            id="wd-new-site-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="例如：Acme Dental 精密牙科官网"
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!siteKey.trim() || loading}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? '正在初始化工程…' : '创建站点'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
