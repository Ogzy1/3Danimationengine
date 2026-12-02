import os
import json
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()

CLIENT_SECRETS_FILE = os.getenv("YOUTUBE_CLIENT_SECRETS_FILE", "client_secrets.json")
TOKEN_FILE = "token.json"
OUT_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "out", "channel_analytics.json")

def get_channel_analytics():
    """
    Fetches real-time channel analytics from YouTube Data API v3 if authenticated,
    or returns current status & placeholder metrics until the first video is published.
    """
    stats = {
        "channelName": "BlunderLab Studios",
        "handle": "@blunderlabstudios",
        "connected": False,
        "subscriberCount": "0",
        "viewCount": "0",
        "videoCount": "0",
        "lastSynced": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "recentVideos": []
    }

    try:
        from googleapiclient.discovery import build
        from google.oauth2.credentials import Credentials

        if os.path.exists(TOKEN_FILE):
            creds = Credentials.from_authorized_user_file(TOKEN_FILE)
            youtube = build("youtube", "v3", credentials=creds)
            res = youtube.channels().list(part="snippet,statistics", mine=True).execute()
            
            if res.get("items"):
                item = res["items"][0]
                stats["connected"] = True
                stats["channelName"] = item["snippet"]["title"]
                stats["subscriberCount"] = item["statistics"].get("subscriberCount", "0")
                stats["viewCount"] = item["statistics"].get("viewCount", "0")
                stats["videoCount"] = item["statistics"].get("videoCount", "0")

                # Fetch latest uploaded videos
                uploads_playlist_id = item["contentDetails"]["relatedPlaylists"]["uploads"]
                playlist_items = youtube.playlistItems().list(
                    part="snippet,contentDetails",
                    playlistId=uploads_playlist_id,
                    maxResults=10
                ).execute()

                video_ids = [v["contentDetails"]["videoId"] for v in playlist_items.get("items", [])]
                if video_ids:
                    v_res = youtube.videos().list(part="snippet,statistics", id=",".join(video_ids)).execute()
                    for v in v_res.get("items", []):
                        stats["recentVideos"].append({
                            "id": v["id"],
                            "title": v["snippet"]["title"],
                            "publishedAt": v["snippet"]["publishedAt"],
                            "views": v["statistics"].get("viewCount", "0"),
                            "likes": v["statistics"].get("likeCount", "0"),
                            "comments": v["statistics"].get("commentCount", "0"),
                            "url": f"https://youtube.com/shorts/{v['id']}"
                        })
        else:
            stats["connected"] = os.path.exists(CLIENT_SECRETS_FILE)
            stats["message"] = "OAuth client secrets ready. Authenticate on first video publish."
    except Exception as e:
        stats["error"] = str(e)

    os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(stats, f, indent=2)

    print(json.dumps(stats, indent=2))
    return stats

if __name__ == "__main__":
    get_channel_analytics()

