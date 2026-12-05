# Owner: Vaidick (P3 / short-lived scoped Rx tokens)
import secrets
import time
import jwt
from fastapi import HTTPException
from .config import settings

# Development-only ephemeral key: restart invalidates all development tokens.
DEV_SECRET = secrets.token_urlsafe(48)


def key():
    return settings().rx_token_secret or DEV_SECRET


def issue(ids):
    now = int(time.time())
    return jwt.encode({"iss": "sasta-dawa", "aud": "reservation", "iat": now, "exp": now+900,
                       "medicine_ids": sorted({str(i) for i in ids}), "jti": secrets.token_hex(16)},
                      key(), algorithm="HS256")


def verify(token, medicine_id):
    try:
        claims = jwt.decode(token or "", key(), algorithms=["HS256"],
                            issuer="sasta-dawa", audience="reservation",
                            options={"require": ["exp", "iat", "medicine_ids", "jti"]})
        if str(medicine_id) not in claims["medicine_ids"]:
            raise ValueError("Medicine not covered")
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(403, "A valid prescription token covering this medicine is required") from None
