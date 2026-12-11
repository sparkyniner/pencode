#!/bin/sh
# Makes a self-signed certificate in cert/ so tools/serve.js can serve the app over https on the local network.
# Phones only allow the camera on https pages; accept the certificate warning once on the phone.
cd "$(dirname "$0")/.." && mkdir -p cert
IP=$(ipconfig getifaddr en0 2>/dev/null || hostname -I | awk '{print $1}')
openssl req -x509 -newkey rsa:2048 -nodes -days 825 -keyout cert/key.pem -out cert/cert.pem \
  -subj "/CN=pencode" -addext "subjectAltName=IP:$IP,IP:127.0.0.1,DNS:localhost" 2>/dev/null
echo "certificate made for $IP"
