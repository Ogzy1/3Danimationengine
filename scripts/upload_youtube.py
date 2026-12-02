import os
import sys
import json
import argparse
from datetime import datetime
from dotenv import load_dotenv

from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials

load_dotenv()

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
TOKEN_FILE = "token.json"
CLIENT_SECRETS_FILE = os.getenv("YOUTUBE_CLIENT_SECRETS_FILE", "client_secrets.json")

def is_youtube_configured() -> bool:
    """Returns True if valid token or client secrets file exists."""
    return os.path.exists(TOKEN_FILE) or os.path.exists(CLIENT_SECRETS_FILE)

def get_authenticated_service(interactive: bool = False):
    if not is_youtube_configured():
        return None
    creds = None
    if os.path.exists(TOKEN_FILE):
        try:
            creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
        except Exception:
            creds = None
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
            except Exception:
                creds = None
        if not creds and interactive:
            if not os.path.exists(CLIENT_SECRETS_FILE):
                return None
            try:
                flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRETS_FILE, SCOPES)
                creds = flow.run_local_server(port=0)
            except Exception as e:
                print(f"[Notice] YouTube OAuth flow could not start: {e}")
                return None
        if creds:
            with open(TOKEN_FILE, "w") as token:
                token.write(creds.to_json())
    return build("youtube", "v3", credentials=creds) if creds and creds.valid else None

def get_channel_uploaded_videos(max_results: int = 50) -> list:
    """
    Fetches the list of recently uploaded videos from the authenticated channel.
    Returns list of dicts with id, title, published_at, privacy_status.
    """
    youtube = get_authenticated_service()
    if not youtube:
        return []

    try:
        channels_res = youtube.channels().list(mine=True, part="contentDetails").execute()
        items = channels_res.get("items", [])
        if not items:
            return []
        uploads_playlist_id = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]

        playlist_res = youtube.playlistItems().list(
            playlistId=uploads_playlist_id,
            part="snippet,status",
            maxResults=max_results
        ).execute()

        videos = []
        for item in playlist_res.get("items", []):
            snip = item.get("snippet", {})
            vid_id = snip.get("resourceId", {}).get("videoId")
            videos.append({
                "video_id": vid_id,
                "title": snip.get("title", ""),
                "description": snip.get("description", ""),
                "published_at": snip.get("publishedAt", ""),
                "url": f"https://youtube.com/shorts/{vid_id}",
            })
        return videos
    except Exception as e:
        print(f"[Notice] Could not fetch YouTube uploads: {e}")
        return []

def check_if_title_uploaded(title: str) -> dict | None:
    """
    Checks if a video matching the given title has already been uploaded to YouTube.
    """
    clean_target = title.lower().replace("#shorts", "").strip()
    uploaded_videos = get_channel_uploaded_videos()
    for vid in uploaded_videos:
        clean_vid_title = vid["title"].lower().replace("#shorts", "").strip()
        if clean_target in clean_vid_title or clean_vid_title in clean_target:
            return vid
    return None

def upload_short(video_file, title, description, tags=None, publish_at=None):
    youtube = get_authenticated_service(interactive=True)
    
    # Ensure #Shorts is in the title & description
    if "#Shorts" not in title:
        title = f"{title} #Shorts"
    if "#Shorts" not in description:
        description = f"{description}\n\n#Shorts #BlunderLab #Animation #History #Facts"

    body = {
        "snippet": {
            "title": title[:100],
            "description": description,
            "tags": tags or ["Shorts", "Animation", "BlunderLab", "History", "Science"],
            "categoryId": "27"  # 27 = Education
        },
        "status": {
            "privacyStatus": "private" if publish_at else "public",
            "selfDeclaredMadeForKids": False
        }
    }

    if publish_at:
        body["status"]["publishAt"] = publish_at

    media = MediaFileUpload(video_file, chunksize=-1, resumable=True, mimetype="video/mp4")
    request = youtube.videos().insert(
        part="snippet,status",
        body=body,
        media_body=media
    )

    print(f"Uploading '{title}' to YouTube...")
    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            print(f"Uploaded {int(status.progress() * 100)}%")

    video_id = response.get("id")
    print(f"SUCCESS! Video uploaded live at: https://youtube.com/shorts/{video_id}")
    return response

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Upload a Short to YouTube")
    parser.add_argument("--file", required=True, help="Path to .mp4 video file")
    parser.add_argument("--title", required=True, help="Video title")
    parser.add_argument("--desc", default="The dumbest mistakes that changed history.", help="Description")
    parser.add_argument("--publish-at", default=None, help="ISO 8601 string for scheduled release (e.g. 2026-11-13T19:00:00Z)")
    args = parser.parse_args()

    upload_short(args.file, args.title, args.desc, publish_at=args.publish_at)

