/* ADR-0021 (Deputy) allow-list: the ONLY lowercase words an AI insight may
 * use. ASCII, sorted (bsearch). Deliberately ABSENT, so they fail closed:
 * every number word, ordinal and multiplier (one..billion, dozen, twice,
 * half, pair, single, double, triple, tens, first...), vague quantities
 * (many, several, few, multiple), absolutes (always, never, every, all,
 * definitely, certainly), accusations and interpretations (stalk*, spy*,
 * abus*, harass*, prove, proof, confirm, guarantee, illegal, police,
 * criminal), "rule(s)", and "times".
 * R2b (CPT-1/2/3): removed frequency words (daily, nightly, hourly, weekly,
 * often, usually, regularly, repeatedly, sometimes), implicit quantities
 * (both, none, nothing, nobody, most, mostly), location nouns (home,
 * address).
 * R3-01: removed quantifiers/rate words (each, another, more, less, least,
 * much, over, under, up, approximately, approximate, around, above, below,
 * beyond, within, than).
 * R3-02: removed label-contradiction words (real, synthetic, simulated, demo,
 * live, actually).
 * R3-03: removed gendered/accusation words (she, someone, anyone, watch,
 * evidence, clear, clearly).
 * R3 (undocumented until R3-FIX, R3A-11): also removed following, upload,
 * uploaded.
 * R3-FIX (R3A-03): removed quantifier and hedge synonyms that could change
 * a rendered value's meaning (about, close, near, some, only, just, further,
 * full, even, past, toward, towards, again, possibly, likely, probably,
 * maybe, high, low, exact, added), the label word "verified" (only QNX
 * states what was verified), and the person pronouns they, they're.
 * Q-DQ (DQ-2 rulings): removed "parked" (false on live data).
 * These removals are defence in depth: the slot rules V1-V4 in detect.c
 * (referee) close the same bypasses by position, for any word.
 * Anything else unknown fails closed too. */
#ifndef TELLTALE_VOCAB_H
#define TELLTALE_VOCAB_H

static const char *const vocab[] = {
    "a", "able", "access", "accessed", "accesses", "accessing", "account", "across", "activity",
    "after", "afternoon", "against", "ago", "ahead", "allow", "allowed", "allowing", "allows",
    "alone", "along", "already", "also", "although", "among", "an", "and", "any", "anything", "app",
    "appear", "appeared", "appears", "application", "apps", "are", "area", "aren't", "as", "ask",
    "asked", "asking", "asks", "at", "attached", "available", "away", "back", "background", "based",
    "be", "became", "because", "become", "been", "before", "behind", "being", "beside", "between",
    "block", "blocked", "blocking", "bluetooth", "but", "by", "call", "called", "came", "can",
    "can't", "car", "car's", "carried", "carry", "case", "cause", "check", "checked", "checks",
    "city", "client", "closely", "cloud", "collect", "collected", "collecting", "collects", "come",
    "comes", "coming", "company", "connected", "connection", "consistent", "consistently",
    "contact", "continue", "continued", "continues", "control", "controls", "could", "count",
    "counted", "counter", "counts", "current", "currently", "cut", "data", "day", "days", "daytime",
    "detail", "detailed", "detected", "detection", "detects", "device", "devices", "did", "didn't",
    "different", "directly", "disclosed", "disclosure", "disclosures", "do", "does", "doesn't",
    "doing", "don't", "dongle", "down", "drive", "driven", "driver", "driver's", "drives",
    "driving", "drove", "during", "early", "either", "else", "enabled", "end", "ended", "entry",
    "evening", "evenings", "events", "example", "explain", "explained", "explains", "fact", "facts",
    "find", "flagged", "for", "found", "from", "gateway", "gave", "general", "get", "gets",
    "getting", "give", "given", "gives", "go", "goes", "going", "gone", "got", "had", "has",
    "hasn't", "have", "haven't", "having", "held", "help", "helps", "here", "history", "hold",
    "holds", "hour", "hours", "how", "however", "identified", "identifier", "if", "important", "in",
    "including", "information", "inside", "insurer", "insurer's", "into", "is", "isn't", "it",
    "it's", "its", "itself", "journey", "journeys", "keep", "keeps", "kept", "know", "known",
    "last", "late", "later", "leave", "leaves", "left", "let", "level", "like", "limit", "limited",
    "linked", "list", "listed", "local", "locally", "location", "locations", "log", "logged",
    "long", "look", "looked", "looks", "made", "make", "makes", "making", "matches", "matching",
    "may", "mean", "means", "meant", "midnight", "might", "mode", "morning", "mornings", "move",
    "moved", "moving", "must", "named", "navigation", "nearby", "need", "needed", "new", "next",
    "night", "nights", "no", "nor", "not", "noted", "notice", "noticed", "now", "obd", "of", "off",
    "on", "onto", "open", "or", "other", "others", "otherwise", "our", "out", "outside",
    "overnight", "own", "owner", "parking", "part", "pattern", "patterns", "pause", "paused",
    "period", "permission", "personal", "place", "places", "please", "point", "polled", "polling",
    "port", "position", "possible", "precise", "precision", "present", "previous", "privacy",
    "private", "provider", "provider's", "provides", "quiet", "quietly", "range", "rather",
    "reached", "read", "reading", "reads", "reason", "receipt", "receipts", "receive", "received",
    "receives", "receiving", "recent", "recently", "record", "recorded", "records", "related",
    "remain", "remained", "remains", "report", "reported", "reports", "request", "requested",
    "requesting", "requests", "review", "right", "route", "routes", "running", "same", "saw", "say",
    "says", "scanner", "see", "seems", "seen", "sends", "sent", "server", "servers", "service",
    "service's", "services", "set", "setting", "settings", "share", "shared", "shares", "sharing",
    "should", "show", "showed", "shown", "shows", "signal", "signed", "similar", "since", "sleep",
    "slept", "so", "something", "soon", "source", "specific", "speed", "stayed", "still", "stop",
    "stopped", "stored", "street", "such", "suggest", "suggests", "summary", "system", "tag",
    "tags", "take", "taken", "telltale", "that", "that's", "the", "their", "them", "then", "there",
    "there's", "these", "thing", "things", "this", "those", "though", "through", "throughout",
    "time", "to", "together", "too", "took", "tracker", "trackers", "travel", "traveled",
    "traveling", "travelled", "travelling", "trip", "trips", "turn", "turned", "uid", "unexpected",
    "unfollow", "unknown", "unless", "until", "unusual", "us", "use", "used", "uses", "using",
    "usual", "vehicle", "vehicle's", "very", "via", "visible", "want", "wanted", "was", "wasn't",
    "way", "we", "week", "weeks", "were", "weren't", "what", "when", "whenever", "where", "whether",
    "which", "while", "who", "whose", "why", "will", "with", "without", "won't", "would", "yes",
    "yet", "you", "you're", "your", "yours",
};

#endif
