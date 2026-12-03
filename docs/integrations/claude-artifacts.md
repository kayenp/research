# Claude artifacts

This note records the facts about the claude.ai artifact of the composer page. Each fact has the label
"confirmed" or "unverified". A confirmed fact has the date and the source of its check.

## Artifacts
- **New artifact (confirmed 2026-12-02):** `9da1698a-f072-4413-ab3b-db4dd166dfa2`, address
  `https://claude.ai/artifact/LTxtGezVzQFHubqZM46HgM`. It is public. The first publish of 2026-12-02 held the page
  of `main` `b58df22`, and the artifact was private to the owner then. Later on 2026-12-02, the owner made it
  public.
- **Publish of the Export and theme fix (confirmed 2026-12-02):** `declare_capabilities` with `{downloads: true}`
  gave version `1796264531-aede` and runtime contract 0.2.100. Then `publish_files` gave version `1796264541-76f7`.
  `list_files` gave the same sha256 as the local page of the fix commit.
- **Old artifact (confirmed 2026-12-02):** `f022592b-c2fc-4d92-9cbb-d5c1429e5664`. It held the page of 2026-11-28,
  before the composer. Later on 2026-12-02, `get_artifact` gave "not found" for it, and `list_artifacts` did not
  show it.
- The new page ignores the old storage keys `fable-guide:<id>-<n>` (decision 0001). Thus the field values of a
  reader of the old artifact do not show in the new page.

## Facts
- **Downloads (confirmed 2026-12-02, warning of the server at the publish):** the viewer never lets a page
  download a file, also from a `blob:` or `data:` address. Thus the page saves through the downloads capability
  in the viewer, and through a `blob:` link outside it.
- **Downloads capability (read 2026-12-02 in `describe_capabilities`, runtime contract 0.2.100; not tried live):**
  - The page declares `{downloads: true}` with `declare_capabilities`. For a page that exists, the declaration comes
    first, and the publish of the code that uses it comes second.
  - The page gets the namespace with `await claude.use("downloads")`. `window.claude` holds only `use`. The page must
    not read `window.claude.downloads`. The warning of the server at the publish gave that old name.
  - `use()` never resolves during the first run of the page script. It resolves `null` if the view cannot save, and
    after 10 s if no viewer answers. With `null`, the page must hide its save control.
  - `save({filename, data})` shows the reader a confirmation with the final file name and size. The reader can
    refuse. In some browsers, one small file of a common type that the page saves in a click handler can skip the
    confirmation.
  - `.json` is on the list of permitted extensions. A string `data` is encoded as UTF-8.
  - `save` resolves `{status: "saved"}`, or it rejects with a `code`. The page must not retry `declined`. The page
    can retry `rate_limited` after a wait. `host_unavailable`, `unavailable` and an unknown code mean that saves do
    not work in this view.
- **Theme (unverified, page rules of the server):** the viewer sets `data-theme="light"`, `data-theme="dark"` or no
  attribute on the root element. The page follows the attribute when it is set, and `prefers-color-scheme` when it
  is not set.
- **Clipboard and file input (unverified, page rules of the server):** `navigator.clipboard.writeText` works from a
  click, and a file input works. Thus Copy and Import can work in the artifact. Nobody tried them in the viewer.
- **Storage (unverified, page rules of the server):** `localStorage` keeps data in one browser of one reader. It
  can be missing or throw. The page catches a throw.
