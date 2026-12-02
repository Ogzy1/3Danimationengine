import socket
import json
import time
import os

class BlenderClient:
    def __init__(self, host="localhost", port=9876):
        self.host = host
        self.port = port

    def send(self, cmd_type, params=None, timeout=30.0):
        if params is None:
            params = {}
        payload = json.dumps({"type": cmd_type, "params": params})
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout)
        try:
            s.connect((self.host, self.port))
            s.sendall(payload.encode("utf-8"))
            
            # Read complete response
            chunks = []
            while True:
                try:
                    chunk = s.recv(16384)
                    if not chunk:
                        break
                    chunks.append(chunk)
                    # Check if valid JSON received
                    combined = b"".join(chunks).decode("utf-8")
                    try:
                        return json.loads(combined)
                    except json.JSONDecodeError:
                        continue
                except socket.timeout:
                    break
            if chunks:
                return json.loads(b"".join(chunks).decode("utf-8"))
            return {"status": "error", "message": "No response"}
        finally:
            s.close()

    def ping(self):
        return self.send("ping")

    def get_scene_info(self):
        return self.send("get_scene_info")

    def execute_code(self, code_str, timeout=180.0):
        return self.send("execute_code", {"code": code_str}, timeout=timeout)

if __name__ == "__main__":
    client = BlenderClient()
    print("Testing ping:", client.ping())
    print("Testing scene info:", client.get_scene_info())

