/**
 * Drag-and-Drop File Uploader with Client-Side Format & 10 MB Validation.
 */

import { FileText, Image as ImageIcon, UploadCloud, X } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg"];

interface FileDropzoneProps {
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  onError: (msg: string) => void;
  uploadProgress: number;
  isUploading: boolean;
}

export default function FileDropzone({
  selectedFile,
  onFileSelect,
  onError,
  uploadProgress,
  isUploading,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const validateAndPick = (file: File | undefined) => {
    if (!file || isUploading) return;
    const lowerName = (file.name || "").toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      onError("Invalid file type. Please select a PDF, PNG, JPG, or JPEG file.");
      return;
    }
    if (file.size === 0) {
      onError("Selected file is empty.");
      return;
    }
    if (file.size > MAX_BYTES) {
      onError("File size exceeds the 10 MB maximum limit.");
      return;
    }
    onFileSelect(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isUploading) {
      validateAndPick(e.dataTransfer?.files?.[0]);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndPick(e.target?.files?.[0]);
    e.target.value = "";
  };

  const formatBytes = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 KB";
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const safeProgress = Number.isFinite(uploadProgress)
    ? Math.min(100, Math.max(0, uploadProgress))
    : 0;

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!isUploading) inputRef.current?.click();
        }}
        role="button"
        tabIndex={isUploading ? -1 : 0}
        aria-disabled={isUploading}
        onKeyDown={(e) => {
          if (!isUploading && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isUploading
            ? "cursor-not-allowed border-slate-200 bg-slate-100/60 opacity-70 dark:border-slate-800 dark:bg-slate-900/50"
            : isDragging
            ? "cursor-pointer border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30"
            : "cursor-pointer border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-100/80 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-indigo-500 dark:hover:bg-slate-900"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          disabled={isUploading}
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          onChange={handleInputChange}
          className="hidden"
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          Drag &amp; drop an invoice or receipt here, or click to browse
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Supports PDF, PNG, JPG, JPEG · Maximum size 10 MB
        </p>
      </div>

      {selectedFile && (
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {selectedFile.type === "application/pdf" ||
              selectedFile.name.toLowerCase().endsWith(".pdf") ? (
                <FileText className="h-5 w-5 shrink-0 text-rose-500" />
              ) : (
                <ImageIcon className="h-5 w-5 shrink-0 text-indigo-500" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                  {selectedFile.name}
                </p>
                <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {formatBytes(selectedFile.size)}
                </p>
              </div>
            </div>
            {!isUploading && (
              <button
                type="button"
                onClick={() => onFileSelect(null)}
                aria-label="Remove selected file"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {isUploading && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Uploading</span>
                <span className="font-mono tabular-nums">{safeProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${safeProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
