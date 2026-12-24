"""Una richiesta pubblica al database Supabase (la stessa che fa l'app), così non va in pausa per inattività."""
import os, re, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
cfg = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
url = re.search(r'url:"([^"]+)"', cfg).group(1).rstrip("/")
key = re.search(r'key:"([^"]+)"', cfg).group(1)
r = urllib.request.Request(url + "/rest/v1/app_public?select=id&limit=1", headers={"apikey": key})
try:
    urllib.request.urlopen(r, timeout=30).read()
    print("Database sveglio")
except Exception as e:  # anche una risposta di errore conta come attività
    print("Richiesta inviata:", e)
