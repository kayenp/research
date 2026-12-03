# Claude artifacts

This note records the facts about the claude.ai artifact of the composer page. Each fact has the label
"confirmed" or "unverified". A confirmed fact has the date and the source of its check.

## Artifacts
- **New artifact (confirmed 2026-12-02):** `9da1698a-f072-4413-ab3b-db4dd166dfa2`, address
  `https://claude.ai/artifact/LTxtGezVzQFHubqZM46HgM`. It holds `fable-unknowns-prompt-guide.html` of `main`
  `b58df22`, published with `publish_files`. It is private to the owner.
- **Old artifact (confirmed 2026-12-02):** `f022592b-c2fc-4d92-9cbb-d5c1429e5664`. It is public, and it holds the
  page of 2026-11-28, before the composer. The owner will delete it.
- The new page ignores the old storage keys `fable-guide:<id>-<n>` (decision 0001). Thus the field values of a
  reader of the old artifact do not show in the new page.

## Facts
- **Downloads (confirmed 2026-12-02, warning of the server at the publish):** the viewer never lets a page
  download a file, also from a `blob:` or `data:` address. Thus Export does nothing in the artifact, but the page
  still says "Exported".
- **Downloads capability (unverified):** the same warning says that a page can declare the `downloads` capability
  with `declare_capabilities`, and then save with `window.claude.downloads.save(...)`. `describe_capabilities`
  gives the guidance. Nobody read it or tried it.
- **Theme (unverified, page rules of the server):** the viewer sets `data-theme="light"`, `data-theme="dark"` or no
  attribute on the root element. The page follows only `prefers-color-scheme`. Thus the page can show dark when
  claude.ai shows light.
- **Clipboard and file input (unverified, page rules of the server):** `navigator.clipboard.writeText` works from a
  click, and a file input works. Thus Copy and Import can work in the artifact. Nobody tried them in the viewer.
- **Storage (unverified, page rules of the server):** `localStorage` keeps data in one browser of one reader. It
  can be missing or throw. The page catches a throw.
