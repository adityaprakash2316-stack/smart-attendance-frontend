// src/components/TimetableCSVUpload.tsx
import { useState, useRef } from "react";
import { Upload, FileText, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { uploadTimetableCSV, insertTimetableEntries } from "@/lib/api";
import { toast } from "sonner";

interface Props {
  teacherId: string;
  onSuccess?: () => void;
}

export default function TimetableCSVUpload({ teacherId, onSuccess }: Props) {
  const [file,      setFile]      = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result,    setResult]    = useState<{ saved: number } | null>(null);
  const [error,     setError]     = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadTimetableCSV(file);
      setResult(res);
      toast.success(`${res.saved} timetable entries saved`);
      onSuccess?.();
    } catch (e: any) {
      setError(e.message || "Upload failed");
      toast.error("CSV upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && f.name.endsWith(".csv")) handleFile(f);
    else toast.error("Please upload a CSV file");
  };

  return (
    <div className="space-y-4">
      <div className="text-xs text-gray-500 bg-gray-50 border rounded-lg p-3 space-y-1">
        <p className="font-medium">CSV Format (with header row):</p>
        <code className="text-[10px] block">teacherId, subject, classroom, batch, semester, dayOfWeek, startTime, endTime</code>
        <p className="text-[10px]">Example: T001, Mathematics, Room 301, CS-A, 6, MON, 09:00, 10:00</p>
      </div>

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={e => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
        className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-teal-400 hover:bg-teal-50/30 transition-all"
      >
        <input ref={inputRef} type="file" accept=".csv" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        <Upload size={32} className="mx-auto mb-2 text-gray-300" />
        {file ? (
          <div className="flex items-center justify-center gap-2">
            <FileText size={16} className="text-teal-600" />
            <span className="text-sm font-medium text-teal-700">{file.name}</span>
            <button onClick={e => { e.stopPropagation(); setFile(null); }}
              className="text-gray-400 hover:text-red-400">
              <X size={14} />
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-400">Drop CSV here or click to browse</p>
            <p className="text-xs text-gray-300 mt-1">.csv files only</p>
          </>
        )}
      </div>

      <Button onClick={handleUpload} disabled={!file || uploading}
        className="w-full bg-teal-600 hover:bg-teal-700 text-white gap-2">
        {uploading ? "Uploading..." : "Upload Timetable"}
      </Button>

      {result && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg p-3">
          <CheckCircle2 size={16} className="text-green-600" />
          <span className="text-sm text-green-700">{result.saved} entries saved successfully</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertTriangle size={16} className="text-red-500" />
          <span className="text-sm text-red-600">{error}</span>
        </div>
      )}
    </div>
  );
}