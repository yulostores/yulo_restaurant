// The six compliance documents admin reviews, one upload slot each.
//
// Store Settings has always captured the *numbers* off these documents (FSSAI, GST, PAN,
// registration) while the super admin's review panel asked for the documents themselves —
// so every store showed "0/6 Documents Uploaded" there with no way for an owner to change
// that. This is that missing half: what an owner uploads here is what a reviewer opens
// there, with the same per-document verified / rejected state read back on both sides.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import ConfirmDialog from "@/components/ConfirmDialog";
import DocumentViewer, { documentFileName } from "@/components/DocumentViewer";
import {
  ALLOWED_DOCUMENT_TYPES,
  DOCUMENT_TYPES,
  MAX_DOCUMENT_BYTES,
  useDeleteDocument,
  useDocuments,
  useUploadDocument,
} from "@/hooks/owner/useDocuments";
import { ownerApi } from "@/api/owner.api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

// The bank proof (cancelled cheque / statement) is uploaded with the bank account itself, on
// Payments → Bank & payout settings, where it is mandatory — not here.
const COMPLIANCE_TYPES = DOCUMENT_TYPES.filter((d) => d.type !== "bank_statement");

const STATUS_STYLES = {
  verified: { label: "Verified", icon: CheckCircle2, variant: "ok" },
  rejected: { label: "Rejected", icon: XCircle, variant: "danger" },
  pending: { label: "Under review", icon: AlertCircle, variant: "warn" },
};

function StatusPill({ status }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.pending;
  const Icon = style.icon;
  return (
    <Badge variant={style.variant} className="shrink-0">
      <Icon className="h-3.5 w-3.5" />
      {style.label}
    </Badge>
  );
}

const formatBytes = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function DocumentRow({ definition, doc, onUpload, onDelete, onView, busy, error }) {
  const inputRef = useRef(null);
  // A verified document is settled — the server answers 409 to a replacement, so the
  // controls that would produce one are not offered.
  const locked = doc?.status === "verified";

  return (
    <div className="border-b border-ds-border py-3.5 last:border-0">
      <div className="flex flex-wrap items-center gap-3.5 sm:flex-nowrap">
        <span
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
            doc?.status === "verified"
              ? "bg-ds-s100 text-ds-s700"
              : doc?.status === "rejected"
                ? "bg-ds-e100 text-ds-e700"
                : "bg-ds-n75 text-ds-text2",
          )}
        >
          {doc?.status === "verified" ? <Check className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold text-ds-text">{definition.label}</p>
          <p className="truncate text-xs text-ds-text3">
            {doc?.url ? documentFileName(doc) : definition.hint}
          </p>
        </div>
        {doc?.url ? <StatusPill status={doc.status} /> : null}
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_DOCUMENT_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Reset first: picking the same file twice in a row fires no change event
            // otherwise, which makes a retry after a failed upload look like a dead button.
            e.target.value = "";
            if (file) onUpload(file);
          }}
        />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {doc?.url ? (
            <Button type="button" size="sm" variant="outline" onClick={onView}>
              <Eye /> View
            </Button>
          ) : null}
          {locked ? null : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Upload />}
              {busy ? "Uploading…" : doc?.status === "rejected" ? "Re-upload" : doc?.url ? "Replace" : "Upload"}
            </Button>
          )}
          {doc?.url && !locked ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={onDelete}
              className="text-ds-e700 hover:bg-ds-e100 hover:text-ds-e700 owner:text-ds-e700 owner:hover:bg-ds-e100 owner:hover:text-ds-e700"
            >
              <Trash2 /> Remove
            </Button>
          ) : null}
        </div>
      </div>

      {doc?.status === "rejected" ? (
        <div className="mt-2 rounded-xl bg-ds-e100 px-3 py-2 text-xs text-ds-e700 sm:ml-[54px]">
          {doc.rejectionReason ? (
            <p>
              <span className="font-semibold">Rejected: </span>
              {doc.rejectionReason}
            </p>
          ) : (
            <p className="font-semibold">This document was rejected during review.</p>
          )}
          <p className="mt-0.5">Upload a corrected copy with Re-upload. It goes straight back into review.</p>
        </div>
      ) : null}
      {doc?.status === "pending" && doc.previousRejection ? (
        <p className="mt-2 text-xs text-ds-text3 sm:pl-[54px]">
          Re-uploaded after a rejection. Under review again.
        </p>
      ) : null}
      {error ? <p className="mt-2 text-xs text-ds-e700 sm:pl-[54px]">{error}</p> : null}
    </div>
  );
}

