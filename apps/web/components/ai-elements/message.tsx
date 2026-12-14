"use client";

import { cn } from "@/lib/utils";
import { isSameOriginUrl } from "@/lib/web-chat";
import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { ChatMedia } from "@/components/chat-media";
import { chatMediaLink } from "@/lib/chat-media";
import { memo, type ComponentProps } from "react";
import { defaultComponents, Streamdown } from "streamdown";

export type MessageResponseProps = ComponentProps<typeof Streamdown>;

const streamdownPlugins = { cjk, code, math, mermaid };
const DefaultLink = defaultComponents.a;

/**
 * Render same-origin links (such as workspace file downloads, PDF exports, and console pages) as native
 * anchors so they open or download directly without Streamdown's external-link confirmation modal.
 * External links delegate to Streamdown's default link component and keep its confirmation modal.
 */
function MessageLink({
  href,
  className,
  children,
  node,
  ...props
}: ComponentProps<typeof DefaultLink>) {
  const media = href ? chatMediaLink(href) : null;
  if (href && media) return <ChatMedia contentType={media.contentType} filename={media.filename} href={href} kind={media.kind}>{children}</ChatMedia>;
  if (href && isSameOriginUrl(href)) {
    return (
      <a
        className={cn("wrap-anywhere font-medium text-primary underline", className)}
        data-streamdown="link"
        href={href}
        {...props}
      >
        {children}
      </a>
    );
  }
  return (
    <DefaultLink className={className} href={href} node={node} {...props}>
      {children}
    </DefaultLink>
  );
}

const streamdownComponents = { a: MessageLink };

export const MessageResponse = memo(
  ({ className, components, ...props }: MessageResponseProps) => (
    <Streamdown
      className={cn(
        "w-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
        className
      )}
      components={components ? { ...streamdownComponents, ...components } : streamdownComponents}
      plugins={streamdownPlugins}
      {...props}
    />
  ),
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children &&
    prevProps.isAnimating === nextProps.isAnimating
);

MessageResponse.displayName = "MessageResponse";
