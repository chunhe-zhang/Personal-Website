"""Refresh links and original cover art for the two online books."""
from pathlib import Path
from html import escape

root = Path(__file__).resolve().parents[1]
books = [
    ("modeling", "Database & Data Modeling", "/Database-Data-Modeling/"),
    ("sql", "SQL Concepts", "/SQL-Concepts/"),
]


def card(slug, title, online):
    name = escape(title)
    return f'''        <li class="company-card textbook">
          <img class="shelf-cover" src="assets/{slug}-cover.svg" width="360" height="216" alt="">
          <div class="card-body">
            <h2 data-copy-id="concept.{slug}.title">{name}</h2>
            <a class="view-detail" href="{online}" aria-label="Read {name}">Read</a>
          </div>
        </li>'''


if __name__ == '__main__':
    page = root / 'concept.html'
    html = page.read_text(encoding='utf-8')
    start = html.index('\n', html.index('<!-- Books are refreshed')) + 1
    end = html.index('      </ul>', start)
    cards = '\n\n'.join(card(*entry) for entry in books)
    page.write_text(html[:start] + cards + '\n' + html[end:], encoding='utf-8', newline='\n')
