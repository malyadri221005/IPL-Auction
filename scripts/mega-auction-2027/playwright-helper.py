"""Reusable Playwright DOM renderer for official www.iplt20.com public pages.

Strictly navigates ONLY to allowed HTML pages (never hits disallowed /api/
endpoints directly). Outputs structured JSON to stdout for TypeScript scrapers.
"""

from __future__ import annotations

import json
import sys
import time
from typing import Any, Dict, List

from playwright.sync_api import sync_playwright

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def assert_allowed_url(url: str) -> None:
    if not url.startswith("https://www.iplt20.com/"):
        raise ValueError(f"Refusing non-official URL: {url}")
    for disallowed in ("/api/", "/admin/", "/e2e/", "/webview/"):
        if f"iplt20.com{disallowed}" in url:
            raise ValueError(f"Refusing robots.txt disallowed path: {url}")


def goto_with_retries(page, url: str, wait_selector: str | None = None, retries: int = 3) -> None:
    assert_allowed_url(url)
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            resp = page.goto(url, wait_until="networkidle", timeout=40000)
            status = resp.status if resp else 0
            if status >= 400:
                raise RuntimeError(f"HTTP {status} for {url}")
            if wait_selector:
                page.wait_for_selector(wait_selector, timeout=20000)
            page.wait_for_timeout(1200)
            return
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(2.0 * attempt)
    raise RuntimeError(f"Failed to load {url} after {retries} attempts: {last_err}")


def extract_auction_team_table(page) -> Dict[str, Any]:
    return page.evaluate(
        """() => {
            const table = document.querySelector('table');
            if (!table) return { headers: [], rows: [] };
            const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
            const rows = Array.from(table.querySelectorAll('tbody tr')).map((tr, idx) => {
                const tds = Array.from(tr.querySelectorAll('td'));
                const playerTd = tds[1];
                const link = playerTd ? playerTd.querySelector('a[href*="/players/"]') : null;
                const nameEl = link || (playerTd ? playerTd.querySelector('.truncate') : null) || playerTd;
                const mobileMeta = playerTd ? (playerTd.querySelector('.tablet\\\\:hidden')?.innerText || '') : '';
                const cappedCell = tds[4];
                const hasCappedAria = Boolean(cappedCell && cappedCell.querySelector('[aria-label="Capped"]'));
                const mobileUncapped = /\\buncapped\\b/i.test(mobileMeta);
                const mobileCapped = /\\bcapped\\b/i.test(mobileMeta) && !mobileUncapped;
                return {
                    rowIndex: idx + 1,
                    rank: tds[0]?.innerText?.trim() || null,
                    playerName: nameEl?.innerText?.trim() || '',
                    profilePath: link?.getAttribute('href') || null,
                    status: tds[2]?.innerText?.trim() || null,
                    role: tds[3]?.innerText?.trim() || null,
                    isCapped: hasCappedAria || mobileCapped ? true : (mobileUncapped ? false : false),
                    cappedLabelPresent: hasCappedAria,
                    priceDisplay: tds[5]?.innerText?.trim() || null,
                };
            });
            return { headers, rows };
        }"""
    )


def extract_auction_sold_table(page) -> Dict[str, Any]:
    return page.evaluate(
        """() => {
            const table = document.querySelector('table');
            if (!table) return { headers: [], rows: [] };
            const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
            const rows = Array.from(table.querySelectorAll('tbody tr')).map((tr, idx) => {
                const tds = Array.from(tr.querySelectorAll('td'));
                const playerTd = tds[1];
                const link = playerTd ? playerTd.querySelector('a[href*="/players/"]') : null;
                const nameEl = link || (playerTd ? playerTd.querySelector('.truncate') : null) || playerTd;
                const cappedCell = tds[4];
                const hasCappedAria = Boolean(cappedCell && cappedCell.querySelector('[aria-label="Capped"]'));
                return {
                    rowIndex: idx + 1,
                    rank: tds[0]?.innerText?.trim() || null,
                    playerName: nameEl?.innerText?.trim() || '',
                    profilePath: link?.getAttribute('href') || null,
                    teamCode: tds[2]?.innerText?.trim() || null,
                    role: tds[3]?.innerText?.trim() || null,
                    isCapped: hasCappedAria,
                    basePriceDisplay: tds[5]?.innerText?.trim() || null,
                    winningBidDisplay: tds[6]?.innerText?.trim() || null,
                };
            });
            return { headers, rows };
        }"""
    )


