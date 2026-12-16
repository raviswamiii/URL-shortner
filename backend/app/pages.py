import html

from fastapi.responses import HTMLResponse

from app.config import settings


def short_link_status_page(title: str, message: str, status_code: int) -> HTMLResponse:
    """Small self-contained HTML page shown to visitors when a short link can't redirect.

    Used for unknown (404), expired (410) and deleted (410) links. Styles are inline because the
    API's Content-Security-Policy only allows inline styles.
    """
    # Text content only needs <, > and & escaped; the href attribute below escapes quotes too.
    safe_title = html.escape(title, quote=False)
    safe_message = html.escape(message, quote=False)
    home_url = html.escape(settings.normalized_frontend_url, quote=True)
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>{safe_title} | SHRTO9</title>
<style>
  /* Colors mirror the frontend light/dark theme tokens in frontend/src/app/globals.css. */
  :root {{ --bg: #f5f2ec; --surface: #fffdf9; --line: #1f1d26; --fg: #1f1d26; --muted: #5c5869;
    --accent: #c4de6f; --accent-fg: #1f1d26; color-scheme: light dark; }}
  @media (prefers-color-scheme: dark) {{
    :root {{ --bg: #16141b; --surface: #1f1c26; --line: #c9c2da; --fg: #efebf6; --muted: #a29db1;
      --accent: #b8d36a; --accent-fg: #16141b; }}
  }}
  body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: var(--bg); color: var(--fg); }}
  main {{ max-width: 32rem; padding: 32px; border: 2px solid var(--line); border-radius: 20px;
    background: var(--surface); box-shadow: 6px 6px 0 var(--line); }}
  h1 {{ margin: 0 0 12px; font-size: 1.75rem; line-height: 1.2; }}
  p {{ margin: 0 0 24px; line-height: 1.6; color: var(--muted); }}
  a {{ display: inline-block; padding: 12px 20px; border: 2px solid var(--line);
    border-radius: 999px; background: var(--accent); color: var(--accent-fg);
    font-weight: 700; text-decoration: none; }}
  a:focus-visible {{ outline: 3px solid var(--fg); outline-offset: 3px; }}
</style>
</head>
<body>
<main>
  <h1>{safe_title}</h1>
  <p>{safe_message}</p>
  <a href="{home_url}">Go to SHRTO9</a>
</main>
</body>
</html>"""
    return HTMLResponse(content=page, status_code=status_code)
