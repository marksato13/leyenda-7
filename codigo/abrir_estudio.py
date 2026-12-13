from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import threading,urllib.request,webbrowser,sys
base='http://127.0.0.1:47321'
page=Path(__file__).resolve().parent/'dist/EstudioEscenas.html'
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/ping.js':data,mime=b'/* Leyenda 7 */','application/javascript'
  elif self.path=='/EstudioEscenas.html':data,mime=page.read_bytes(),'text/html; charset=utf-8'
  else:return self.send_error(404)
  self.send_response(200)
  self.send_header('Content-Type',mime)
  self.send_header('Content-Length',str(len(data)))
  self.end_headers()
  self.wfile.write(data)
if not page.exists():sys.exit('Falta dist/EstudioEscenas.html')
try:server=ThreadingHTTPServer(('127.0.0.1',47321),Handler)
except OSError:sys.exit('Puerto 47321 ocupado o no disponible. Cierra el servidor anterior.')
with server:
 thread=threading.Thread(target=server.serve_forever,daemon=True)
 thread.start()
 with urllib.request.urlopen(base+'/ping.js',timeout=4) as r:assert r.status==200
 url=base+'/EstudioEscenas.html'
 if '--test' in sys.argv:
  with urllib.request.urlopen(url,timeout=4) as r:assert r.read()==page.read_bytes()
  print('Estudio y ping verificados')
  server.shutdown()
 else:
  print(url,'Pulsa Ctrl+C para cerrar')
  webbrowser.open(url)
  try:thread.join()
  except KeyboardInterrupt:server.shutdown()
