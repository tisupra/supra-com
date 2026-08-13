"use client";

export default function DateJumpForm({ date }: { date: string }) {
  return (
    <form method="GET" action="/entry">
      <input
        type="date"
        name="date"
        defaultValue={date}
        className="rounded-md border px-3 py-1.5 text-sm"
        style={{ borderColor: "var(--border)" }}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      />
    </form>
  );
}
