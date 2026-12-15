# Notes

## Page Changes

Whenever a page is added/removed/changed, edit `site-links.json` to reflect the change. Then, run

```bash
npm run generate
```

to read `site-links.json` and regenerate `sitemap.xml` (main-site URLs only) and the link list inside `404.html` (entries marked `show_in_404`) to match. Finally, commit and push the changes to deploy.

## Adding PDF Notes

To add a PDF to the Notes section of the homepage:

1. Put the PDF in `notes/`, using a short name without spaces (e.g. `notes/my_topic.pdf`).
2. From the repo root, run

    ```bash
    python3 generate_pdf_thumbs.py
    ```

    to render the top of the PDF's first page to `media/notes/my_topic.webp` (requires `pdftoppm` from poppler, and Pillow). Only new or changed PDFs are rendered; pass `--force` to regenerate every thumbnail.

3. In `index.html`, copy an existing card in the `#notes` section and update the PDF link, thumbnail path, title, alt text, and description. Use the simple card (the whole card is one `<a class="card-link">`) unless the card needs a second link inside it, like the journal link on the tetration card. In that case use the `card-stretch` version, since links can't be nested.
4. Add the PDF to `site-links.json` (`"domain": "main"`, `"show_in_404": false`) and run `npm run generate`, as in [Page Changes](#page-changes), so it is listed in `sitemap.xml`.
5. Commit the PDF, the new `.webp`, `index.html`, `site-links.json`, and `sitemap.xml` together, then push to deploy.

PDFs in `notes/` already get the `noai` headers from `netlify.toml`.

## Offline Support

`sw.js` is a network-first service worker: online visitors get the live site, and the cache is only used when offline or when the network takes more than 3 seconds to respond (`NETWORK_TIMEOUT`). On install it fetches the deployed homepage and precaches the small assets it references (CSS, JS, fonts, icons, including Cloudflare's Rocket Loader script), reading the real deployed URLs from the HTML, so the hashed `/static/` filenames from the deploy pipeline need no manual updates. Images and PDFs are cached as they are viewed, and cached `/static/` files the homepage no longer references are pruned automatically. Nothing needs editing or bumping on deploy.
