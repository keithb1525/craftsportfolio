# Drupal-to-Vue migration: next release

Start with pillowoffaithcrafts.com, then migrate kbsolutions.dev. The target is Vue in Git, static build and assets in private S3 behind CloudFront, and Lambda for authenticated access to DynamoDB. Public page copy stays in Git for the first crafts release; the admin portal manages contact messages and form settings. No new EC2 or RDS for either replacement.

## Gate 1: Security and costs

- Treat the credentials identified in the legacy portfolio as exposed. Disable or replace the affected credentials promptly and block public delivery of credential-bearing configuration. If rotating a key rather than revoking immediately, identify its legitimate consumers first. Do not retrieve credential values from the public endpoint. Review account activity and billing for unexpected use. Keep portfolio demos disabled if needed rather than keep serving keys.
- Confirm current billing and free-tier eligibility for both the legacy and replacement stacks. Flag all new or increased charges before approval, including storage and requests, CDN, compute, logs, email, backups, and CI. Include monthly and one-time estimates, free limits, and the non-paid option. AWS budget emails are alerts, not caps.
- Keep old production DNS and EC2 unchanged while the preview is tested. Preserve a restorable Drupal database dump and uploaded media outside the expiring backup location before any retirement decision.

## Gate 2: Crafts preview

- The workflow ships on manual dispatch from main. Automatic deployment from main remains disabled during preview testing; enable it later only after approval.
- Start with the existing CloudFront preview URL. Automated checks verify that the homepage and admin route serve the newest Vue build, the main asset loads, and contact status returns the expected JSON. A failed check stops the workflow; it does not undo the deploy.
- With approved test users, check Cognito sign-in, contact submission persistence, admin inbox and setting changes. Test delivery to a verified recipient only after the SES plan and intended recipients are confirmed; the admin inbox must be usable independently of email delivery.
- Start with the Vue template and the admin workflow, using the fresh DynamoDB setup without importing Drupal data. Real copy and photos come last, before cutover. Record the exact old DNS settings and rollback steps before cutover.

## Gate 3: Cutover and sunset

- Approve the DNS switch separately and keep the legacy server available for rollback. Check the production domain, HTTPS, contact and admin flows again.
- After an agreed rollback window, verify the archive can be restored and the old host has no remaining dependencies. Approve legacy teardown separately, then confirm AWS billing no longer includes the retired resources that were meant to be removed.
- Repeat for kbsolutions.dev only after reviewing its demos, replacing any browser-visible AWS credentials with server-side access, and deciding which features can run without a permanent server.
