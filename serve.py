#!/usr/bin/env python3
"""ALICE Lab local server with optional same-origin API proxy. Standard library only."""
import argparse
import functools
import http.server
import json
import pathlib
import urllib.request
import urllib.parse
import urllib.error
import threading
import webbrowser

MAX_REQUEST=512*1024
MAX_RESPONSE=4*1024*1024
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def valid_endpoint(s):
    u=urllib.parse.urlsplit(s)
    local=u.hostname in ('localhost','127.0.0.1','::1')
    if (u.scheme != 'https' and not (u.scheme=='http' and local)) or not u.hostname:
        raise ValueError('HTTPS required (loopback HTTP allowed)')
    if u.username or u.password or u.query or u.fragment or not u.path.endswith('/chat/completions'):
        raise ValueError('Invalid endpoint')
    return u.geturl()

class Handler(http.server.SimpleHTTPRequestHandler):
    def list_directory(self,path):
        self.send_error(403)
    def do_POST(self):
        if self.path!='/api/chat':
            self.send_error(404);return
        # The proxy only accepts same-origin requests from this loopback app.
        host=self.headers.get('Host','')
        expected=f'http://{host}'
        allowed={f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}'}
        if host not in allowed or self.headers.get('Origin')!=expected:
            self.send_error(403,'Loopback same-origin requests only');return
        try:
            size=int(self.headers.get('Content-Length','0'))
            if size<=0 or size>MAX_REQUEST:raise ValueError('Request too large')
            envelope=json.loads(self.rfile.read(size));endpoint=valid_endpoint(envelope['endpoint']); payload=envelope['payload']
            if not isinstance(payload,dict) or not isinstance(payload.get('messages'),list) or not isinstance(payload.get('model'),str):
                raise ValueError('Invalid chat payload')
            payload['stream']=False
            body=json.dumps(payload,ensure_ascii=False).encode()
            headers={'Content-Type':'application/json','Accept':'application/json'}
            auth=self.headers.get('Authorization','')
            if auth:
                if not auth.startswith('Bearer ') or len(auth)>8192:raise ValueError('Invalid authorization')
                headers['Authorization']=auth
            req=urllib.request.Request(endpoint,data=body,headers=headers,method='POST')
            opener=urllib.request.build_opener(NoRedirect())
            with opener.open(req,timeout=55) as res:
                data=res.read(MAX_RESPONSE+1)
                if len(data)>MAX_RESPONSE:raise ValueError('Response too large')
                # Only pass a JSON response. No provider headers or cookies are forwarded.
                json.loads(data)
                self.send_response(res.status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        except urllib.error.HTTPError as exc:
            self.send_error(exc.code if 400<=exc.code<600 else 502,'Model service error')
        except (urllib.error.URLError,TimeoutError):
            self.send_error(502,'Could not reach model service')
        except (ValueError,KeyError,TypeError,json.JSONDecodeError):
            self.send_error(400,'Invalid request or response')
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        super().end_headers()

def main():
    ap=argparse.ArgumentParser(description='Local ALICE A16 Lab')
    ap.add_argument('--port',type=int,default=8765);ap.add_argument('--no-open',action='store_true');ap.add_argument('--directory',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parent/'dist');args=ap.parse_args()
    directory=args.directory.resolve()
    if not (directory/'index.html').is_file():ap.error('index.html not found')
    server=http.server.ThreadingHTTPServer(('127.0.0.1',args.port),functools.partial(Handler,directory=str(directory)))
    url=f'http://127.0.0.1:{server.server_port}/'
    print('ALICE Lab:',url,flush=True)
    if not args.no_open:threading.Timer(.5,lambda:webbrowser.open(url)).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=='__main__':main()
