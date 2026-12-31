import functools, http.server, json, pathlib, sys, threading, unittest, urllib.request, urllib.error
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
from serve import Handler,valid_endpoint

class Mock(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        assert self.path=='/v1/chat/completions'
        assert self.headers.get('Authorization')=='Bearer dummy'
        payload=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert payload['model']=='test-model'
        result=json.dumps({'choices':[{'message':{'content':'OK'}}]}).encode()
        self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(result)
    def log_message(self,*args):pass

class ProxyTests(unittest.TestCase):
    def test_endpoint(self):
        self.assertEqual(valid_endpoint('https://example.com/v1/chat/completions'),'https://example.com/v1/chat/completions')
        for url in ['file:///etc/passwd','http://example.com/v1/chat/completions','https://u:p@example.com/v1/chat/completions','https://example.com/other']:
            with self.assertRaises(ValueError):valid_endpoint(url)
    def test_proxy(self):
        mock=http.server.ThreadingHTTPServer(('127.0.0.1',0),Mock)
        proxy=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(pathlib.Path(__file__).parents[1]/'dist')))
        for srv in [mock,proxy]:threading.Thread(target=srv.serve_forever,daemon=True).start()
        try:
            origin='http://127.0.0.1:'+str(proxy.server_port)
            endpoint='http://127.0.0.1:'+str(mock.server_port)+'/v1/chat/completions'
            body=json.dumps({'endpoint':endpoint,'payload':{'model':'test-model','messages':[{'role':'user','content':'ping'}]}}).encode()
            def req(o):return urllib.request.Request(origin+'/api/chat',data=body,headers={'Origin':o,'Content-Type':'application/json','Authorization':'Bearer dummy'},method='POST')
            with urllib.request.urlopen(req(origin),timeout=4) as r:self.assertEqual(json.load(r)['choices'][0]['message']['content'],'OK')
            with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(req('https://evil.invalid'),timeout=4)
            self.assertEqual(err.exception.code,403)
        finally:
            for srv in [mock,proxy]:srv.shutdown();srv.server_close()
if __name__=='__main__':unittest.main()