export default function ComplianceDocuments({ restaurantId, className }) {
  const { data: documents = [], isLoading, isError } = useDocuments(restaurantId);
  const uploadMutation = useUploadDocument(restaurantId);
  const deleteMutation = useDeleteDocument(restaurantId);

  // Which document type a request is in flight for, so only that row shows a spinner.
  const [busyType, setBusyType] = useState(null);
  // Per-row error keyed by document type — a size/type rejection belongs next to the row
  // that caused it, not in a banner at the top of the card.
  const [errors, setErrors] = useState({});
  // Only the document *type* is held: verifying or replacing refetches the list, and a
  // snapshotted copy would keep the viewer pointed at the previous file.
  const [viewingType, setViewingType] = useState(null);
  // The document waiting on the "remove" confirm: { type, docId, label }.
  const [removing, setRemoving] = useState(null);

  // "Re-upload documents" on the locked screen links to /store-settings#compliance-documents;
  // the page renders after navigation, so scroll once the list is in.
  useEffect(() => {
    if (isLoading || window.location.hash !== "#compliance-documents") return;
    document.getElementById("compliance-documents")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isLoading]);

  const byType = Object.fromEntries(documents.map((d) => [d.type, d]));
  const viewedDoc = viewingType ? byType[viewingType] : null;
  const viewedDefinition = viewingType
    ? COMPLIANCE_TYPES.find((d) => d.type === viewingType)
    : null;

  // Stable across renders so the viewer doesn't refetch the file on every keystroke
  // elsewhere on the page — it reloads only when the document being viewed changes.
  const viewedDocId = viewedDoc?._id;
  const fetchViewedFile = useCallback(
    () => ownerApi.getDocumentFile(restaurantId, viewedDocId),
    [restaurantId, viewedDocId],
  );

  const uploadedCount = COMPLIANCE_TYPES.filter(({ type }) => byType[type]?.url).length;
  const rejected = COMPLIANCE_TYPES.filter(({ type }) => byType[type]?.status === "rejected");
  const verifiedCount = COMPLIANCE_TYPES.filter(
    ({ type }) => byType[type]?.status === "verified",
  ).length;

  const setError = (type, message) =>
    setErrors((prev) => ({ ...prev, [type]: message || undefined }));

  const handleUpload = async (type, file) => {
    // Checked here as well as on the server so an oversized or wrong-typed pick fails
    // instantly instead of after a full upload.
    if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) {
      setError(type, "Upload a JPG, PNG, WebP or PDF file.");
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setError(type, `That file is ${formatBytes(file.size)}. The limit is 5 MB.`);
      return;
    }
    setError(type, null);
    setBusyType(type);
    try {
      await uploadMutation.mutateAsync({ type, file });
    } catch (err) {
      setError(type, errorMessage(err, "Upload failed. Please try again."));
    } finally {
      setBusyType(null);
    }
  };

  const handleDelete = async (type, docId) => {
    setError(type, null);
    setBusyType(type);
    try {
      await deleteMutation.mutateAsync(docId);
    } catch (err) {
      setError(type, errorMessage(err, "Could not remove that document."));
    } finally {
      setBusyType(null);
      setRemoving(null);
    }
  };

  return (
    <Card id="compliance-documents" className={cn("flex scroll-mt-6 flex-col gap-5 p-6", className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text">
            Compliance documents
          </h2>
          <p className="mt-1 text-sm text-ds-text3">
            Upload a scan or photo of each document. Our team reviews them and marks each
            one verified — this is what your approval is decided on.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-ds-text2">
          <b className="font-semibold text-ds-text">
            {uploadedCount}/{COMPLIANCE_TYPES.length}
          </b>
          uploaded
          {uploadedCount > 0 ? <Badge variant="ok">{verifiedCount} verified</Badge> : null}
        </span>
      </div>
      {rejected.length > 0 ? (
        <div role="alert" className="rounded-2xl border border-ds-e100 bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
          <span className="font-semibold">
            {rejected.length === 1 ? "1 document was" : `${rejected.length} documents were`} rejected:
          </span>{" "}
          {rejected.map((d) => d.label).join(", ")}. See the reason under each one and re-upload a corrected copy.
        </div>
      ) : null}
      <div>
        {isLoading ? (
          <p className="text-sm text-ds-text2">Loading documents…</p>
        ) : isError ? (
          <p className="text-sm text-ds-e700">
            Could not load your documents. Refresh the page to try again.
          </p>
        ) : (
          <div>
            {COMPLIANCE_TYPES.map((definition) => {
              const doc = byType[definition.type];
              return (
                <DocumentRow
                  key={definition.type}
                  definition={definition}
                  doc={doc}
                  busy={busyType === definition.type}
                  error={errors[definition.type]}
                  onUpload={(file) => handleUpload(definition.type, file)}
                  onDelete={() =>
                    setRemoving({ type: definition.type, docId: doc?._id, label: definition.label })
                  }
                  onView={() => setViewingType(definition.type)}
                />
              );
            })}
          </div>
        )}
        <p className="mt-3 text-xs leading-[1.4] text-ds-text3">
          JPG, PNG, WebP or PDF · up to 5 MB each. Uploading again replaces the previous
          file and sends it back for review. A verified document can only be changed by
          platform support.
        </p>
      </div>

      <ConfirmDialog
        open={!!removing}
        tone="danger"
        title={`Remove ${removing?.label ?? "this document"}?`}
        description="The uploaded file is deleted and taken out of review. You'll need to upload it again before it can be verified — this can't be undone."
        confirmLabel="Remove document"
        pendingLabel="Removing…"
        pending={deleteMutation.isPending}
        onConfirm={() => handleDelete(removing.type, removing.docId)}
        onCancel={() => setRemoving(null)}
      />

      <DocumentViewer
        open={!!viewedDoc}
        title={viewedDefinition?.label}
        doc={viewedDoc}
        fetchFile={fetchViewedFile}
        onClose={() => setViewingType(null)}
      />
    </Card>
  );
}
