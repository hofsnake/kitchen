#!/usr/bin/env python3
"""Refresh the living-room TV dashboard JSON from keyless public sources.

Writes dashboard/stocks.json, dashboard/sports.json, and dashboard/headlines.json.
No API keys. Does not record share counts, cost basis, or position values.

Sources:
  Quotes    CNBC's public quote JSON (Yahoo Finance chart API if that fails)
  Scores    ESPN public team schedule and scoreboard JSON
  Headlines Google News top-stories RSS, with NPR as a fill-in
"""

import json
import re
import sys
import traceback
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DASH = ROOT / "dashboard"
CT = ZoneInfo("America/Chicago")
UTC = timezone.utc
HEARTBEAT = timedelta(hours=3)
UA = "Mozilla/5.0 (compatible; KitchenDashboard/1.0; +https://hofsnake.github.io/kitchen/dashboard/)"

DEFAULT_SYMBOLS = ["SPCX", "ANT", "SPY", "QQQ", "DIA"]
TEAMS = [
    {"id": "mavs", "label": "Mavs", "league": "NBA", "sport": "basketball", "league_path": "nba", "abbr": "DAL"},
    {"id": "cowboys", "label": "Cowboys", "league": "NFL", "sport": "football", "league_path": "nfl", "abbr": "DAL"},
]

# Publishers whose articles sit behind a paywall. Headlines prefer the rest.
PAYWALL_PARTS = (
    "new york times",
    "wall street journal",
    "washington post",
    "bloomberg",
    "financial times",
    "the athletic",
    "the economist",
    "barron's",
    "barrons",
    "business insider",
    "the information",
    "the atlantic",
    "new yorker",
    "los angeles times",
    "boston globe",
    "chicago tribune",
    "dallas morning news",
    "houston chronicle",
)
PAYWALL_EXACT = {"wsj", "ft", "fortune", "bloomberg", "the times", "the athletic"}


def fetch(url, timeout=25, tries=2):
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:  # noqa: BLE001 - keep the last error and retry once
            last = exc
            if attempt + 1 < tries:
                continue
    raise last


def load_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(obj, indent=2, ensure_ascii=False) + "\n"
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(blob, encoding="utf-8")
    tmp.replace(path)


def parse_dt(value):
    if not value:
        return None
    text = str(value).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def iso_z(dt):
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def now_ct():
    return datetime.now(CT)


def stamp(dt):
    return dt.astimezone(CT).isoformat(timespec="seconds")


def should_replace(path, new_obj):
    old = load_json(path, None)
    if not isinstance(old, dict):
        return True
    old_cmp = dict(old)
    new_cmp = dict(new_obj)
    old_cmp.pop("fetchedAt", None)
    new_cmp.pop("fetchedAt", None)
    if old_cmp != new_cmp:
        return True
    fetched = parse_dt(old.get("fetchedAt"))
    if fetched is None:
        return True
    return datetime.now(UTC) - fetched >= HEARTBEAT


def save_refresh(path, obj):
    if should_replace(path, obj):
        write_json(path, obj)
        print("wrote", path.relative_to(ROOT))
    else:
        print("unchanged", path.relative_to(ROOT))


def clean_symbol(value):
    text = str(value or "").strip().upper()
    if re.fullmatch(r"[A-Z0-9.\-]{1,10}", text):
        return text
    return None


def load_symbols():
    data = load_json(DASH / "symbols.json", {})
    raw = data.get("symbols") if isinstance(data, dict) else None
    symbols = []
    if isinstance(raw, list):
        for item in raw:
            symbol = clean_symbol(item)
            if symbol and symbol not in symbols:
                symbols.append(symbol)
    return symbols or list(DEFAULT_SYMBOLS)


def round_num(value, digits):
    if value is None:
        return None
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return None


def market_state(meta):
    now_ts = datetime.now(UTC).timestamp()
    period = meta.get("currentTradingPeriod") or {}
    regular = period.get("regular") or {}
    pre = period.get("pre") or {}
    post = period.get("post") or {}
    start = regular.get("start")
    end = regular.get("end")
    if start and end and start <= now_ts <= end:
        return "open"
    if pre.get("start") and pre.get("end") and pre["start"] <= now_ts < pre["end"]:
        return "pre"
    if post.get("start") and post.get("end") and post["start"] <= now_ts <= post["end"]:
        return "post"
    return "closed"


def cnbc_market(status):
    return {"REG_MKT": "open", "PRE_MKT": "pre", "POST_MKT": "post"}.get(status or "", "closed")


