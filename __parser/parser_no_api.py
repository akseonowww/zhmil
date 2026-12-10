import json
import os
import re
from datetime import datetime
import yt_dlp

# Собираем ссылку по частям, чтобы она не обрезалась при копировании
DOMAIN = "https://vkvideo" + ".ru"
CHANNEL_SLUG = "@karelian_balsam"
CHANNEL_URL = f"{DOMAIN}/{CHANNEL_SLUG}/all"

COOKIES_FILE = "cookies.txt"
JSON_OUTPUT = "karelian_balsam_timecodes.json"
HTML_OUTPUT = "karelian_balsam_timecodes.html"

TIMECODE_LINE_RE = re.compile(r"^(?:[-•*]\s*)?((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(.+)$")


def time_to_seconds(tc: str) -> int:
    parts = [int(p) for p in tc.split(":")]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return 0


def parse_timecodes(description: str) -> list[dict]:
    if not description:
        return []
    chapters = []
    for line in description.splitlines():
        match = TIMECODE_LINE_RE.match(line.strip())
        if match:
            tc_str, label = match.groups()
            chapters.append({
                "time": tc_str,
                "seconds": time_to_seconds(tc_str),
                "label": label.strip(),
            })
    return chapters


def format_upload_date(raw_date: str | None, timestamp: int | None) -> str:
    if timestamp:
        return datetime.fromtimestamp(timestamp).strftime("%d.%m.%Y")
    if raw_date and len(raw_date) == 8:
        return f"{raw_date[6:8]}.{raw_date[4:6]}.{raw_date[0:4]}"
    return ""


def scrape_channel(url: str) -> list[dict]:
    if not os.path.exists(COOKIES_FILE):
        raise FileNotFoundError(
            f"Файл '{COOKIES_FILE}' не найден! Экспортируйте куки с vkvideo.ru в эту папку."
        )

    ydl_opts = {
        "ignoreerrors": True,
        "skip_download": True,
        "sleep_interval": 0.4,
        "cookiefile": COOKIES_FILE,
        "http_headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "ru-RU,ru;q=0.9",
        },
    }

    matched_videos = []
    processed = 0

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        entries = info.get("entries", []) if info else []

        for entry in entries:
            processed += 1
            if not entry:
                continue

            desc = entry.get("description", "") or ""
            timecodes = parse_timecodes(desc)

            if timecodes:
                vid_id = entry.get("id", "")
                webpage_url = entry.get("webpage_url") or f"{DOMAIN}/video{vid_id}"
                matched_videos.append({
                    "id": vid_id,
                    "url": webpage_url,
                    "title": entry.get("title", ""),
                    "date_str": format_upload_date(entry.get("upload_date"), entry.get("timestamp")),
                    "duration": entry.get("duration", 0),
                    "timecodes": timecodes,
                    "description": desc,
                })

            if processed % 10 == 0:
                print(f"Проверено: {processed} | Найдено с таймкодами: {len(matched_videos)}")
                with open(JSON_OUTPUT, "w", encoding="utf-8") as f:
                    json.dump(matched_videos, f, ensure_ascii=False, indent=2)

    return matched_videos


