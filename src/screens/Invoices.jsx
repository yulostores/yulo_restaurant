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
        <p className="text-ds-text3">No restaurant is linked to this account yet.</p>
      </DashboardLayout>
    );
  }

  const data = query.data;
  return (
    <DashboardLayout subtitle="Tax invoices for everything you bought from Yulo, like your platform plan and QR stands.">

      {query.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
          <p className="flex-1">Could not load your invoices: {query.error?.message}</p>
          <Button size="sm" variant="secondary" onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      ) : null}
      {query.isLoading ? <p className="text-sm text-ds-text3">Loading…</p> : null}

      {data && data.invoices.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center owner:p-12">
            <span className="grid h-20 w-20 place-items-center rounded-[20px] bg-ds-p50 text-ds-p700 opacity-50" aria-hidden="true">
              <FileText className="h-9 w-9" />
            </span>
            <p className="text-base font-semibold">No invoices yet</p>
            <p className="text-sm text-ds-text3">When you buy a plan or a QR stand from Yulo, its invoice appears here.</p>
          </CardContent>
        </Card>
      ) : null}

      {data?.invoices.length ? (
        <>
          <ul className="flex flex-col gap-3" aria-label="Invoices">
            {data.invoices.map((inv) => (
              <InvoiceRow key={inv._id} invoice={inv} restaurantId={restaurantId} />
            ))}
          </ul>
          {data.pages > 1 ? (
            <div className="flex items-center justify-between text-sm text-ds-text2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <span className="text-[13px]">
                Page {data.page} of {data.pages}
              </span>
              <Button variant="secondary" size="sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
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
        <CardContent className="px-6 py-[18px] owner:px-6 owner:py-[18px]">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="group flex min-w-0 flex-1 items-center gap-4 text-left">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-ds-p50 text-ds-p700" aria-hidden="true">
                <FileText className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold">{i.invoiceNumber}</p>
                <p className="truncate text-[13px] text-ds-text3">
                  {i.lines.map((l) => l.name).join(", ")} · {dateTime(i.issuedAt)}
                </p>
              </div>
              <ChevronDown className={`h-5 w-5 shrink-0 text-ds-text3 transition-transform group-hover:text-ds-text ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div className="flex items-center gap-3">
              {cancelled ? <Badge variant="danger">Cancelled</Badge> : i.payment?.status === "unpaid" ? <Badge variant="warn">Unpaid</Badge> : <Badge variant="ok">Paid</Badge>}
              <span className="text-base font-semibold tabular-nums">{rupees(i.totalPaise)}</span>
              <Button size="sm" variant="outline" onClick={download} disabled={downloading} aria-label={`Download invoice ${i.invoiceNumber}`}>
                <Download aria-hidden="true" /> {downloading ? "…" : "PDF"}
              </Button>
            </div>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-sm text-ds-e700">
              {error}
            </p>
          ) : null}
          {open ? (
            <div className="mt-4 space-y-4 border-t border-ds-border pt-4 text-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px]">
                  <thead>
                    <tr className="text-left text-sm text-ds-text3">
                      <th className="h-11 rounded-l-[10px] bg-ds-n75 px-3 font-medium">Item</th>
                      <th className="h-11 bg-ds-n75 px-3 font-medium">HSN/SAC</th>
                      <th className="h-11 bg-ds-n75 px-3 text-right font-medium">Qty</th>
                      <th className="h-11 bg-ds-n75 px-3 text-right font-medium">Taxable</th>
                      <th className="h-11 bg-ds-n75 px-3 text-right font-medium">GST</th>
                      <th className="h-11 rounded-r-[10px] bg-ds-n75 px-3 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {i.lines.map((l, idx) => (
                      <tr key={idx} className="border-b border-ds-border-card align-top text-ds-text2 last:border-0">
                        <td className="px-3 py-3 font-medium text-ds-text">
                          {l.name}
                          {l.description ? <div className="text-xs font-normal text-ds-text3">{l.description}</div> : null}
                        </td>
                        <td className="px-3 py-3">{l.hsnSac || "—"}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {l.quantity} {l.unit}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{rupees(l.taxablePaise)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{l.gstPercent}%</td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-ds-text">{rupees(l.totalPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="ml-auto grid max-w-xs grid-cols-2 gap-y-1.5 text-[15px]">
                <dt className="text-ds-text2">Taxable amount</dt>
                <dd className="text-right tabular-nums">{rupees(i.taxablePaise)}</dd>
                {i.discountPaise ? (
                  <>
                    <dt className="text-ds-text2">Discount (included)</dt>
                    <dd className="text-right tabular-nums">{rupees(i.discountPaise)}</dd>
                  </>
                ) : null}
                {i.intraState ? (
                  <>
                    <dt className="text-ds-text2">CGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.cgstPaise)}</dd>
                    <dt className="text-ds-text2">SGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.sgstPaise)}</dd>
                  </>
                ) : (
                  <>
                    <dt className="text-ds-text2">IGST</dt>
                    <dd className="text-right tabular-nums">{rupees(i.igstPaise)}</dd>
                  </>
                )}
                <dt className="mt-1 border-t border-ds-border pt-3 font-semibold">Total</dt>
                <dd className="mt-1 border-t border-ds-border pt-3 text-right text-xl font-bold tabular-nums">{rupees(i.totalPaise)}</dd>
              </dl>
              <p className="text-xs text-ds-text3">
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
