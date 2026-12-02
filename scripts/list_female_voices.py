import asyncio
import edge_tts

async def main():
    voices = await edge_tts.list_voices()
    en_female = [v for v in voices if v["Locale"].startswith("en-") and v["Gender"] == "Female"]
    print(f"Total English Female Neural Voices: {len(en_female)}\n")
    print(f"{'Voice Name':<30} | {'Locale':<10} | {'Friendly Description'}")
    print("-" * 75)
    for v in sorted(en_female, key=lambda x: x["ShortName"]):
        friendly = v.get("FriendlyName", "").split(" - ")[-1]
        print(f"{v['ShortName']:<30} | {v['Locale']:<10} | {friendly}")

if __name__ == "__main__":
    asyncio.run(main())