def parse_quote_num(value):
    if value is None:
        return None
    text = str(value).replace("%", "").replace("+", "").replace(",", "").strip()
    return round_num(text, 2)


def quote_time(value):
    text = str(value or "").strip()
    text = re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", text)
    parsed = parse_dt(text)
    return stamp(parsed) if parsed else None


def quotes_cnbc(symbols):
    url = (
        "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol"
        "?requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1&symbols="
        + urllib.parse.quote("|".join(symbols))
    )
    payload = json.loads(fetch(url).decode("utf-8"))
    rows = ((payload.get("FormattedQuoteResult") or {}).get("FormattedQuote") or [])
    found = {}
    for row in rows:
        symbol = str(row.get("symbol") or "").upper()
        if symbol:
            found[symbol] = row
    quotes = []
    for symbol in symbols:
        row = found.get(symbol)
        price = parse_quote_num(row.get("last")) if row else None
        if not row or row.get("code") or price is None:
            raise RuntimeError("CNBC missing " + symbol)
        quotes.append({
            "symbol": symbol,
            "price": price,
            "change": parse_quote_num(row.get("change")),
            "changePct": parse_quote_num(row.get("change_pct")),
            "asOf": quote_time(row.get("last_time")),
            "market": cnbc_market(row.get("curmktstatus")),
            "ok": True,
        })
    return quotes


def quote_symbol(symbol):
    url_symbol = symbol.replace(".", "-")
    url = "https://query1.finance.yahoo.com/v8/finance/chart/{}?range=5d&interval=1d".format(url_symbol)
    payload = json.loads(fetch(url).decode("utf-8"))
    chart = payload.get("chart") or {}
    result = (chart.get("result") or [None])[0]
    if not result:
        err = chart.get("error") or {}
        raise RuntimeError(err.get("description") or "no chart for " + symbol)
    meta = result.get("meta") or {}
    price = meta.get("regularMarketPrice")
    if price is None:
        raise RuntimeError("no price for " + symbol)
    hint = meta.get("priceHint")
    digits = hint if isinstance(hint, int) and 0 <= hint <= 4 else 2
    change = meta.get("fulldayChange")
    change_pct = meta.get("regularMarketChangePercent")
    if change_pct is None:
        change_pct = meta.get("fulldayChangePercent")
    if change is None and change_pct is not None:
        try:
            prev = float(price) / (1 + float(change_pct) / 100.0)
            change = float(price) - prev
        except (TypeError, ValueError, ZeroDivisionError):
            change = None
    traded = meta.get("regularMarketTime")
    as_of = None
    if isinstance(traded, (int, float)):
        as_of = stamp(datetime.fromtimestamp(traded, UTC))
    return {
        "symbol": symbol,
        "price": round_num(price, digits),
        "change": round_num(change, 2),
        "changePct": round_num(change_pct, 2),
        "asOf": as_of,
        "market": market_state(meta),
        "ok": True,
    }


def previous_quotes():
    data = load_json(DASH / "stocks.json", {})
    found = {}
    for quote in data.get("quotes") or []:
        if isinstance(quote, dict) and quote.get("symbol"):
            found[quote["symbol"]] = quote
    return found


def update_stocks():
    symbols = load_symbols()
    old = previous_quotes()
    quotes = []
    markets = []
    trade_times = []
    source = "CNBC"
    try:
        quotes = quotes_cnbc(symbols)
        print("quotes from CNBC", len(quotes))
    except Exception as exc:  # noqa: BLE001
        print("CNBC quotes failed, trying Yahoo", exc)
        source = "Yahoo Finance"
        quotes = []
    if not quotes:
        for symbol in symbols:
            try:
                quote = quote_symbol(symbol)
                quotes.append(quote)
                print("quote", symbol, quote.get("price"), quote.get("change"), quote.get("changePct"))
            except Exception as exc:  # noqa: BLE001
                print("quote failed", symbol, exc)
                kept = old.get(symbol)
                if kept and kept.get("ok"):
                    carried = dict(kept)
                    carried["kept"] = True
                    quotes.append(carried)
                else:
                    quotes.append({"symbol": symbol, "ok": False})
    for quote in quotes:
        if quote.get("market"):
            markets.append(quote["market"])
        if quote.get("asOf"):
            trade_times.append(quote["asOf"])
        if source == "CNBC":
            print("quote", quote.get("symbol"), quote.get("price"), quote.get("change"), quote.get("changePct"))
    if not any(q.get("ok") for q in quotes):
        print("stocks: no quotes, keeping previous file")
        return
    market = "closed"
    if "open" in markets:
        market = "open"
    elif "pre" in markets:
        market = "pre"
    elif "post" in markets:
        market = "post"
    as_of = max(trade_times) if trade_times else stamp(now_ct())
    # Drop the per-quote fetch bookkeeping before comparing so a kept quote
    # does not churn the file. Trade time stays at the top level.
    public = []
    for quote in quotes:
        public.append({
            "symbol": quote.get("symbol"),
            "price": quote.get("price"),
            "change": quote.get("change"),
            "changePct": quote.get("changePct"),
            "ok": bool(quote.get("ok")),
        })
    save_refresh(DASH / "stocks.json", {
        "fetchedAt": stamp(now_ct()),
        "asOf": as_of,
        "source": source,
        "market": market,
        "quotes": public,
    })


