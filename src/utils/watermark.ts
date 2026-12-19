import { PK_TRANSPARENT_WATERMARK_SVG } from '../components/PkAiLogo.tsx';
import { buildCloudinaryWatermarkedUrl } from './watchBot.ts';

export interface WatermarkStampOptions {
  maxDimension?: number;
  label?: string;
  quality?: number;
  forceCornerLogo?: boolean;
}

function loadImageElement(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawPkWatermarkOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  wmImg: HTMLImageElement | null,
  label = 'PK ALL OFFICIAL',
) {
  const minSide = Math.min(width, height);
  const pad = Math.max(14, Math.round(minSide * 0.032));

  // Top-right transparent PK All official logo
  if (wmImg && wmImg.naturalWidth > 0) {
    const logoSize = Math.max(40, Math.min(108, Math.round(minSide * 0.125)));
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.max(6, Math.round(logoSize * 0.14));
    ctx.globalAlpha = 0.94;
    ctx.drawImage(wmImg, width - logoSize - pad, pad, logoSize, logoSize);
    ctx.restore();
  }

  // Bottom-left crisp subtle PK ALL OFFICIAL brand stamp
  const fontSize = Math.max(12, Math.min(22, Math.round(minSide * 0.03)));
  ctx.save();
  ctx.font = `800 ${fontSize}px Outfit, system-ui, -apple-system, sans-serif`;
  const textWidth = ctx.measureText(label).width;
  const boxPadX = Math.round(fontSize * 0.72);
  const boxH = Math.round(fontSize * 1.9);
  const boxW = textWidth + boxPadX * 2;
  const boxX = pad;
  const boxY = height - boxH - pad;

  ctx.fillStyle = 'rgba(5, 8, 6, 0.72)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(boxH * 0.28));
  ctx.fill();

  ctx.strokeStyle = 'rgba(0, 255, 102, 0.45)';
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
  ctx.stroke();

  ctx.fillStyle = '#00FF66';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, boxX + boxPadX, boxY + boxH / 2 + 1);
  ctx.restore();
}

/**
 * Permanently stamps the official PK All logo watermark onto an image URL/dataURL
 * while preserving its full original aspect ratio (zero cropping).
 */
export async function stampWatermarkOnImageDataUrl(
  src: string,
  options: WatermarkStampOptions = {},
): Promise<string> {
  if (!src) return src;
  const maxDim = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.9;
  const label = options.label ?? 'PK ALL OFFICIAL';

  const img = await loadImageElement(src, src.startsWith('data:') ? undefined : 'anonymous');
  if (!img) return src;

  let targetW = img.naturalWidth;
  let targetH = img.naturalHeight;
  if (Math.max(targetW, targetH) > maxDim) {
    const scale = maxDim / Math.max(targetW, targetH);
    targetW = Math.max(1, Math.round(targetW * scale));
    targetH = Math.max(1, Math.round(targetH * scale));
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const wmImg = await loadImageElement(PK_TRANSPARENT_WATERMARK_SVG);
    drawPkWatermarkOnContext(ctx, targetW, targetH, wmImg, label);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return src;
  }
}

/**
 * Reads a user-selected image File, bakes the official PK All watermark onto it
 * with zero cropping, and returns both a data URL and a File ready for upload.
 */
export async function stampWatermarkOnFile(
  file: File,
  options: WatermarkStampOptions = {},
): Promise<{ dataUrl: string; file: File }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  const stampedUrl = await stampWatermarkOnImageDataUrl(rawDataUrl, options);
  try {
    const res = await fetch(stampedUrl);
    const blob = await res.blob();
    const safeBase = file.name.replace(/\.[^.]+$/, '') || 'pkall-cover';
    const stampedFile = new File([blob], `${safeBase}-pkall.jpg`, {
      type: blob.type || 'image/jpeg',
    });
    return { dataUrl: stampedUrl, file: stampedFile };
  } catch {
    return { dataUrl: stampedUrl, file };
  }
}

