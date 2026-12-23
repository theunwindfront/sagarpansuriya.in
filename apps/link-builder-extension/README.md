# Link Builder — Chrome Extension (In-Page Placement Finder)

Scans the **currently open webpage directly in Chrome** — zero CORS errors, zero anti-bot proxy blocks, works on any page you can open in your browser.

## Install in Chrome (30 seconds)
1. Open `chrome://extensions/` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder:
   `apps/link-builder-extension`

## How to Use
1. Open any blog post or article tab.
2. Click the **Link Builder** extension icon.
3. Enter **Anchor Text** and **Link To (Target URL)**, then click **Scan This Page →**.
4. The extension automatically:
   - Strictly skips the **first paragraph, quick summary, intro, TOC, FAQ, and conclusion**.
   - Highlights and scrolls to the **Top 3 best body paragraphs** directly on the live page.
   - Lets you switch between **Best #1 / #2 / #3**, **↻ Regenerate** natural wording (keeps original text & brand names untouched), **Preview on Page** / **Undo**, or **Copy HTML / MD**.
   - Detects HTML tables and renders a clean **Table View** preview with a placement note.
   - Includes an optional single-line **AI** toggle (`Off` by default).