def score_text(raw):
    if isinstance(raw, dict):
        raw = raw.get("displayValue")
    if raw is None:
        return None
    text = str(raw).strip()
    if not text:
        return None
    if text.endswith(".0"):
        text = text[:-2]
    return text


def parse_game(event, abbr):
    comp = ((event or {}).get("competitions") or [None])[0] or {}
    status = ((comp.get("status") or {}).get("type") or {})
    state = status.get("state") or "pre"
    detail = (status.get("shortDetail") or status.get("detail") or status.get("description") or "").strip()
    start = comp.get("date") or event.get("date")
    us = None
    them = None
    for competitor in comp.get("competitors") or []:
        team = competitor.get("team") or {}
        if str(team.get("abbreviation") or "").upper() == abbr:
            us = competitor
        else:
            them = competitor
    if not us or not them:
        return None
    them_team = them.get("team") or {}
    us_team = us.get("team") or {}
    show_score = state in ("in", "post")
    tbd = state == "pre" and "tbd" in detail.lower()
    if state == "pre":
        status_text = "Scheduled"
    elif state == "in":
        status_text = detail or "Live"
    else:
        status_text = detail or "Final"
    start_dt = parse_dt(start)
    return {
        "state": state if state in ("pre", "in", "post") else "pre",
        "statusText": status_text,
        "start": iso_z(start_dt) if start_dt else None,
        "timeTbd": tbd,
        "homeAway": "home" if us.get("homeAway") == "home" else "away",
        "opponent": them_team.get("shortDisplayName") or them_team.get("displayName") or "TBD",
        "opponentName": them_team.get("displayName") or them_team.get("shortDisplayName") or "",
        "opponentAbbr": them_team.get("abbreviation") or "",
        "usAbbr": us_team.get("abbreviation") or abbr,
        "scoreUs": score_text(us.get("score")) if show_score else None,
        "scoreThem": score_text(them.get("score")) if show_score else None,
    }


def choose_game(events, abbr):
    games = []
    for event in events:
        game = parse_game(event, abbr)
        if game and game.get("start"):
            games.append(game)
    games.sort(key=lambda game: game["start"])
    live = [game for game in games if game["state"] == "in"]
    if live:
        return live[0]
    today = now_ct().date().isoformat()

    def on_today(game):
        start = parse_dt(game["start"])
        return bool(start) and start.astimezone(CT).date().isoformat() == today

    today_games = [game for game in games if on_today(game)]
    if today_games:
        live_today = [game for game in today_games if game["state"] == "in"]
        if live_today:
            return live_today[0]
        upcoming = [game for game in today_games if game["state"] == "pre"]
        if upcoming:
            return upcoming[0]
        return today_games[-1]
    now = datetime.now(UTC)
    future = []
    for game in games:
        if game["state"] != "pre":
            continue
        start = parse_dt(game["start"])
        if start and start >= now - timedelta(hours=1):
            future.append(game)
    if future:
        return future[0]
    finals = [game for game in games if game["state"] == "post"]
    if finals:
        last = dict(finals[-1])
        last["statusText"] = last.get("statusText") or "Final"
        return last
    return None


def espn_events(sport, league_path, kind):
    url = "https://site.api.espn.com/apis/site/v2/sports/{}/{}/{}".format(sport, league_path, kind)
    payload = json.loads(fetch(url, timeout=30).decode("utf-8"))
    return payload.get("events") or []


