// Invoices: a tax invoice for everything this restaurant bought from Yulo — its platform-fee plan,
// QR stands, … (written by the Yulo super admin) — newest first, each downloadable as a PDF.
// Open before approval too: a QR stand can be bought while the restaurant is under review.

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronDown, Download, FileText } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { ownerApi } from "@/api/owner.api";
import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const rupees = (paise) =>
  `₹${((paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateTime = (value) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));

function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function Invoices() {
  const { restaurantId } = useOwnerAuth();
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["owner", restaurantId, "invoices", page],
    queryFn: () => ownerApi.listInvoices(restaurantId, { page, limit: 20 }).then((r) => r.data.data),
    enabled: Boolean(restaurantId),
    placeholderData: keepPreviousData,
    // An invoice Yulo wrote a moment ago must show: always ask again when the page opens.
    staleTime: 0,
    refetchOnMount: "always",
  });

  if (!restaurantId) {
    return (
      <DashboardLayout>
        <p className="text-muted-foreground">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  const data = query.data;
  return (
    <DashboardLayout>
      <div>
        <h1 className="text-2xl font-bold">Invoices</h1>
        <p className="text-sm text-muted-foreground">
          Tax invoices for everything you bought from Yulo, like your platform plan and QR stands.
        </p>
      </div>

      {query.isError ? (
        <div role="alert" className="rounded-xl border border-brand-maroon/20 bg-[#FCE9E4] p-4 text-sm text-brand-maroon">
          <p>Could not load your invoices: {query.error?.message}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {query.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}

      {data && data.invoices.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
            <FileText className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="font-semibold">No invoices yet</p>
            <p className="text-sm text-muted-foreground">When you buy a plan or a QR stand from Yulo, its invoice appears here.</p>
          </CardContent>
        </Card>
      ) : null}

      {data?.invoices.length ? (
        <>
          <ul className="space-y-3" aria-label="Invoices">
            {data.invoices.map((inv) => (
              <InvoiceRow key={inv._id} invoice={inv} restaurantId={restaurantId} />
            ))}
          </ul>
          {data.pages > 1 ? (
            <div className="flex items-center justify-between text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <span className="text-muted-foreground">
                Page {data.page} of {data.pages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
                Older
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </DashboardLayout>
  );
}

function InvoiceRow({ invoice: i, restaurantId }) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setDownloading(true);
    setError("");
    try {
      const { blob, filename } = await ownerApi.downloadInvoicePdf(restaurantId, i._id);
      saveFile(blob, filename ?? `invoice-${i.invoiceNumber.replace(/\//g, "-")}.pdf`);
    } catch (err) {
      setError(err?.message ?? "Could not download the invoice.");
    } finally {
      setDownloading(false);
    }
  }

  const cancelled = i.status === "cancelled";
  return (
    <li>
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-mono text-sm font-semibold">{i.invoiceNumber}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {i.lines.map((l) => l.name).join(", ")} · {dateTime(i.issuedAt)}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-3">
              {cancelled ? <Badge variant="danger">Cancelled</Badge> : i.payment?.status === "unpaid" ? <Badge variant="warn">Unpaid</Badge> : <Badge variant="ok">Paid</Badge>}
              <span className="text-base font-bold tabular-nums">{rupees(i.totalPaise)}</span>
              <Button size="sm" variant="outline" onClick={download} disabled={downloading} aria-label={`Download invoice ${i.invoiceNumber}`}>
                <Download aria-hidden="true" /> {downloading ? "…" : "PDF"}
              </Button>
            </div>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-sm text-brand-maroon">
              {error}
            </p>
          ) : null}
          {open ? (
            <div className="mt-4 space-y-3 border-t pt-4 text-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px]">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="pb-1 font-medium">Item</th>
                      <th className="pb-1 font-medium">HSN/SAC</th>
                      <th className="pb-1 text-right font-medium">Qty</th>
                      <th className="pb-1 text-right font-medium">Taxable</th>
                      <th className="pb-1 text-right font-medium">GST</th>
                      <th className="pb-1 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {i.lines.map((l, idx) => (
                      <tr key={idx} className="border-t align-top">
                        <td className="py-1.5">
                          {l.name}
                          {l.description ? <div className="text-xs text-muted-foreground">{l.description}</div> : null}
                        </td>
                        <td className="py-1.5">{l.hsnSac || "—"}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {l.quantity} {l.unit}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{rupees(l.taxablePaise)}</td>
                        <td className="py-1.5 text-right tabular-nums">{l.gstPercent}%</td>
                        <td className="py-1.5 text-right tabular-nums">{rupees(l.totalPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="ml-auto grid max-w-xs grid-cols-2 gap-y-0.5">
                <dt className="text-muted-foreground">Taxable amount</dt>
                <dd className="text-right tabular-nums">{rupees(i.taxablePaise)}</dd>
                {i.discountPaise ? (
                  <>
                    <dt className="text-muted-foreground">Discount (included)</dt>
                    <dd className="text-right tabular-nums">{rupees(i.discountPaise)}</dd>
                  </>
                ) : null}
                {i.intraState ? (
                  <>
                    <dt className="text-muted-foreground">CGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.cgstPaise)}</dd>
                    <dt className="text-muted-foreground">SGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.sgstPaise)}</dd>
                  </>
                ) : (
                  <>
                    <dt className="text-muted-foreground">IGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.igstPaise)}</dd>
                  </>
                )}
                <dt className="font-semibold">Total</dt>
                <dd className="text-right font-semibold tabular-nums">{rupees(i.totalPaise)}</dd>
              </dl>
              <p className="text-xs text-muted-foreground">
                Sold by {i.supplier.legalName}
                {i.supplier.gstin ? ` · GSTIN ${i.supplier.gstin}` : ""}
                {i.buyer.gstin ? ` · Your GSTIN ${i.buyer.gstin}` : ""}
                {i.payment?.reference ? ` · Payment ref. ${i.payment.reference}` : ""}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </li>
  );
}
