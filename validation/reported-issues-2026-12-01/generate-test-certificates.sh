#!/usr/bin/env bash
set -eu
umask 077
cd "$(dirname "$0")"
mkdir tls-fixtures
cd tls-fixtures
openssl req -x509 -newkey rsa:2048 -nodes -keyout root.key -out root.pem -days 1 -subj '/CN=Disposable test root' -addext 'basicConstraints=critical,CA:TRUE'
openssl req -newkey rsa:2048 -nodes -keyout intermediate.key -out intermediate.csr -subj '/CN=Disposable test intermediate'
cat > intermediate.ext <<'EXT'
basicConstraints=critical,CA:TRUE,pathlen:0
keyUsage=critical,keyCertSign,cRLSign
EXT
openssl x509 -req -in intermediate.csr -CA root.pem -CAkey root.key -CAcreateserial -out intermediate.pem -days 1 -extfile intermediate.ext
openssl req -newkey rsa:2048 -nodes -keyout leaf.key -out leaf.csr -subj '/CN=localhost'
cat > leaf.ext <<'EXT'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:localhost,IP:127.0.0.1
EXT
openssl x509 -req -in leaf.csr -CA intermediate.pem -CAkey intermediate.key -CAcreateserial -out leaf.pem -days 1 -extfile leaf.ext
cat leaf.pem intermediate.pem > fullchain.pem
