"""Refresh the static book cards and first-page thumbnails after replacing PDFs.

Run python tools/refresh_textbooks.py with pypdf and Poppler's pdftoppm installed.
"""
from datetime import datetime
from pathlib import Path
from subprocess import run
from html import escape
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
books = [
    ("database-and-data-modeling", "Database & Data Modeling",
     "Design relational tables and dimensional models. See how keys, indexes, and transactions affect real queries."),
    ("sql-concepts", "SQL Concepts",
     "Trace joins, aggregates, and window functions through worked examples. Review query plans and interview questions."),
]


def card(slug, title, description):
    pdf = root / 'textbooks' / (slug + '.pdf')
    reader = PdfReader(pdf)
    online = {'sql-concepts': '/SQL-Concepts/', 'database-and-data-modeling': '/Database-Data-Modeling/'}[slug]
    date = reader.metadata.creation_date or datetime.fromtimestamp(pdf.stat().st_mtime)
    run(['pdftoppm', '-f', '1', '-l', '1', '-singlefile', '-scale-to', '630',
         '-png', str(pdf), str(pdf.with_suffix(''))], check=True)
    name = escape(title)
    stamp = date.date().isoformat()
    label = date.strftime('%b %d, %Y')
    url = 'textbooks/' + slug
    return f'''        <li class="company-card textbook">
          <img class="book-cover" src="{url}.png" width="446" height="630" alt="">
          <div class="card-body">
            <h2>{name}</h2>
            <p class="card-role">Chunhe (Ben) Zhang</p>
            <p class="card-summary">{escape(description)}</p>
            <p class="book-meta">PDF · {len(reader.pages)} pages · Updated <time datetime="{stamp}">{label}</time></p>
            <div class="book-actions">
              <a class="view-detail" href="{online}" aria-label="Read {name} online">Read Online</a>
              <a class="download-book" href="{url}.pdf" download="{slug}.pdf" aria-label="Download {name} PDF">Download <span aria-hidden="true">↓</span></a>
            </div>
          </div>
        </li>'''


if __name__ == '__main__':
    page = root / 'concept.html'
    html = page.read_text(encoding='utf-8')
    start = html.index('\n', html.index('<!-- Books are refreshed')) + 1
    end = html.index('      </ul>', start)
    cards = '\n\n'.join(card(*entry) for entry in books)
    page.write_text(html[:start] + cards + '\n' + html[end:], encoding='utf-8', newline='\n')
