# Edge Functions

| Function | Status | Purpose |
|---|---|---|
| `invite-user` | Implemented (Phase 2), **not yet deployed/tested against a live project** | Admin invites teacher / staff / student / admin accounts |
| `create-payment` | Phase 7 | Create a Razorpay order for a pending enrollment (price read from the database) |
| `verify-payment` | Phase 7 | Verify the checkout signature, then call `capture_payment()` |
| `payment-webhook` | Phase 7 | Verify the webhook signature, call `capture_payment()` / `mark_payment_failed()` |
| `approve-offline-payment` | Phase 7 | Thin wrapper over the `approve_offline_payment()` SQL function (already usable from the portal via RPC) |
| `submit-test` | Not needed | Examination grading is done by the `submit_attempt()` SQL function (server side) |

The payment functions are intentionally **not** stubbed: the database side (`prepare_online_payment`,
`attach_gateway_order`, `capture_payment`, `mark_payment_failed`) is implemented and tested, and the
Razorpay-facing code will be written in Phase 7 against real test-mode credentials.
