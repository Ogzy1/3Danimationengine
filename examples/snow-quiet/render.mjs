import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFilm } from './plan.cjs';

const projectDir = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.SNOW_RENDER_OUT ?? path.join(projectDir, 'out/snow-quiet'));
const audio = path.join(projectDir, 'out/snow-quiet-audio');
const [mode = 'full', arg, scaleArg] = process.argv.slice(2);
const scale = Number(scaleArg ?? (mode === 'stills' ? 0.5 : 1));
if (!['stills','picture','full','probe','plan','mux'].includes(mode) || !Number.isFinite(scale) || scale <= 0) {
  throw new Error('Use plan, stills [frame,frame,...], probe [from,to], picture, full or mux');
}
mkdirSync(output, {recursive: true});
const timelinePath = path.join(audio, 'lines.json');
const timeline = existsSync(timelinePath) ? JSON.parse(readFileSync(timelinePath, 'utf8')) : undefined;
const inputProps = createFilm(timeline);
const props = path.join(output, 'project.json');
const picture = path.join(output, 'picture.mp4');
const video = path.join(output, 'Why-Snow-Makes-the-World-Quiet.mp4');

function mux() {
  const mix = path.join(audio,'mix.wav');
  if (!existsSync(mix)) throw new Error(`Missing soundtrack: ${mix}. Run examples/snow-quiet/score.py first.`);
  execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-i',picture,'-i',mix,'-map','0:v:0','-map','1:a:0','-c:v','copy',
    '-c:a','aac','-b:a','192k','-t','60','-movflags','+faststart',video], {stdio:'inherit'});
  console.log(video);
}

if (mode === 'mux') {
  mux();
} else {
  writeFileSync(props, JSON.stringify(inputProps));
  execFileSync(process.execPath, ['--require','./scripts/register-motion-ts.cjs','scripts/check-acting.cjs',props], {cwd:projectDir,stdio:'inherit'});
  if (mode !== 'plan') {
    const scratch = process.env.REMOTION_TMP ?? tmpdir();
    mkdirSync(scratch, {recursive:true});
    process.env.TEMP = process.env.TMP = process.env.TMPDIR = scratch;
    const temp = mkdtempSync(path.join(scratch,'snow-render-'));
    const {bundle} = await import('@remotion/bundler');
    const {openBrowser, selectComposition, renderStill, renderMedia} = await import('@remotion/renderer');
    const chromiumOptions = {gl: 'angle'};
    const browser = await openBrowser('chrome', {chromiumOptions, logLevel:'warn'});
    try {
      const serveUrl = await bundle({entryPoint:path.join(projectDir,'src/index.ts'), outDir:temp, enableCaching:false,
        publicDir:path.join(projectDir,'examples/snow-quiet')});
      const composition = await selectComposition({serveUrl,id:'FilmEngine',inputProps,puppeteerInstance:browser,chromiumOptions});
      const common = {composition,serveUrl,inputProps,puppeteerInstance:browser,chromiumOptions,scale,timeoutInMilliseconds:120000,
        onBrowserLog:({type,text}) => { if (type === 'warn' || type === 'error') console.warn(`[${type}] ${text}`); }};
      if (mode === 'stills') {
        for (const frame of (arg ?? '24,199,395,520,644,817,982,1130,1268,1435,1545,1720').split(',').map(Number)) {
          await renderStill({...common, frame, imageFormat:'jpeg', jpegQuality:90, output:path.join(output,`f${frame}.jpg`)});
          console.log(`Still ${frame} (${(frame/30).toFixed(2)}s)`);
        }
      } else {
        const range = mode === 'probe' ? (arg ?? '0,89').split(',').map(Number) : undefined;
        let lastReported = -1;
        const started = Date.now();
        await renderMedia({...common, codec:'h264', crf:17, x264Preset:'veryfast', muted:true,
          frameRange:range, outputLocation:range ? path.join(output,'probe.mp4') : picture,
          concurrency:Number(process.env.SNOW_RENDER_WORKERS ?? '2'), imageFormat:'jpeg', jpegQuality:94,
          onProgress:({renderedFrames, encodedFrames}) => {
            const n = Math.floor(renderedFrames/90);
            if (n === lastReported) return;
            lastReported = n;
            console.log(`${renderedFrames}/${range ? range[1]-range[0]+1 : composition.durationInFrames} frames (${encodedFrames} encoded), ${((Date.now()-started)/1000).toFixed(1)}s`);
          },
        });
        if (mode === 'full') mux();
      }
    } finally {
      await browser.close({silent:true});
      rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:250});
    }
  }
}
