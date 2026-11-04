"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload, Plus, Trash2, Loader2, FileText, CheckCircle2, Image as ImageIcon } from "lucide-react";

interface UploadEditionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate?: string;
  onSuccess?: () => void;
}

interface PageItem {
  pageNumber: number;
  label: string;
  imageUrl: string;
}

export function UploadEditionDialog({
  open,
  onOpenChange,
  defaultDate,
  onSuccess,
}: UploadEditionDialogProps) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const [date, setDate] = useState<string>(defaultDate || today);
  const [edition, setEdition] = useState<string>("main");
  const [title, setTitle] = useState<string>("");
  const [pdfUrl, setPdfUrl] = useState<string>("");
  const [pages, setPages] = useState<PageItem[]>([
    { pageNumber: 1, label: "పేజీ 1 (Front Page)", imageUrl: "" },
  ]);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");

  const handleAddPage = () => {
    const nextNum = pages.length + 1;
    setPages([
      ...pages,
      { pageNumber: nextNum, label: `పేజీ ${nextNum}`, imageUrl: "" },
    ]);
  };

  const handleRemovePage = (index: number) => {
    if (pages.length <= 1) {
      toast.error("An edition must have at least one page.");
      return;
    }
    const updated = pages
      .filter((_, i) => i !== index)
      .map((p, i) => ({ ...p, pageNumber: i + 1 }));
    setPages(updated);
  };

  const handlePageChange = (index: number, field: keyof PageItem, value: any) => {
    const updated = [...pages];
    updated[index] = { ...updated[index], [field]: value };
    setPages(updated);
  };

  const handleFileUpload = async (index: number, file: File) => {
    setUploading(true);
    setUploadProgress(`Uploading Page ${index + 1}...`);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        handlePageChange(index, "imageUrl", data.url);
        toast.success(`Page ${index + 1} image uploaded!`);
      } else {
        toast.error(data.error || `Failed to upload Page ${index + 1}`);
      }
    } catch (e: any) {
      toast.error("Upload error: " + e.message);
    } finally {
      setUploading(false);
      setUploadProgress("");
    }
  };

  const handleBatchImageUpload = async (files: FileList) => {
    if (files.length === 0) return;
    setUploading(true);
    const newPages: PageItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Uploading image ${i + 1} of ${files.length}...`);
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (res.ok && data.url) {
          newPages.push({
            pageNumber: i + 1,
            label: `పేజీ ${i + 1}`,
            imageUrl: data.url,
          });
        }
      } catch (err) {
        console.error("Batch upload failed for file", file.name, err);
      }
    }

    if (newPages.length > 0) {
      setPages(newPages);
      toast.success(`Uploaded ${newPages.length} broadsheet pages successfully!`);
    } else {
      toast.error("Could not upload selected images. Please check storage configuration.");
    }
    setUploading(false);
    setUploadProgress("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const emptyPages = pages.filter((p) => !p.imageUrl.trim());
    if (emptyPages.length > 0) {
      toast.error(`Please provide an image URL or upload a file for Page ${emptyPages[0].pageNumber}.`);
      return;
    }

    setUploading(true);
    setUploadProgress("Publishing edition...");
    try {
      const res = await fetch("/api/epaper/upload-edition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          edition,
          title: title.trim() || undefined,
          pdfUrl: pdfUrl.trim() || undefined,
          pages,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Edition published live!");
        onOpenChange(false);
        if (onSuccess) onSuccess();
      } else {
        toast.error(data.error || "Failed to publish edition.");
      }
    } catch (err: any) {
      toast.error("Publishing request failed: " + err.message);
    } finally {
      setUploading(false);
      setUploadProgress("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Upload className="w-5 h-5 text-indigo-600" />
            Upload &amp; Publish Print E-Paper
          </DialogTitle>
          <DialogDescription>
            Publish your daily newspaper by uploading broadsheet page images or entering PDF links. Published editions become instantly viewable on the public /epaper page.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 py-2">
          {/* Top Controls: Date & Edition */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Publication Date</Label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Edition Variant</Label>
              <select
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="main">Main Edition (ప్రధాన ఎడిషన్)</option>
                <option value="kurnool">Kurnool (కర్నూలు)</option>
                <option value="nandyal">Nandyal (నంద్యాల)</option>
                <option value="kadapa">Kadapa (కడప)</option>
                <option value="annamayya">Annamayya (అన్నమయ్య)</option>
                <option value="tirupati">Tirupati (తిరుపతి)</option>
                <option value="chittoor">Chittoor (చిత్తూరు)</option>
                <option value="ananthapuramu">Anantapur (అనంతపురం)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Full Edition PDF URL (Optional)</Label>
              <Input
                value={pdfUrl}
                onChange={(e) => setPdfUrl(e.target.value)}
                placeholder="https://.../edition.pdf"
              />
            </div>
          </div>

          {/* Batch Quick Upload Option */}
          <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-indigo-950">
                Batch Upload All Pages at Once
              </p>
              <p className="text-xs text-indigo-700">
                Select all page images (JPG / PNG / WebP) in order to auto-populate all broadsheet pages.
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shadow-sm transition-colors shrink-0">
              <Upload className="w-4 h-4" />
              <span>Select Page Images</span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  if (e.target.files) handleBatchImageUpload(e.target.files);
                }}
              />
            </label>
          </div>

          {/* Page-by-Page List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-bold text-slate-800">
                Broadsheet Pages ({pages.length})
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddPage}
                className="text-xs flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Page
              </Button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {pages.map((p, index) => (
                <div
                  key={index}
                  className="p-3 rounded-lg border bg-slate-50/60 flex flex-col sm:flex-row items-center gap-3"
                >
                  <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                    {p.pageNumber}
                  </span>

                  <Input
                    value={p.label}
                    onChange={(e) => handlePageChange(index, "label", e.target.value)}
                    placeholder="Page Title / Label"
                    className="w-full sm:w-40 text-xs bg-white"
                  />

                  <Input
                    value={p.imageUrl}
                    onChange={(e) => handlePageChange(index, "imageUrl", e.target.value)}
                    placeholder="Image URL (https://...)"
                    className="w-full sm:flex-1 text-xs bg-white font-mono"
                    required
                  />

                  {/* Single file upload button */}
                  <label className="cursor-pointer p-2 rounded-md border bg-white hover:bg-slate-100 text-slate-700 shrink-0" title="Upload image for this page">
                    <ImageIcon className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(index, file);
                      }}
                    />
                  </label>

                  {pages.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemovePage(index)}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 p-2 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between border-t pt-4">
            <span className="text-xs text-slate-500">
              {uploadProgress || (uploading ? "Processing..." : "")}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={uploading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Publish Live Edition
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

