#!/usr/bin/env python3
"""Sincronizza il gestionale su Claude (artifact) con il database Supabase dell'app.

Uso:
  python3 -I sync.py docs FILE...   file JSONL di db_list (as_file), uno per collezione,
                                    nominati <collezione>=<percorso file> (es. capi=/tmp/x.txt)
  python3 -I sync.py foto DIR       carica su Storage le foto .jpg di DIR che mancano

Regole:
- un documento viene scritto solo se nell'artifact è più recente che su Supabase
  (le modifiche fatte nell'app non vengono mai sovrascritte da dati più vecchi);
- niente cancellazioni;
- config/telegram non viene copiato.
La chiave di accesso a api.supabase.com la aggiunge il proxy: non sta in questo file.
"""
import json, re, sys, urllib.request, urllib.error, os

REF = "vkdygpgipnruydjjlwhc"
API = f"https://api.supabase.com/v1/projects/{REF}"
COLLEZIONI = {"capi", "spese", "messaggi", "affari", "affari_meta", "storico", "config"}
ESCLUSI = {"config/telegram"}
ID_OK = re.compile(r"^[\w-]{1,80}$")


def http(url, data=None, headers=None, method=None):
    h = {"Authorization": "Bearer proxy-injected"} if url.startswith("https://api.supabase.com") else {}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def sql(q):
    out = http(f"{API}/database/query", json.dumps({"query": q}).encode(), {"Content-Type": "application/json"}, "POST")
    return json.loads(out or b"[]")


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def docs(args):
    rows = []
    for a in args:
        coll, _, path = a.partition("=")
        if coll not in COLLEZIONI:
            sys.exit(f"collezione non ammessa: {coll}")
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if not line:
                continue
            o = json.loads(line)
            i = str(o.get("id", ""))
            p = f"{coll}/{i}"
            if not ID_OK.match(i) or p in ESCLUSI or not isinstance(o.get("data"), dict):
                continue
            rows.append((p, coll, o["data"], o.get("updatedAt") or "1970-01-01T00:00:00Z"))
    scritti = 0
    for k in range(0, len(rows), 100):
        vals = ",".join(
            f"({lit(p)},{lit(c)},{lit(json.dumps(d, ensure_ascii=False))}::jsonb,{lit(u)}::timestamptz)"
            for p, c, d, u in rows[k:k + 100])
        r = sql("with x as (insert into public.docs(path,coll,data,updated_at) values " + vals +
                " on conflict (path) do update set data=excluded.data, coll=excluded.coll, updated_at=excluded.updated_at"
                " where public.docs.updated_at < excluded.updated_at returning 1) select count(*) n from x")
        scritti += int(r[0]["n"]) if r else 0
    # foto citate dai capi e non ancora su Storage
    r = sql("select distinct f from public.docs, jsonb_array_elements_text(coalesce(data->'foto','[]'::jsonb)) f "
            "where coll='capi' and f not in (select name from storage.objects where bucket_id='foto')")
    mancanti = [x["f"] for x in r if ID_OK.match(x["f"])]
    print(json.dumps({"documenti_letti": len(rows), "documenti_aggiornati": scritti, "foto_mancanti": mancanti}))


def foto(d):
    keys = json.loads(http(f"{API}/api-keys?reveal=true"))
    sk = next(k["api_key"] for k in keys if k.get("name") == "service_role")
    ok, err = 0, []
    for f in sorted(os.listdir(d)):
        m = re.match(r"^([\w-]{1,80})\.(jpg|jpeg|png|webp)$", f)
        if not m:
            continue
        ct = "image/png" if m.group(2) == "png" else "image/webp" if m.group(2) == "webp" else "image/jpeg"
        try:
            http(f"https://{REF}.supabase.co/storage/v1/object/foto/{m.group(1)}", open(os.path.join(d, f), "rb").read(),
                 {"apikey": sk, "Authorization": "Bearer " + sk, "Content-Type": ct, "x-upsert": "true"}, "POST")
            ok += 1
        except urllib.error.HTTPError as e:
            err.append(f"{m.group(1)}: {e.code}")
    print(json.dumps({"foto_caricate": ok, "errori": err}))


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "docs":
        docs(sys.argv[2:])
    elif len(sys.argv) == 3 and sys.argv[1] == "foto":
        foto(sys.argv[2])
    else:
        sys.exit(__doc__)