def generate_html(videos: list[dict], filename: str) -> None:
    videos_json = json.dumps(videos, ensure_ascii=False)
    html_template = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Карельский бальзам — Таймкоды ({len(videos)} видео)</title>
  <style>
    :root {{
      --bg: #121214;
      --card: #1c1c21;
      --border: #2e2e36;
      --text: #e4e4e7;
      --muted: #9ca3af;
      --accent: #3b82f6;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      font-family: system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      margin: 0;
      padding: 24px;
      line-height: 1.5;
    }}
    .container {{ max-width: 960px; margin: 0 auto; }}
    .header {{
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      flex-wrap: wrap;
      gap: 10px;
    }}
    h1 {{ margin: 0; font-size: 1.4rem; }}
    .stats {{ color: var(--muted); font-size: 0.9rem; }}
    .search-input {{
      width: 100%;
      padding: 12px 14px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: 1rem;
      margin-bottom: 20px;
    }}
    .search-input:focus {{ outline: none; border-color: var(--accent); }}
    .video-list {{ display: flex; flex-direction: column; gap: 12px; }}
    .card {{
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 16px;
    }}
    .card-top {{
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }}
    .title {{
      color: #fff;
      font-weight: 600;
      text-decoration: none;
      font-size: 1.05rem;
    }}
    .title:hover {{ color: var(--accent); }}
    .meta {{ color: var(--muted); font-size: 0.85rem; white-space: nowrap; }}
    .tc-list {{
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
      font-size: 0.9rem;
    }}
    .tc-row {{ display: flex; gap: 10px; }}
    .tc-link {{
      color: var(--accent);
      font-family: monospace;
      text-decoration: none;
      min-width: 68px;
    }}
    .tc-link:hover {{ text-decoration: underline; }}
    mark {{ background: rgba(59, 130, 246, 0.35); color: #fff; border-radius: 2px; padding: 0 2px; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Карельский бальзам — Архив с таймкодами</h1>
      <div class="stats" id="stats">Всего видео: {len(videos)}</div>
    </div>
    <input type="text" class="search-input" id="search" placeholder="Поиск по названию видео или таймкоду (например: Оранжевый, Аукцион, Нифедов)...">
    <div class="video-list" id="list"></div>
  </div>

  <script>
    const VIDEOS = {videos_json};
    const listEl = document.getElementById('list');
    const searchEl = document.getElementById('search');
    const statsEl = document.getElementById('stats');

    function escapeHtml(s) {{
      return s.replace(/[&<>"']/g, m => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}}[m]));
    }}

    function highlight(text, query) {{
      const safe = escapeHtml(text);
      if (!query) return safe;
      const escapedQ = query.replace(/[.*+?^${{}}()|[\\]\\\\]/g, '\\\\$&');
      return safe.replace(new RegExp(`(${{escapedQ}})`, 'gi'), '<mark>$1</mark>');
    }}

    function render(items, query = '') {{
      statsEl.textContent = `Показано: ${{items.length}} из ${{VIDEOS.length}} видео`;
      const fragment = document.createDocumentFragment();

      for (const v of items.slice(0, 200)) {{
        const card = document.createElement('div');
        card.className = 'card';

        const tcHtml = v.timecodes.map(tc => `
          <div class="tc-row">
            <a class="tc-link" href="${{v.url}}?t=${{tc.seconds}}" target="_blank">${{tc.time}}</a>
            <span>${{highlight(tc.label, query)}}</span>
          </div>
        `).join('');

        card.innerHTML = `
          <div class="card-top">
            <a class="title" href="${{v.url}}" target="_blank">${{highlight(v.title, query)}}</a>
            <span class="meta">${{v.date_str}} • ${{v.timecodes.length}} гл.</span>
          </div>
          <div class="tc-list">${{tcHtml}}</div>
        `;
        fragment.appendChild(card);
      }}

      listEl.innerHTML = '';
      listEl.appendChild(fragment);
    }}

    searchEl.addEventListener('input', () => {{
      const q = searchEl.value.trim().toLowerCase();
      if (!q) {{
        render(VIDEOS);
        return;
      }}
      const filtered = VIDEOS.filter(v =>
        v.title.toLowerCase().includes(q) ||
        v.timecodes.some(tc => tc.label.toLowerCase().includes(q))
      );
      render(filtered, searchEl.value.trim());
    }});

    render(VIDEOS);
  </script>
</body>
</html>"""

    with open(filename, "w", encoding="utf-8") as f:
        f.write(html_template)


if __name__ == "__main__":
    print(f"Начинаю сбор видео с {CHANNEL_URL}...")
    videos = scrape_channel(CHANNEL_URL)

    with open(JSON_OUTPUT, "w", encoding="utf-8") as f:
        json.dump(videos, f, ensure_ascii=False, indent=2)

    generate_html(videos, HTML_OUTPUT)
    print(f"Готово! Найдено {len(videos)} видео. Созданы: {JSON_OUTPUT} и {HTML_OUTPUT}")
