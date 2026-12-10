GET {{base}}/protocol
[Options]
http3: true
HTTP/3 200
[Asserts]
jsonpath "$.httpVersion" == "3.0"

POST {{base}}/upload
Content-Type: application/octet-stream
[Options]
http3: true
`abc`
HTTP/3 200
[Asserts]
jsonpath "$.httpVersion" == "3.0"
jsonpath "$.received" == 3
jsonpath "$.sha256" == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"

GET {{base}}/protocol
[Options]
http2: true
HTTP/2 200
[Asserts]
jsonpath "$.httpVersion" == "2.0"
