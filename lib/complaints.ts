import { supabaseServiceFetch } from "./admin-auth";
import type { ComplaintRecord } from "./complaint-types";

const COMPLAINT_FIELDS = "id,laporan,task";

function isComplaintRow(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;

  return (
    typeof record.id === "number" &&
    Number.isSafeInteger(record.id) &&
    record.id > 0 &&
    typeof record.laporan === "string" &&
    (typeof record.task === "boolean" || record.task === null)
  );
}

function toComplaintRecord(row: Record<string, unknown>): ComplaintRecord {
  return {
    id: row.id as number,
    laporan: row.laporan as string,
    task: row.task === true,
  };
}

export async function listComplaints(): Promise<ComplaintRecord[]> {
  const query = new URLSearchParams({
    select: COMPLAINT_FIELDS,
    order: "id.desc",
    limit: "1000",
  });
  const response = await supabaseServiceFetch(
    `pengaduan?${query.toString()}`
  );

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not load public.pengaduan (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every(isComplaintRow)) {
    throw new Error("Supabase returned invalid public.pengaduan data.");
  }

  return rows.map(toComplaintRecord);
}

export async function updateComplaintTask(
  id: number,
  task: boolean
): Promise<ComplaintRecord | null> {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    select: COMPLAINT_FIELDS,
  });
  const response = await supabaseServiceFetch(
    `pengaduan?${query.toString()}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ task }),
    }
  );

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not update public.pengaduan (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after updating pengaduan.");
  }
  if (rows.length === 0) return null;
  if (rows.length !== 1 || !isComplaintRow(rows[0])) {
    throw new Error("Supabase returned invalid data after updating pengaduan.");
  }

  return toComplaintRecord(rows[0]);
}

export async function deleteComplaint(id: number): Promise<boolean> {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    select: "id",
  });
  const response = await supabaseServiceFetch(
    `pengaduan?${query.toString()}`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    }
  );

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not delete public.pengaduan (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after deleting pengaduan.");
  }
  if (rows.length === 0) return false;

  const deletedRow = rows[0];
  if (
    rows.length !== 1 ||
    typeof deletedRow !== "object" ||
    deletedRow === null ||
    !("id" in deletedRow) ||
    deletedRow.id !== id
  ) {
    throw new Error("Supabase returned invalid data after deleting pengaduan.");
  }

  return true;
}
