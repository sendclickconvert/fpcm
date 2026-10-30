---
name: Hybrid page URL compatibility
description: Why slash compatibility must be verified against the Express production server after SSR conversions.
---

Preserve both slash and non-slash URLs for public pages, including pages converted from prerendered output to request rendering.

**Why:** Express static serving accepted trailing slashes while Astro's strict non-slash routing rejected them for SSR pages. This made an SSR conversion break existing Events links even though the page worked at its non-slash URL. A development preview check alone did not establish production compatibility.

**How to apply:** Verify the built application through its actual production server for both URL forms, including main-nav and sitemap routes. Preserve query strings and check for redirect loops. Do not restore strict slash routing without equivalent compatibility handling.
