-- ─────────────────────────────────────────────────────────────
-- 061 — Tech packs out of Sampling.
--
-- Every payment for an invoice used to be filed to the ledger as
-- either `production` or `sampling`, with nothing in between. A tech
-- pack quote is neither: it is a deliverable the agency sells, and
-- filing it as sampling made the sampling side of a project's P&L
-- look better than it was, by exactly what the tech packs earned.
--
-- The code now writes `techpack`. This moves the rows already written.
--
-- Two keys have to be matched, because one invoice can be booked under
-- either. Stripe files its row under the checkout session; everything
-- else files under the invoice. Every description this app writes ends
-- with the invoice's own reference — INV- plus the first eight
-- characters of the id with its dashes removed — so that is the second
-- net. See lib/payment-label.ts.
--
-- Only incoming money is touched. A cost paid OUT to a freelancer for
-- drawing a tech pack is categorised by hand and is not ours to move.
--
-- costs.category is plain text with no constraint, so the new
-- categories themselves need no migration — only this reclassification
-- does.
--
-- SAFE TO RE-RUN. Run the SELECT first if you want to see what moves.
-- ─────────────────────────────────────────────────────────────

-- What this will change, before it changes it:
--
--   SELECT c.id, c.date_paid, c.amount, c.category, c.description
--   FROM public.costs c
--   JOIN public.sampling_invoices i
--     ON c.source_ref = 'invoice:' || i.id
--    OR c.description LIKE '%INV-' || substring(replace(i.id::text, '-', '') FROM 1 FOR 8) || '%'
--   WHERE i.invoice_kind = 'techpack'
--     AND c.direction = 'in'
--     AND c.category IS DISTINCT FROM 'techpack'
--   ORDER BY c.date_paid DESC;

UPDATE public.costs c
SET category = 'techpack'
FROM public.sampling_invoices i
WHERE i.invoice_kind = 'techpack'
  AND c.direction = 'in'
  AND c.category IS DISTINCT FROM 'techpack'
  AND (
    c.source_ref = 'invoice:' || i.id
    OR c.description LIKE '%INV-' || substring(replace(i.id::text, '-', '') FROM 1 FOR 8) || '%'
  );
