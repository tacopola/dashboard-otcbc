import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// The day after, as YYYY-MM-DD (a renewal must be issued after the current one)
function dayAfter(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Renewing a certificate: the new issue date and, optionally, the new file.
// The server adds it as a new record and keeps the old one as history
export function RenewCertificateForm({
  issuedAfter,
  disabled,
  onRenew,
  onCancel,
}: {
  issuedAfter: string;
  disabled?: boolean;
  onRenew: (data: FormData) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [issueDate, setIssueDate] = useState("");
  const [file, setFile] = useState<File | null>(null);

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData();
        data.set("issueDate", issueDate);
        if (file) data.set("file", file);
        onRenew(data);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-date`}>New issue date</Label>
        <Input
          id={`${id}-date`}
          type="date"
          required
          min={dayAfter(issuedAfter)}
          value={issueDate}
          onChange={(e) => setIssueDate(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-file`}>New certificate file</Label>
        <Input
          id={`${id}-file`}
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <Button type="submit" size="sm" disabled={disabled}>
        Renew
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