export interface WatermarkedDownloadParams {
  title: string;
  subtitle?: string;
  thumbnailUrl: string;
  mediaUrl?: string;
  mustWatermark: boolean;
  square?: boolean;
}

/**
 * Downloads media with the official PK All watermark applied:
 * - Uses Cloudinary server-side watermarked MP4/image transform when hosted on Cloudinary.
 * - Otherwise renders and downloads a crisp watermarked JPG card/cover with the PK logo.
 */
export async function downloadWatermarkedMedia(
  params: WatermarkedDownloadParams,
): Promise<'cloudinary' | 'canvas' | 'clean'> {
  const safeName =
    params.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'pkall-media';

  // Clean direct download only when user is allowed unwatermarked export
  if (!params.mustWatermark && params.mediaUrl && !params.mediaUrl.startsWith('data:')) {
    const a = document.createElement('a');
    a.href = params.mediaUrl;
    a.download = `${safeName}-clean`;
    a.click();
    return 'clean';
  }

  // Real watermarked video/image download when hosted on Cloudinary
  if (params.mustWatermark && params.mediaUrl) {
    const cloudUrl = buildCloudinaryWatermarkedUrl(params.mediaUrl, { attachment: true });
    if (cloudUrl) {
      const a = document.createElement('a');
      a.href = cloudUrl;
      a.download = `${safeName}-pkall-watermarked`;
      a.rel = 'noopener';
      a.click();
      return 'cloudinary';
    }
  }

  // High-res watermarked image/cover export via Canvas (preserves full aspect ratio inside frame)
  const canvasW = params.square ? 900 : 1280;
  const canvasH = params.square ? 900 : 720;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#050806';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const img = await loadImageElement(
    params.thumbnailUrl,
    params.thumbnailUrl.startsWith('data:') ? undefined : 'anonymous',
  );
  if (img && img.naturalWidth > 0) {
    // Draw full cover preserving aspect ratio (cover fill centered smoothly)
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const frameRatio = canvasW / canvasH;
    let drawW = canvasW;
    let drawH = canvasH;
    let offsetX = 0;
    let offsetY = 0;
    if (imgRatio > frameRatio) {
      drawW = canvasH * imgRatio;
      offsetX = (canvasW - drawW) / 2;
    } else {
      drawH = canvasW / imgRatio;
      offsetY = (canvasH - drawH) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  }

  // Subtle bottom dark gradient for crisp title readability
  const grad = ctx.createLinearGradient(0, canvasH * 0.65, 0, canvasH);
  grad.addColorStop(0, 'rgba(5, 8, 6, 0)');
  grad.addColorStop(1, 'rgba(5, 8, 6, 0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, canvasH * 0.65, canvasW, canvasH * 0.35);

  // Title & subtitle stamp
  const titleFont = params.square ? 28 : 32;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleFont}px Outfit, system-ui, sans-serif`;
  const clippedTitle = params.title.length > 44 ? `${params.title.slice(0, 42)}…` : params.title;
  const textX = params.mustWatermark ? Math.round(canvasW * 0.2) : 34;
  ctx.fillText(clippedTitle, params.square ? 28 : textX, canvasH - (params.square ? 92 : 44));
  if (params.subtitle) {
    ctx.fillStyle = '#B8C4BC';
    ctx.font = `500 ${Math.round(titleFont * 0.56)}px Outfit, system-ui, sans-serif`;
    const clippedSub =
      params.subtitle.length > 56 ? `${params.subtitle.slice(0, 54)}…` : params.subtitle;
    ctx.fillText(clippedSub, params.square ? 28 : textX, canvasH - (params.square ? 62 : 18));
  }
  ctx.restore();

  if (params.mustWatermark) {
    const wmImg = await loadImageElement(PK_TRANSPARENT_WATERMARK_SVG);
    drawPkWatermarkOnContext(ctx, canvasW, canvasH, wmImg, 'PK ALL OFFICIAL');
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92),
  );
  if (!blob) throw new Error('Unable to generate image file');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}${params.mustWatermark ? '-pkall-watermarked' : '-clean'}.jpg`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'canvas';
}
