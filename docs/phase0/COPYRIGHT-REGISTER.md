# Copyright register (Phase 0 deliverable)

Not legal advice. This is a triage built from OCR of the 113 booklet page images plus a visual review of every page and an audit of the code and assets. **No permission records exist in the repo, so every "permission on file" entry reads "None recorded".** The booklet was not removed or altered.

Rule used: an author is treated as a public-domain candidate only if I could place the death before 1956 (life + 70 years under Israeli law; Rav Kook, Herzl, Weizmann, Mark Twain, Hatikvah's lyricist, Rashi/Rambam, scripture). Everything else is treated as protected until shown otherwise. Translations, modern punctuated editions and photographs have their own rights.

## 1. Booklet (113 pages) — `copyright-register-booklet.csv`
The booklet is an anthology edited by ליאור ציקוטאי (named on the cover). Most pages reproduce other authors' articles, speeches, news items and images.

| Result | Pages |
|---|---|
| High risk (third-party image/graphic, or a long excerpt by a named non-public-domain author) | 50 |
| Medium (short excerpt, video/audio link, or running text with no author named) | 32 |
| Low (scripture/classical text, study questions, blank) | 31 |
| Pages with third-party images or graphics (photos, news clippings, infographics, portraits, ads, scans) | 16 |
| Pages with links | 9 (8 YouTube, 2 Spotify; links only, no copies) |

Named sources seen in the page text include (non-exhaustive): Rav Ovadia Yosef, Rav Lichtenstein, Rav Sacks, Rav Ben Nun, Rav Sadan, Rav Sharlo, Rav Benny Lau, Rav Aviner, Rav Chaim Navon, Rav Amital, Rav Melamed, Rav Zamir Cohen, Menachem Kalmanson (Israel Prize speech), Uri Orbach, and several newspapers and weekly publications. Treat the OCR names as leads to verify, not as findings: OCR errors exist and a name can be mentioned rather than quoted.

Columns: page, section, title (OCR), names found, media observed, links, content type, copyright status (guess), permission on file, risk, proposed path, confidence. Author and original source for each page must be confirmed with the editor; the page images do not print sources.

## 2. Everything else — `copyright-register-other.csv`
19 items: own code, npm dependencies (all permissive licences), 4 fonts (SIL OFL), 10 banners + 4 cover/back/olive/map illustrations (provenance unrecorded; style suggests AI-generated), school logo (trademark), stock tile photo (no credit recorded), station texts, Tanakh quotations, legal pages, and links to external recordings. No third-party audio or video files are stored.

## 3. Proposed paths, in order of preference
1. **Permission:** written permission from author/publisher for each High page (I can draft the Hebrew letters and a tracking sheet).
2. **Link card:** replace the reproduced text with a card (title, author, publication, short quote of a few lines, link).
3. **Original content:** commission or write a short original summary and keep the source as a reference.
4. **Public-domain / own images:** replace clippings and portraits with own photos, public-domain or Creative-Commons material (record licence and credit).
5. **Editor's own text:** get a written licence/assignment from the editor and any co-authors to this project.

## 4. Open questions only the editor/school can answer
- Was the booklet produced for the school, and who owns it? Is there any licence the school or Amit network holds for educational copying?
- Source list for each article, speech and image.
- Who made the illustrations and with what tool?
- Is the school logo cleared for use in an externally hosted product?