def update_sports():
    old = load_json(DASH / "sports.json", {})
    old_teams = {}
    for team in old.get("teams") or []:
        if isinstance(team, dict) and team.get("id"):
            old_teams[team["id"]] = team
    teams_out = []
    for spec in TEAMS:
        try:
            schedule = espn_events(spec["sport"], spec["league_path"], "teams/{}/schedule".format(spec["abbr"].lower()))
            try:
                board = espn_events(spec["sport"], spec["league_path"], "scoreboard")
            except Exception as exc:  # noqa: BLE001
                print("scoreboard failed", spec["id"], exc)
                board = []
            # Scoreboard wins when it describes the same matchup, so a live
            # clock replaces the schedule snapshot.
            merged = list(schedule)
            board_games = {}
            for event in board:
                game = parse_game(event, spec["abbr"])
                if game and game.get("start"):
                    board_games[game["start"]] = event
            if board_games:
                replaced = set()
                rebuilt = []
                for event in merged:
                    game = parse_game(event, spec["abbr"])
                    key = game.get("start") if game else None
                    if key and key in board_games:
                        rebuilt.append(board_games[key])
                        replaced.add(key)
                    else:
                        rebuilt.append(event)
                for key, event in board_games.items():
                    if key not in replaced:
                        rebuilt.append(event)
                merged = rebuilt
            chosen = choose_game(merged, spec["abbr"])
            entry = {
                "id": spec["id"],
                "label": spec["label"],
                "league": spec["league"],
                "ok": chosen is not None,
                "game": chosen,
            }
            print("game", spec["id"], (chosen or {}).get("opponent"), (chosen or {}).get("start"), (chosen or {}).get("state"))
        except Exception as exc:  # noqa: BLE001
            print("sports failed", spec["id"], exc)
            traceback.print_exc()
            kept = old_teams.get(spec["id"])
            if kept and kept.get("ok"):
                entry = dict(kept)
            else:
                entry = {"id": spec["id"], "label": spec["label"], "league": spec["league"], "ok": False, "game": None}
        teams_out.append(entry)
    if not any(team.get("ok") for team in teams_out):
        print("sports: no games, keeping previous file")
        return
    save_refresh(DASH / "sports.json", {
        "fetchedAt": stamp(now_ct()),
        "source": "ESPN",
        "teams": teams_out,
    })


def blocked_source(source):
    text = (source or "").strip().lower()
    if text in PAYWALL_EXACT:
        return True
    return any(part in text for part in PAYWALL_PARTS)


def strip_source(title, source):
    text = re.sub(r"\s+", " ", (title or "")).strip()
    suffix = " - " + (source or "").strip()
    if source and text.endswith(suffix):
        text = text[: -len(suffix)].strip()
    # Opinion headlines often end with " | Author Name".
    text = re.sub(r"\s+\|[^|]+$", "", text).strip()
    return text


def rss_items(url, default_source):
    root = ElementTree.fromstring(fetch(url))
    items = []
    for node in root.findall(".//item"):
        title = node.findtext("title") or ""
        source_node = node.find("source")
        source = default_source
        if source_node is not None and (source_node.text or "").strip():
            source = source_node.text.strip()
        title = strip_source(title, source)
        if title:
            items.append({"title": title, "source": source})
    return items


def update_headlines():
    items = []
    source_name = "Google News"
    try:
        google = rss_items("https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en", "Google News")
    except Exception as exc:  # noqa: BLE001
        print("google news failed", exc)
        google = []
        source_name = "NPR"
    free = [item for item in google if not blocked_source(item["source"])]
    paid = [item for item in google if blocked_source(item["source"])]
    chosen = list(free)
    if len(chosen) < 5:
        try:
            npr = rss_items("https://feeds.npr.org/1001/rss.xml", "NPR")
            if not google:
                source_name = "NPR"
            else:
                source_name = "Google News"
            chosen.extend(npr)
        except Exception as exc:  # noqa: BLE001
            print("npr failed", exc)
    if len(chosen) < 5:
        chosen.extend(paid)
    deduped = []
    seen = set()
    for item in chosen:
        key = re.sub(r"[^a-z0-9]+", "", item["title"].lower())
        if not key or key in seen:
            continue
        seen.add(key)
        deduped.append({"title": item["title"], "source": item["source"]})
        if len(deduped) == 5:
            break
    if not deduped:
        print("headlines: empty, keeping previous file")
        return
    for item in deduped:
        print("headline", item["source"], item["title"][:80])
    save_refresh(DASH / "headlines.json", {
        "fetchedAt": stamp(now_ct()),
        "source": source_name,
        "items": deduped,
    })


def main():
    errors = 0
    for name, fn in (("stocks", update_stocks), ("sports", update_sports), ("headlines", update_headlines)):
        try:
            fn()
        except Exception:  # noqa: BLE001
            errors += 1
            print(name, "crashed", file=sys.stderr)
            traceback.print_exc()
    return 1 if errors == 3 else 0


if __name__ == "__main__":
    sys.exit(main())
