import { Config } from "@remotion/cli/config";

// Production & Low-Memory VPS Configuration (optimized for 1GB RAM / 1 vCPU instances)
Config.setChromiumOpenGlRenderer("angle");
Config.setTimeoutInMilliseconds(120000);

// Low-memory browser flags to prevent OOM on 1GB VPS:
Config.setChromiumMultiProcessOnLinux(false);

// Default output codec
Config.setCodec("h264");
Config.setVideoImageFormat("jpeg");
Config.setStillImageFormat("png");
Config.setPixelFormat("yuv420p");
