# Owner: Anjali (P1 / OpenAPI contract keeper); Vaidick (P3 / API schema source)
import json
import sys
import importlib
import subprocess
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services/api"))
app = importlib.import_module("app.main").app

target = ROOT / "packages/contracts/openapi.yaml"
# JSON is a valid YAML document; use YAML comment for ownership.
target.write_text("# Owner: Anjali (P1 / contract keeper); Vaidick (P3 / generated API schema)\n"
                  + json.dumps(app.openapi(), indent=2) + "\n")
print(target)
generated = ROOT / "packages/contracts/src/api.generated.ts"
subprocess.run(["npx", "openapi-typescript", str(target), "-o", str(generated)], cwd=ROOT, check=True)
generated.write_text("// Owner: Anjali (P1 / contract keeper); Vaidick (P3 / generated API types)\n"
                     + generated.read_text())
if os.environ.get("CONTRACT_DATABASE_URL"):
    result = subprocess.run(
        ["npx", "supabase", "gen", "types", "typescript", "--db-url", os.environ["CONTRACT_DATABASE_URL"],
         "--schema", "public"], cwd=ROOT, check=True, capture_output=True, text=True)
    database = ROOT / "packages/contracts/src/database.generated.ts"
    database.write_text("// Owner: Anjali (P1 / Supabase-generated database types)\n" + result.stdout)
subprocess.run(["npx", "prettier", "--write", str(ROOT / "packages/contracts/src")], cwd=ROOT, check=True)
