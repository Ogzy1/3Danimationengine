import asyncio
import edge_tts

async def main():
    voices = await edge_tts.list_voices()
    for v in voices:
        if v["Locale"] in ["en-US", "en-GB"]:
            print(f"{v['ShortName']:30} {v['Gender']:8} {v.get('FriendlyName', '')}")

asyncio.run(main())

