import { Link } from "react-router-dom";
import { Button, Empty, ErrorState, Loading, Pager, Stars, StatusPill } from "../../components/ui";
import { api, query } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { AdminReview } from "../types";
import { PageHead, Pill, Segmented, useAction, useConfirm, useParams } from "../ui";

export default function Reviews() {
  useTitle("Reviews · Back office");
  const { get, set, page } = useParams();
  const status = get("status");
  const list = useApi<AdminReview[]>(`/admin/reviews${query({ status, page })}`);
  const pending = Number(list.meta?.pending) || 0;
  const { run, busy } = useAction();
  const { confirm, dialog } = useConfirm();

  async function moderate(review: AdminReview, next: AdminReview["status"]) {
    const result = await run(`mod-${review.id}`, () => api.patch<AdminReview>(`/admin/reviews/${review.id}`, { status: next }));
    if (result) list.reload();
  }

  async function remove(review: AdminReview) {
    const ok = await confirm({ title: "Delete this review?", body: `The review by ${review.user.name} is removed permanently. To hide it but keep a record, reject it instead.`, confirmLabel: "Delete review" });
    if (!ok) return;
    const result = await run(`del-${review.id}`, () => api.delete<null>(`/admin/reviews/${review.id}`));
    if (result) list.reload();
  }

  return (
    <>
      <PageHead title="Reviews" kicker="Sell">
        Only approved reviews are shown in the shop.
      </PageHead>
      <div className="adm-filters">
        <Segmented
          label="Status"
          value={status}
          onChange={(value) => set({ status: value })}
          options={[
            { value: "", label: "All" },
            { value: "pending", label: "Waiting", count: pending },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
          ]}
        />
      </div>

      {list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : !list.data ? (
        <Loading />
      ) : list.data.length === 0 ? (
        <div className="adm-empty">
          <Empty title="No reviews here">{status === "pending" ? "Nothing is waiting for moderation." : "Reviews from customers will appear here."}</Empty>
        </div>
      ) : (
        <ul className={`adm-reviews ${list.loading ? "is-busy" : ""}`}>
          {list.data.map((review) => (
            <li key={review.id} className="adm-card adm-review">
              <div className="adm-review__head">
                <Stars value={review.rating} />
                <StatusPill status={review.status} label={review.status === "pending" ? "Waiting" : review.status} />
                {review.is_verified && <Pill tone="good">Verified buyer</Pill>}
                <span className="adm-muted">{formatDate(review.created_at)}</span>
              </div>
              {review.title && <h2 className="adm-review__title">{review.title}</h2>}
              <p>{review.body || <span className="adm-muted">Rating only, no written review.</span>}</p>
              <p className="adm-muted">
                <Link to={`/admin/customers/${review.user.id}`} className="link">
                  {review.user.name}
                </Link>{" "}
                ({review.user.email}) on{" "}
                <Link to={`/admin/products/${review.product.id}`} className="link">
                  {review.product.name}
                </Link>
              </p>
              <div className="adm-actions">
                {review.status !== "approved" && (
                  <Button size="sm" loading={busy === `mod-${review.id}`} onClick={() => void moderate(review, "approved")}>
                    Approve
                  </Button>
                )}
                {review.status !== "rejected" && (
                  <Button size="sm" variant="ghost" disabled={busy === `mod-${review.id}`} onClick={() => void moderate(review, "rejected")}>
                    Reject
                  </Button>
                )}
                <button type="button" className="adm-linkbtn adm-linkbtn--danger" disabled={busy === `del-${review.id}`} onClick={() => void remove(review)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.meta && <Pager page={list.meta.page} pages={list.meta.pages} onChange={(next) => set({ page: next }, true)} />}
      {dialog}
    </>
  );
}
