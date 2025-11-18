"use client";

import React, { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

type AspectVideoProps = React.VideoHTMLAttributes<HTMLVideoElement> & {
  src: string;
  wrapperClassName?: string;
  videoClassName?: string;
  rounded?: boolean;
};

/**
 * AspectVideo renders a responsive video that preserves the media's intrinsic aspect ratio.
 * It measures videoWidth/videoHeight on metadata load, then applies CSS `aspect-ratio`
 * to the wrapper, avoiding letterboxing distortions for square/portrait clips.
 */
export const AspectVideo = React.forwardRef<HTMLDivElement, AspectVideoProps>(function AspectVideo(
  props,
  ref
) {
  const { src, wrapperClassName, videoClassName, rounded = true, className, onLoadedMetadata, ...rest } = props;
  const [ratio, setRatio] = useState<string | null>(null);

  const handleLoadedMetadata = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const v = e.currentTarget;
      if (v.videoWidth && v.videoHeight) {
        setRatio(`${v.videoWidth}/${v.videoHeight}`);
      } else {
        // Fallback to 1:1 to avoid default 16:9 look if metadata not available
        setRatio("1/1");
      }
      onLoadedMetadata?.(e);
    },
    [onLoadedMetadata]
  );

  return (
    <div
      ref={ref}
      className={cn("w-full", wrapperClassName, rounded ? "rounded-md overflow-hidden" : undefined)}
      style={ratio ? { aspectRatio: ratio } : { aspectRatio: "1 / 1" }}
    >
      <video
        {...rest}
        src={src}
        onLoadedMetadata={handleLoadedMetadata}
        className={cn("w-full h-full object-contain", className, videoClassName)}
      />
    </div>
  );
});
