import { X } from 'lucide-react';

interface LegalDialogProps {
  title: string;
  body: string;
  onClose: () => void;
}

export function LegalDialog({ title, body, onClose }: LegalDialogProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-dialog-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#1d3a7a] bg-[#08122c] p-6 text-[#eaf2ff] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 id="legal-dialog-title" className="text-xl font-bold text-white">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-[#93a9d6] hover:text-white hover:bg-white/10 cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-[#93a9d6] leading-relaxed mb-6">{body}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-[#1d3a7a] bg-white/10 px-5 py-2 text-sm font-semibold text-[#eaf2ff] hover:bg-white/15 cursor-pointer transition"
        >
          Close
        </button>
      </div>
    </div>
  );
}
