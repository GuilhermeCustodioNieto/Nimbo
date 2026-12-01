"use client";

import type { Element } from "hast";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { type ComponentProps, memo, useEffect, useMemo, useState } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { markdownToHast } from "@/lib/markdown/pipeline";
import { cn } from "@/lib/utils/cn";
import { MermaidBlock } from "./mermaid-block";

export interface MarkdownViewHost {
  openLink: (target: string, opts: { heading: string | null; newTab: boolean }) => void;
  openTag: (tag: string) => void;
  noteExists: (target: string) => boolean;
  resolveImage: (src: string) => Promise<string | null>;
}

function textOf(node: Element): string {
  return node.children
    .map((c) => (c.type === "text" ? c.value : c.type === "element" ? textOf(c) : ""))
    .join("");
}

function ResolvedImage({
  src,
  alt,
  resolve,
}: {
  src: string;
  alt: string;
  resolve: MarkdownViewHost["resolveImage"];
}) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    void resolve(src).then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [src, resolve]);
  if (url === undefined) return <span className="inline-block h-6" />;
  if (url === null) return <span className="embed-missing">Imagem não encontrada: {src}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- URLs assinadas/externas dinâmicas
  return <img src={url} alt={alt} loading="lazy" referrerPolicy="no-referrer" />;
}

/** Modo leitura: Markdown sanitizado → React. */
export const MarkdownView = memo(function MarkdownView({
  content,
  host,
}: {
  content: string;
  host: MarkdownViewHost;
}) {
  const tree = useMemo(() => markdownToHast(content), [content]);

  const element = useMemo(
    () =>
      toJsxRuntime(tree, {
        Fragment,
        jsx,
        jsxs,
        passNode: true,
        components: {
          a: ({
            node,
            href,
            children,
            className,
            ...rest
          }: ComponentProps<"a"> & { node?: Element }) => {
            const props = node?.properties ?? {};
            const target = props.dataNoteTarget as string | undefined;
            const tag = props.dataTag as string | undefined;
            if (target) {
              const exists = host.noteExists(target);
              return (
                <a
                  href="#"
                  className={cn("internal-link", !exists && "is-unresolved")}
                  title={exists ? target : `${target} (ainda não existe — clique para criar)`}
                  onClick={(e) => {
                    e.preventDefault();
                    host.openLink(target, {
                      heading: (props.dataHeading as string | undefined) ?? null,
                      newTab: e.ctrlKey || e.metaKey,
                    });
                  }}
                >
                  {children}
                </a>
              );
            }
            if (tag) {
              return (
                <a
                  href="#"
                  className="tag"
                  onClick={(e) => {
                    e.preventDefault();
                    host.openTag(tag);
                  }}
                >
                  {children}
                </a>
              );
            }
            const external = typeof href === "string" && /^(https?:|mailto:)/i.test(href);
            return (
              <a
                {...rest}
                className={className}
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
              >
                {children}
              </a>
            );
          },
          img: ({ src, alt }: ComponentProps<"img">) =>
            typeof src === "string" ? (
              <ResolvedImage src={src} alt={alt ?? ""} resolve={host.resolveImage} />
            ) : null,
          pre: ({ node, children, ...rest }: ComponentProps<"pre"> & { node?: Element }) => {
            const code = node?.children.find(
              (c): c is Element => c.type === "element" && c.tagName === "code",
            );
            const classes = (code?.properties.className as string[] | undefined) ?? [];
            if (code && classes.includes("language-mermaid"))
              return <MermaidBlock code={textOf(code)} />;
            return <pre {...rest}>{children}</pre>;
          },
          input: (props: ComponentProps<"input">) => <input {...props} disabled readOnly />,
        },
      }),
    [tree, host],
  );

  return <article className="nimbo-prose">{element}</article>;
});
