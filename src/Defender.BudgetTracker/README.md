This service is for users who want to keep track of their budget.

## Tags

Position tags are normalized whenever a position is created or updated and whenever a review is published: values are trimmed, empty values dropped, duplicates removed case-insensitively (the first spelling wins), the currency code is added as a tag (never `Unknown`), and the list is sorted alphabetically ignoring case. When a position's currency changes, the tag of the previous currency code is removed. Review snapshots copy the position tags at creation time. Existing data is not migrated; it is normalized the next time it is saved.

## Regular Expenses

Regular Expenses is independent from balance positions, reviews, groups, and balance diagram settings. Authenticated users can manage expense definitions under `api/RegularExpense`, publish one monthly snapshot per normalized month under `api/RegularExpenseReview`, and store chart settings under `api/RegularExpenseDiagramSetup`.

Definitions use integer minor-unit amounts. `Regular` and `Subscription` amounts contribute their full monthly amount; `Annual` contributes `Amount / 12m` without premature rounding. Review snapshots retain definition metadata and captured exchange rates, so later definition edits do not rewrite history. A review template without an explicit month uses the current normalized month and fetches rates from the previous UTC calendar day; an explicit month fetches rates from that month's first day.

All Regular Expenses reads and mutations are scoped to authenticated `UserId`. Review months and setup end months normalize to calendar day 1. Names must be nonblank and at most 200 characters; amounts are non-negative, and unknown type/currency values are rejected.
