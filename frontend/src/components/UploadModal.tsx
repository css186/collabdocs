import { FileUp, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { uploadDocument } from "../api/documents.ts";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (docId: string) => void;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".txt", ".md", ".docx"];

export function UploadModal({ open, onClose, onImported }: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const validateFile = (file: File): string | null => {
    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      return "Unsupported file type. Supported formats: .txt, .md, .docx";
    }
    if (file.size === 0) {
      return "Selected file is empty.";
    }
    if (file.size > MAX_FILE_BYTES) {
      return "File exceeds the 2 MB size limit.";
    }
    return null;
  };

  const handleFile = async (file: File) => {
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const created = await uploadDocument(file);
      onImported(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import file");
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileUp className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-slate-900">Import File</h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            disabled={uploading}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1.5 text-sm text-slate-600">
          Convert an existing file into a new collaborative document.
        </p>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files[0];
            if (dropped) void handleFile(dropped);
          }}
          onClick={() => !uploading && inputRef.current?.click()}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragging
              ? "border-blue-500 bg-blue-50"
              : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-slate-100/70"
          } ${uploading ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload className="mb-3 h-8 w-8 text-blue-600" />
          <p className="text-sm font-medium text-slate-800">
            {uploading ? "Importing document..." : "Click to choose or drag & drop a file"}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Supported formats: <span className="font-medium">.txt</span>,{" "}
            <span className="font-medium">.md</span>,{" "}
            <span className="font-medium">.docx</span> • Max size:{" "}
            <span className="font-medium">2 MB</span>
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) void handleFile(selected);
              e.target.value = "";
            }}
          />
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
