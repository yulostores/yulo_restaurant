// Add many dishes at once from an Excel sheet (yulo_backend services/menuImport.service.js).
// 1. Download the template. 2. Upload the filled sheet: the server checks every row and the
// screen previews it. 3. Add the dishes — only once every row is valid. Photos come after,
// from each dish on Menu Items.
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Download, FileSpreadsheet, ImagePlus, Upload } from "lucide-react";

import { useOwnerAuth } from "@/context/OwnerAuthContext";
import { ownerApi } from "@/api/owner.api";
import { categoryKeys, menuItemKeys } from "@/hooks/owner/useMenuItems";
import { errorMessage } from "@/lib/errors";
import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const h2 = "text-xl font-bold leading-[1.3] tracking-[-0.2px] text-ds-text";
const FOOD_TYPE = { veg: "Veg", non_veg: "Non-veg", egg: "Egg" };
const rupees = (n) => (n == null ? "—" : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);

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

function Step({ number, title, children }) {
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-ds-p50 text-sm font-bold text-ds-p700">{number}</span>
        <h2 className={h2}>{title}</h2>
      </div>
      {children}
    </Card>
  );
}

function PreviewTable({ rows }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ds-border-card">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-ds-n50 text-xs font-semibold uppercase tracking-wide text-ds-text3">
          <tr>
            <th className="px-4 py-3">Row</th>
            <th className="px-4 py-3">Dish</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3 text-right">Price</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.row} className={cn("border-t border-ds-border-card align-top", r.errors.length && "bg-ds-e100/40")}>
              <td className="px-4 py-3 tabular-nums text-ds-text3">{r.row}</td>
              <td className="px-4 py-3 font-semibold text-ds-text">{r.name || <span className="text-ds-text3">(no name)</span>}</td>
              <td className="px-4 py-3 text-ds-text2">
                {r.category || "—"}
                {r.newCategory && <Badge variant="info" className="ml-2">New</Badge>}
              </td>
              <td className="px-4 py-3 text-ds-text2">{FOOD_TYPE[r.foodType] ?? "—"}</td>
              <td className="px-4 py-3 text-right tabular-nums text-ds-text2">{rupees(r.sellingPrice)}</td>
              <td className="px-4 py-3">
                {r.errors.length === 0 ? (
                  <Badge variant="ok">Ready</Badge>
                ) : (
                  <ul className="space-y-0.5 text-ds-e700">
                    {r.errors.map((e) => <li key={e}>{e}</li>)}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function MenuImport() {
  const { restaurantId } = useOwnerAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileInput = useRef(null);

  const [file, setFile]           = useState(null);
  const [report, setReport]       = useState(null);
  const [error, setError]         = useState("");
  const [busy, setBusy]           = useState("");   // "template" | "checking" | "importing"
  const [done, setDone]           = useState(null);

  async function downloadTemplate() {
    setError("");
    setBusy("template");
    try {
      saveFile(await ownerApi.downloadMenuTemplate(restaurantId), "yulo-menu-template.xlsx");
    } catch (err) {
      setError(errorMessage(err, "Couldn't download the template. Please try again."));
    } finally {
      setBusy("");
    }
  }

  async function check(chosen) {
    setFile(chosen);
    setReport(null);
    setDone(null);
    setError("");
    if (!chosen) return;
    setBusy("checking");
    try {
      const data = await ownerApi.importMenuSheet(restaurantId, chosen, { dryRun: true });
      setReport(data.report);
    } catch (err) {
      setError(errorMessage(err, "Couldn't read that file. Please try again."));
    } finally {
      setBusy("");
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function addDishes() {
    setError("");
    setBusy("importing");
    try {
      const result = await ownerApi.importMenuSheet(restaurantId, file);
      setDone(result);
      setReport(null);
      setFile(null);
      qc.invalidateQueries({ queryKey: menuItemKeys.all(restaurantId) });
      qc.invalidateQueries({ queryKey: categoryKeys.all(restaurantId) });
    } catch (err) {
      // The sheet changed on the server's side of the check (e.g. a dish was added meanwhile).
      if (err?.details?.rows) setReport(err.details);
      setError(errorMessage(err, "Couldn't add the dishes. Please try again."));
    } finally {
      setBusy("");
    }
  }

  return (
    <DashboardLayout subtitle="Add many dishes at once from an Excel sheet, then add their photos.">
      <div className="flex flex-col gap-6">
        {done && (
          <Card className="flex flex-col gap-4 border-ds-s100 bg-ds-s100/40 p-6 sm:flex-row sm:items-center">
            <CheckCircle2 className="h-10 w-10 shrink-0 text-ds-s700" />
            <div className="flex-1">
              <p className={h2}>{done.added} dish{done.added === 1 ? "" : "es"} added to your menu</p>
              <p className="mt-1 text-sm text-ds-text2">
                {done.newCategories?.length ? `New categories: ${done.newCategories.join(", ")}. ` : ""}
                Now add their photos: open Menu Items, pick “No photo” and edit each dish.
              </p>
            </div>
            <Button onClick={() => navigate("/menu-items", { state: { status: "nophoto" } })}>
              <ImagePlus className="h-4 w-4" /> Add photos
            </Button>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Step number={1} title="Download the template">
            <p className="text-sm text-ds-text2">
              Fill one row per dish: name, category, Veg / Non-veg / Egg and price are required; half plate price,
              weights, packaging, prep time, description, ingredients and GST details are optional. The file’s
              “How to fill” sheet explains every column.
            </p>
            <div>
              <Button variant="outline" onClick={downloadTemplate} disabled={busy === "template"}>
                <Download className="h-4 w-4" /> {busy === "template" ? "Downloading…" : "Download Excel template"}
              </Button>
            </div>
          </Step>

          <Step number={2} title="Upload the filled sheet">
            <p className="text-sm text-ds-text2">
              We check every row first and show you the result. Nothing is added until every row is right.
              New categories in the sheet are created for you.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInput}
                id="menu-sheet"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                disabled={busy === "checking" || busy === "importing"}
                onChange={(e) => check(e.target.files?.[0] ?? null)}
              />
              <Button asChild disabled={busy === "checking" || busy === "importing"}>
                <label htmlFor="menu-sheet" className="cursor-pointer">
                  <Upload className="h-4 w-4" /> {busy === "checking" ? "Checking…" : file ? "Upload again" : "Choose Excel file"}
                </label>
              </Button>
              {file && (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-ds-text2">
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  <span className="truncate">{file.name}</span>
                </span>
              )}
            </div>
          </Step>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-2xl border border-ds-e100 bg-ds-e100 px-4 py-3 text-sm text-ds-e700">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        {report && (
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className={cn(h2, "flex-1")}>Check your dishes</h2>
              <Badge variant="ok">{report.ready} ready</Badge>
              {report.errorRows > 0 && <Badge variant="danger">{report.errorRows} to fix</Badge>}
            </div>
            {report.errorRows > 0 ? (
              <p className="text-sm text-ds-text2">
                Fix the rows marked in red in your Excel file, save it, and upload it again. Nothing has been added yet.
              </p>
            ) : (
              <p className="text-sm text-ds-text2">
                Every row is ready.
                {report.newCategories.length > 0 && ` These categories will be created: ${report.newCategories.join(", ")}.`}
              </p>
            )}
            <PreviewTable rows={report.rows} />
            {report.errorRows === 0 && (
              <div className="flex justify-end">
                <Button onClick={addDishes} disabled={busy === "importing"}>
                  {busy === "importing" ? "Adding…" : `Add ${report.ready} dish${report.ready === 1 ? "" : "es"}`}
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
