import os
import sys
import json
import subprocess
from http.server import SimpleHTTPRequestHandler, HTTPServer
import urllib.parse

PORT = 5000
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DASHBOARD_DIR = os.path.join(BASE_DIR, "dashboard")
OUT_DIR = os.path.join(BASE_DIR, "out")
ASSETS_DIR = os.path.join(BASE_DIR, "assets")

class DashboardHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        url_path = urllib.parse.urlparse(self.path).path
        
        if url_path == "/" or url_path == "/index.html":
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
            self.end_headers()
            with open(os.path.join(DASHBOARD_DIR, "index.html"), "rb") as f:
                self.wfile.write(f.read())
            return

        if url_path == "/api/analytics":
            # Run fetch_analytics
            try:
                subprocess.run([sys.executable, os.path.join(BASE_DIR, "scripts", "fetch_analytics.py")], timeout=10)
            except Exception:
                pass
            analytics_file = os.path.join(OUT_DIR, "channel_analytics.json")
            if os.path.exists(analytics_file):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                with open(analytics_file, "rb") as f:
                    self.wfile.write(f.read())
            else:
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"connected": false, "subscriberCount": "0", "viewCount": "0"}')
            return

        if url_path.startswith("/out/"):
            rel_file = url_path[5:]
            filepath = os.path.join(OUT_DIR, rel_file)
            if os.path.exists(filepath):
                self.serve_file(filepath)
                return

        if url_path.startswith("/assets/"):
            rel_file = url_path[8:]
            filepath = os.path.join(ASSETS_DIR, rel_file)
            if os.path.exists(filepath):
                self.serve_file(filepath)
                return

        self.send_error(404, "File not found")

    def serve_file(self, filepath):
        ext = os.path.splitext(filepath)[1].lower()
        content_types = {
            ".mp4": "video/mp4",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".json": "application/json",
            ".html": "text/html",
            ".js": "application/javascript",
            ".css": "text/css"
        }
        ctype = content_types.get(ext, "application/octet-stream")
        try:
            file_size = os.path.getsize(filepath)
            range_header = self.headers.get("Range")
            if range_header and range_header.startswith("bytes="):
                range_spec = range_header[6:].strip()
                start_str, end_str = range_spec.split("-", 1) if "-" in range_spec else (range_spec, "")
                start = int(start_str) if start_str else 0
                end = int(end_str) if end_str else file_size - 1
                if start >= file_size:
                    self.send_error(416, "Requested Range Not Satisfiable")
                    return
                end = min(end, file_size - 1)
                length = end - start + 1

                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                self.send_header("Content-Length", str(length))
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.end_headers()

                with open(filepath, "rb") as f:
                    f.seek(start)
                    chunk_size = 64 * 1024
                    remaining = length
                    while remaining > 0:
                        chunk = f.read(min(remaining, chunk_size))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        remaining -= len(chunk)
            else:
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(file_size))
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
                self.end_headers()
                with open(filepath, "rb") as f:
                    chunk_size = 64 * 1024
                    while True:
                        chunk = f.read(chunk_size)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
        except Exception as e:
            self.send_error(500, str(e))

    def do_POST(self):
        url_path = urllib.parse.urlparse(self.path).path
        if url_path == "/api/upload":
            # Run upload
            target_video = os.path.join(OUT_DIR, "new_story_master.mp4")
            if not os.path.exists(target_video):
                target_video = os.path.join(OUT_DIR, "molasses_final_with_captions.mp4")
            cmd = [
                sys.executable,
                os.path.join(BASE_DIR, "scripts", "upload_youtube.py"),
                "--file", target_video,
                "--title", "The 1919 Boston Molasses Tsunami 🌊 #Shorts",
                "--desc", "In 1919, Boston was struck by an absurd disaster: a 25-foot tidal wave of warm molasses moving at 35 mph. #history #animation #facts #story"
            ]
            subprocess.Popen(cmd)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"status": "uploading"}')
            return

        self.send_error(404, "Not found")

if __name__ == "__main__":
    print(f"Starting BlunderLab Studio Dashboard on http://localhost:{PORT}")
    server = HTTPServer(("localhost", PORT), DashboardHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