def extract_auction_unsold_table(page) -> Dict[str, Any]:
    return page.evaluate(
        """() => {
            const table = document.querySelector('table');
            if (!table) return { headers: [], rows: [] };
            const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.innerText.trim());
            const rows = Array.from(table.querySelectorAll('tbody tr')).map((tr, idx) => {
                const tds = Array.from(tr.querySelectorAll('td'));
                const playerTd = tds[1];
                const link = playerTd ? playerTd.querySelector('a[href*="/players/"]') : null;
                const nameEl = link || (playerTd ? playerTd.querySelector('.truncate') : null) || playerTd;
                const cappedCell = tds[3];
                const hasCappedAria = Boolean(cappedCell && cappedCell.querySelector('[aria-label="Capped"]'));
                return {
                    rowIndex: idx + 1,
                    rank: tds[0]?.innerText?.trim() || null,
                    playerName: nameEl?.innerText?.trim() || '',
                    profilePath: link?.getAttribute('href') || null,
                    role: tds[2]?.innerText?.trim() || null,
                    isCapped: hasCappedAria,
                    basePriceDisplay: tds[4]?.innerText?.trim() || null,
                };
            });
            return { headers, rows };
        }"""
    )


def extract_team_squad_cards(page) -> Dict[str, Any]:
    return page.evaluate(
        """() => {
            const cards = Array.from(document.querySelectorAll('[data-testid="squad-card"]')).map((card, idx) => {
                const link = card.tagName === 'A'
                    ? card
                    : (card.querySelector('a[href*="/players/"]') || card.closest('a[href*="/players/"]'));
                const nameEl = card.querySelector('[data-testid="squad-card-name"]');
                const jerseyEl = card.querySelector('[data-testid="squad-card-jersey-number"]');
                const intlEl = card.querySelector('[data-testid="squad-card-international-icon"]');
                const flagEl = card.querySelector('[data-testid="squad-card-flag-icon"]');
                const styleAttr = flagEl ? (flagEl.getAttribute('style') || '') : '';
                const bgMatch = styleAttr.match(/background-position\\s*:\\s*([^;]+)/i);
                return {
                    index: idx + 1,
                    name: nameEl?.innerText?.trim() || '',
                    jerseyNumber: jerseyEl?.innerText?.trim() || null,
                    isOverseas: Boolean(intlEl),
                    flagBgPosition: bgMatch ? bgMatch[1].trim() : null,
                    profilePath: link?.getAttribute('href') || null,
                };
            });
            return { count: cards.length, cards };
        }"""
    )


def extract_player_profile_meta(page) -> Dict[str, Any]:
    return page.evaluate(
        """() => {
            const text = document.body.innerText || '';
            const countryMatch = text.match(/Nationality\\s*\\n+\\s*([^\\n]+)/i)
                || text.match(/Country\\s*\\n+\\s*([^\\n]+)/i);
            // Also check structured JSON-LD or RSC scripts via DOM
            return {
                title: document.title,
                nationalityText: countryMatch ? countryMatch[1].trim() : null,
                bodySample: text.slice(0, 1200),
            };
        }"""
    )


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: playwright-helper.py <json-payload-file>")

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        req = json.load(f)

    jobs: List[Dict[str, Any]] = req.get("jobs", [])
    delay_ms: int = int(req.get("delayMs", 1200))
    results: List[Dict[str, Any]] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        ctx = browser.new_context(user_agent=USER_AGENT)
        page = ctx.new_page()

        for i, job in enumerate(jobs):
            url = job["url"]
            mode = job["mode"]
            key = job.get("key", url)
            try:
                wait_sel = {
                    "auction_team": "table tbody tr",
                    "auction_sold": "table tbody tr",
                    "auction_unsold": "table tbody tr",
                    "team_squad": '[data-testid="squad-card"]',
                    "player_profile": "body",
                }.get(mode)
                goto_with_retries(page, url, wait_selector=wait_sel, retries=3)
                if mode == "auction_team":
                    data = extract_auction_team_table(page)
                elif mode == "auction_sold":
                    data = extract_auction_sold_table(page)
                elif mode == "auction_unsold":
                    data = extract_auction_unsold_table(page)
                elif mode == "team_squad":
                    data = extract_team_squad_cards(page)
                elif mode == "player_profile":
                    html = page.content()
                    data = extract_player_profile_meta(page)
                    data["htmlLen"] = len(html)
                    # Check SSR country field if present in page HTML
                    import re
                    m_country = re.search(r'\\?"country\\?"\s*:\s*\\?"([^"\\]+)\\?"', html)
                    m_nat = re.search(r'\\?"nationality\\?"\s*:\s*\\?"([^"\\]+)\\?"', html)
                    data["ssrCountry"] = m_nat.group(1) if m_nat else (m_country.group(1) if m_country else None)
                else:
                    raise ValueError(f"Unknown mode: {mode}")
                results.append({"key": key, "url": url, "mode": mode, "ok": True, "data": data})
            except Exception as exc:
                results.append({"key": key, "url": url, "mode": mode, "ok": False, "error": str(exc)})
            if i < len(jobs) - 1 and delay_ms > 0:
                time.sleep(delay_ms / 1000.0)

        browser.close()

    print(json.dumps({"results": results}, ensure_ascii=False))


if __name__ == "__main__":
    main()
