"use client";

import { useState, type SyntheticEvent } from "react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";

import type { ChatMediaLabels } from "./chat-media";

/** Dimmed rather than solid black, so the chat stays faintly visible behind the preview. */
const BACKDROP = "rgba(0, 0, 0, 0.8)";

/** Keeps the lightbox's swipe and close handling from seeing presses on the video, so its own controls work. Keys still
 * reach the lightbox, so Escape closes it. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

/**
 * The video, as large as the window allows at its own aspect ratio. It is rendered here rather than by the lightbox's
 * video plugin: that plugin lets the lightbox's swipe handling see presses on the video except within 40px of its
 * bottom, and Safari's control bar on a large video sits higher, so seeking there did nothing.
 */
function PreviewVideo({ href, contentType, filename }: { href: string; contentType: string; filename: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  return (
    <div className="flex size-full items-center justify-center" style={{ containerType: "size" }}>
      <video
        aria-label={filename}
        autoPlay
        className="block max-h-full max-w-full bg-black"
        controls
        onLoadedMetadata={event => {
          const { videoWidth, videoHeight } = event.currentTarget;
          if (videoWidth && videoHeight) setRatio(videoWidth / videoHeight);
        }}
        onPointerCancel={keep}
        onPointerDown={keep}
        onPointerMove={keep}
        onPointerUp={keep}
        onWheel={keep}
        playsInline
        preload="metadata"
        // Until its shape is known it fills the window letterboxed; then it takes the largest size at that shape.
        style={ratio
          ? { aspectRatio: String(ratio), width: `min(100cqw, ${ratio} * 100cqh)` }
          : { width: "100%", height: "100%", objectFit: "contain" }}
      >
        <source src={href} type={contentType} />
      </video>
    </div>
  );
}

/** Full-window preview of one chat image (zoomable) or video (as large as the window allows). */
export default function ChatMediaLightbox({ href, kind, contentType, filename, labels, onClose }: {
  href: string; kind: "image" | "video"; contentType: string; filename: string; labels: ChatMediaLabels; onClose: () => void;
}) {
  return (
    <Lightbox
      carousel={{ finite: true }}
      close={onClose}
      // A video closes from its close button or Escape only, so a press near its controls never closes it.
      controller={{ closeOnBackdropClick: kind === "image" }}
      labels={{ Close: labels.close, "Zoom in": labels.zoomIn, "Zoom out": labels.zoomOut, Lightbox: filename }}
      open
      plugins={kind === "image" ? [Zoom] : []}
      render={{
        buttonPrev: () => null,
        buttonNext: () => null,
        ...(kind === "video" ? { slide: () => <PreviewVideo contentType={contentType} filename={filename} href={href} /> } : {}),
      }}
      slides={[{ src: href, alt: filename }]}
      styles={{ container: { backgroundColor: BACKDROP } }}
      zoom={{ maxZoomPixelRatio: 4, scrollToZoom: true }}
    />
  );
}
