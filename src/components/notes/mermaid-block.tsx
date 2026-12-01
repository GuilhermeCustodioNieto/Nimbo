"use client";

import { useEffect, useId, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

let mermaidPromise: Promise<typeof import("mermaid").default> | null = null;

function loadMermaid() {
  mermaidPromise ??= import("mermaid").then((m) => {
    const isLight = document.documentElement.dataset.theme === "nimbo-light";
    m.default.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: isLight ? "default" : "dark",
      fontFamily: "inherit",
    });
    return m.default;
  });
  return mermaidPromise;
}

/** Diagrama Mermaid carregado sob demanda. `securityLevel: strict` sanitiza o SVG gerado. */
export function MermaidBlock({ code }: { code: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(`mermaid-${id}`, code))
      .then(({ svg: out }) => !cancelled && setSvg(out))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [code, id]);

  if (error) {
    return (
      <div className="render-error">
        Diagrama Mermaid inválido.
        <pre className="mt-2 !border-0 !bg-transparent !p-0 text-xs">{code}</pre>
      </div>
    );
  }
  if (!svg) {
    return (
      <div className="flex justify-center py-6 text-subtle">
        <Spinner />
      </div>
    );
  }
  // SVG produzido pelo Mermaid em modo strict (DOMPurify interno).
  return <div className="mermaid-block" dangerouslySetInnerHTML={{ __html: svg }} />;
}
