"""Sign a tested TEST V1.1 web release. Never put the private key in this repo."""
import sys, json, base64, pathlib, os
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, utils
path=pathlib.Path
key=serialization.load_pem_private_key(path(os.environ.get("NM_SIGNING_KEY","../.monis-signing/v11.pem")).read_bytes(),password=None)
public=base64.b64encode(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).decode()
if public not in path('v11/update.js').read_text():raise ValueError('Wrong signing key')
html=path('v11/index.html').read_text()
payload=json.dumps(dict(channel='nm-test-v11',native=int(os.environ.get("NM_ANDROID_BUILD","1102")),version=int(sys.argv[1]),html=html[:html.index('<script src="sdk.js"')],js=path('v11/app.js').read_text()),ensure_ascii=False,separators=(',',':'))
r,s=utils.decode_dss_signature(key.sign(payload.encode(),ec.ECDSA(hashes.SHA256())))
signature=base64.b64encode(r.to_bytes(32,'big')+s.to_bytes(32,'big')).decode()
path(sys.argv[2] if len(sys.argv)>2 else 'test-release.json').write_text(json.dumps(dict(payload=payload,signature=signature),ensure_ascii=False))
