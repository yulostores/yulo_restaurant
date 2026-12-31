import { useState } from "react";
import { Check, CircleAlert, Download, Pencil, Plus, Printer, QrCode, Search, X } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { useTables, useCreateTable, useGenerateQR, useUpdateTable, useVoidQR } from "@/hooks/owner/useTables";
import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

async function downloadQr(code) {
  const filename = `qr-${code.label.replace(/\s+/g, "-").toLowerCase()}.png`;

  if (code.qrImageUrl.startsWith("data:")) {
    const a = document.createElement("a");
    a.href = code.qrImageUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  // Remote URL (Cloudinary etc.) — fetch as blob so browser saves instead of opening
  try {
    const res = await fetch(code.qrImageUrl);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(code.qrImageUrl, "_blank");
  }
}

function printQr(code) {
  const win = window.open("", "_blank", "width=480,height=560");
  if (!win) return;
  win.document.write(
    `<html><head><title>${code.label}</title><style>body{display:grid;place-items:center;height:100vh;margin:0;font-family:Inter,sans-serif;background:#FFF8F5}.card{text-align:center;padding:32px;border:1px solid #F5DFCE;border-radius:16px;background:#fff}img{display:block;margin:0 auto 16px}p{font-weight:700;font-size:18px;color:#23180E}</style></head><body>` +
    `<div class="card"><img src="${code.qrImageUrl}" width="240" height="240"/><p>${code.label}</p></div>` +
    `</body></html>`,
  );
  win.document.close();
  win.focus();
  win.print();
}

const h2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";

function QrAction({ icon: Icon, label, onClick, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-1 py-3 text-ds-text2 transition-colors hover:bg-ds-p50 hover:text-ds-p700",
        className,
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="text-xs font-semibold">{label}</span>
    </button>
  );
}

// The QR's name is its table's name. Renaming never changes the QR itself: the code carries the
// table's id, not its name, so printed stickers keep working.
function QrName({ code, onRename }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState(code.label);
  const [error, setError]     = useState("");
  const [saving, setSaving]   = useState(false);

  function start() {
    setValue(code.label);
    setError("");
    setEditing(true);
  }

  async function save(event) {
    event?.preventDefault();
    const name = value.trim();
    if (!name) { setError("Add a QR name"); return; }
    if (name === code.label) { setEditing(false); return; }
    setSaving(true);
    try {
      await onRename(name);
      setEditing(false);
    } catch (err) {
      const message = err?.response?.data?.message || err?.message || "";
      setError(/already exists/i.test(message) ? "Another QR already has this name" : message || "Couldn't rename this QR");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-base font-semibold text-ds-text">{code.label}</p>
        <button
          type="button"
          onClick={start}
          aria-label={`Rename ${code.label}`}
          title="Rename"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ds-text3 transition-colors hover:bg-ds-p50 hover:text-ds-p700"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-1.5">
      <Input
        autoFocus
        value={value}
        maxLength={30}
        aria-label="New QR name"
        disabled={saving}
        onChange={(e) => { setValue(e.target.value); setError(""); }}
        onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }}
        className="h-9 w-full px-3 text-sm owner:h-9 owner:px-3"
      />
      {error && <p role="alert" className="text-xs text-ds-e700">{error}</p>}
      <div className="flex justify-end gap-1">
        <button
          type="button"
          disabled={saving}
          onClick={() => setEditing(false)}
          aria-label="Cancel rename"
          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-ds-text2 transition-colors hover:bg-ds-n75 disabled:opacity-40"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          aria-label="Save name"
          className="rounded-lg bg-ds-p700 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function QrCard({ code, onDownload, onPrint, onRename }) {
  return (
    <Card className="overflow-hidden transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5">
      {/* QR image area */}
      <div className="relative flex items-center justify-center p-6">
        {code.qrImageUrl ? (
          <img src={code.qrImageUrl} alt={code.label} className="h-28 w-28 rounded-lg bg-white p-1" />
        ) : (
          <div className="grid h-28 w-28 place-items-center rounded-xl border-[1.5px] border-dashed border-ds-border bg-ds-n25 text-ds-text3">
            <QrCode className="h-8 w-8 opacity-40" />
          </div>
        )}
        {/* Status pill — top right */}
        <Badge variant={code.active ? "ok" : "danger"} className="absolute right-3 top-3">
          {code.active ? "Active" : "Void"}
        </Badge>
      </div>

      {/* Info row */}
      <div className="border-t border-ds-border-card px-4 py-3">
        <QrName code={code} onRename={onRename} />
        <p className="mt-0.5 text-sm text-ds-text3">Generated {formatDate(code.generatedAt)}</p>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 border-t border-ds-border-card">
        <QrAction icon={Download} label="Save" onClick={onDownload} />
        <QrAction icon={Printer} label="Print" onClick={onPrint} className="border-l border-ds-border-card" />
      </div>
    </Card>
  );
}

export default function QrManagement() {
  const { restaurantId } = useOwnerAuth();
  const { data: tables = [], isLoading } = useTables(restaurantId);
  const createTable = useCreateTable(restaurantId);
  const generateQR  = useGenerateQR(restaurantId);
  const updateTable = useUpdateTable(restaurantId);
  const voidQR      = useVoidQR(restaurantId);

  const [tableNumber, setTableNumber] = useState("");
  const [search, setSearch]           = useState("");
  const [generated, setGenerated]     = useState(null);

  const codes = tables.map((t) => ({
    id:          t._id,
    label:       String(t.identifier),
    qrImageUrl:  t.qrCode?.imageUrl ?? "",
    link:        t.qrCode?.url ?? "",
    active:      t.qrCode?.status === "active",
    generatedAt: t.qrCode?.generatedAt ?? t.updatedAt,
  }));

  const activeCodes = codes.filter((c) => c.active).length;

  async function generate(event) {
    event.preventDefault();
    if (!tableNumber.trim()) return;
    try {
      let table = tables.find((t) => String(t.identifier) === String(tableNumber.trim()));
      if (!table) {
        const res = await createTable.mutateAsync({ identifier: tableNumber.trim() });
        table = res.data?.data?.table;
      }
      if (!table?._id) return;

      const result = await generateQR.mutateAsync(table._id);
      const qr = result.data?.data?.qr;
      if (qr) {
        setGenerated({
          id:         table._id,
          label:      String(table.identifier),
          qrImageUrl: qr.imageUrl,
          link:       qr.url,
        });
        setTableNumber("");
      }
    } catch {
      // error shown via generateQR.isError
    }
  }

  const visible = codes.filter((c) =>
    c.label.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <DashboardLayout subtitle="Generate and manage ordering QR codes for each table.">

      {/* ── Stats ── */}
      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        <Card className="flex flex-col gap-1 p-5">
          <span className="text-sm text-ds-text2">Total Tables</span>
          <strong className="text-[32px] font-bold leading-[1.2] tracking-[-0.64px] tabular-nums text-ds-text">{codes.length}</strong>
        </Card>
        <Card className="flex flex-col gap-1 p-5">
          <span className="text-sm text-ds-text2">Active QRs</span>
          <strong className="text-[32px] font-bold leading-[1.2] tracking-[-0.64px] tabular-nums text-ds-s700">{activeCodes}</strong>
        </Card>
      </div>

      {generateQR.isError && (
        <div className="flex items-center gap-2 rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
          <CircleAlert className="h-4 w-4 shrink-0" />
          Failed to generate QR code. Please try again.
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_1fr]">

        {/* ── Left: Generate panel ── */}
        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700">
                <QrCode className="h-5 w-5" />
              </span>
              <h2 className={h2}>Generate QR Code</h2>
            </div>
            <form onSubmit={generate} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="qr-table-number" className="font-semibold">
                  QR Name
                </Label>
                <Input
                  id="qr-table-number"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="e.g. 14"
                  className="owner:h-12 owner:px-5 owner:text-base"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                disabled={generateQR.isPending || !tableNumber.trim()}
                className="w-full"
              >
                <Plus className="h-4 w-4" />
                {generateQR.isPending ? "Generating…" : "Generate QR Code"}
              </Button>
            </form>
          </Card>

          {/* Generated preview card */}
          {generated && (
            <Card className="flex flex-col gap-4 p-6">
              <Badge variant="ok" className="w-fit">
                <Check className="h-3.5 w-3.5" />
                QR Generated — {generated.label}
              </Badge>
              <div className="flex justify-center rounded-2xl border border-ds-border-card bg-white p-4">
                <img src={generated.qrImageUrl} alt={generated.label} className="h-40 w-40" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => downloadQr(generated)}>
                  <Download className="h-4 w-4" /> Save
                </Button>
                <Button variant="outline" onClick={() => printQr(generated)}>
                  <Printer className="h-4 w-4" /> Print
                </Button>
              </div>
            </Card>
          )}
        </div>

        {/* ── Right: QR grid ── */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={cn(h2, "flex flex-1 items-center gap-2")}>
              All Tables
              {visible.length > 0 && (
                <span className="rounded-full bg-ds-n75 px-2 py-0.5 text-sm font-semibold tabular-nums text-ds-text2">
                  {visible.length}
                </span>
              )}
            </h2>
            <div className="relative w-full sm:w-[240px]">
              <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-ds-n500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tables…"
                aria-label="Search tables"
                autoComplete="off"
                className="h-12 w-full rounded-full border border-ds-border bg-ds-n0 pl-[52px] pr-12 text-base text-ds-text outline-none transition-colors placeholder:text-ds-text3 hover:border-ds-p200 focus:border-2 focus:border-ds-p500 focus:pl-[51px] focus:pr-[47px]"
              />
              {search ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ds-text2 hover:bg-ds-n75 hover:text-ds-text"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-60 animate-pulse rounded-[20px] bg-ds-n75" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <Card className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <span className="mb-2 grid h-24 w-24 place-items-center rounded-3xl bg-ds-p50 text-ds-p700 opacity-50">
                <QrCode className="h-10 w-10" />
              </span>
              <p className={h2}>
                {search ? "No tables match your search" : "No QR codes yet"}
              </p>
              <p className="text-sm text-ds-text2">
                {search ? "Try a different table number" : "Generate your first QR code using the panel on the left"}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
              {visible.map((code) => (
                <QrCard
                  key={code.id}
                  code={code}
                  onDownload={() => downloadQr(code)}
                  onPrint={() => printQr(code)}
                  onRename={async (name) => {
                    await updateTable.mutateAsync({ tableId: code.id, body: { identifier: name } });
                    setGenerated((g) => (g && g.id === code.id ? { ...g, label: name } : g));
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
