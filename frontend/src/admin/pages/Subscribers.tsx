import { Empty, ErrorState, Pager } from "../../components/ui";
import { query } from "../../lib/api";
import { formatDateTime, plural, titleCase } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { Subscriber } from "../types";
import { Card, DataTable, ExportLink, PageHead, useParams, type Column } from "../ui";

const columns: Column<Subscriber>[] = [
  { header: "Email", primary: true, cell: (row) => <a href={`mailto:${row.email}`} className="adm-strong">{row.email}</a> },
  { header: "Signed up via", cell: (row) => (row.source ? titleCase(row.source) : "—") },
  { header: "Subscribed", cell: (row) => formatDateTime(row.created_at) },
];

export default function Subscribers() {
  useTitle("Newsletter · Back office");
  const { set, page } = useParams();
  const list = useApi<Subscriber[]>(`/admin/subscribers${query({ page })}`);
  return (
    <>
      <PageHead title="Newsletter" kicker="Marketing" actions={<ExportLink href="/api/v1/admin/subscribers/export.csv">Export CSV</ExportLink>}>
        {list.meta ? `${plural(list.meta.total, "subscriber")}. Export the list to import it into your email tool.` : " "}
      </PageHead>
      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <Card flush>
          <DataTable caption="Newsletter subscribers" columns={columns} rows={list.data} rowKey={(row) => row.id} loading={list.loading} empty={<Empty title="No subscribers yet">Sign-ups from the storefront will be listed here.</Empty>} />
        </Card>
      )}
      {list.meta && <Pager page={list.meta.page} pages={list.meta.pages} onChange={(next) => set({ page: next }, true)} />}
    </>
  );
}
